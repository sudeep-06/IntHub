# P6.5 — Scalability Report (measured on staging + local cluster)

## Datasets & conditions

- **Staging (live stack)**: 398 jobs, 15+ users (grown by smoke/E2E runs),
  laptop Docker VM (Colima), concurrency 12, n=60/scenario, direct API port.
- **Local cluster (20k seeded jobs)**: DB-level EXPLAIN numbers from P5,
  indexes unchanged since (0004/0005 in effect).

## Staging API latency (P6.5 run)

| Scenario | p50 | p95 | p99 | Errors |
| --- | --- | --- | --- | --- |
| `GET /jobs?q=engineer` (FTS) | 144ms | 254ms | 270ms | 0 |
| `GET /jobs?sort=salary_desc` | 58ms | 67ms | 69ms | 0 |
| `GET /jobs?skills=Go` | 46ms | 61ms | 67ms | 0 |
| `GET /health/ready` | 14ms | 19ms | 27ms | 0 |

Container resources during/after: api 99MiB, worker 98MiB, postgres 76MiB,
minio 268MiB, proxy 37MiB; CPU low single-digits (idle-warm snapshot).

## DB-scale findings (20k rows, local PG15)

- Salary listing: index-only ordered scan 0.05ms (0004) vs 13.9ms sort before.
- Skills filter: GIN bitmap ~8.5ms DB; API p50 128ms→81ms (0005).
- FTS: ~6.7ms (seq optimal at 20% selectivity; GIN serves selective queries).
- Job detail/login/health paths are index/pool-trivial (<1ms DB).

## Bottlenecks identified (ranked, evidence-based)

1. **Container/VM overhead + tsx runtime** dominate small-dataset API latency
   (~50–150ms at low concurrency on this laptop) — not DB. Production hosts
   (real CPU, compiled start via tsx still) will differ; re-baseline there.
2. **Score-ordered relevance path** fetches ≤500 SQL-filtered rows then scores
   in-process (bounded, documented since P2) — first thing to revisit if job
   corpus or candidate skills grow large.
3. **Count queries** on filtered listings scan matching sets (skills GIN helps;
   FTS count is selectivity-bound) — acceptable to ~200k rows by extrapolation
   of the 20k measurements; beyond that, estimated counts/materialized scores.
4. **Pool size 10/process**: at 12-way concurrency staging showed no waiting
   queue saturation; scale-out = more api replicas (stateless) + pool budget,
   or PgBouncer beyond ~5 replicas.

No speculative upgrades were made: the two measured index optimizations from
P5 remain the only schema changes; everything else is documented headroom.
Worker claim throughput ≈3,737/s (P5) leaves large headroom over measured
notification rates.
