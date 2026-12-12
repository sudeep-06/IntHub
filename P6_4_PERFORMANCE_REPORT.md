# P6.4 — Performance Report (measured on staging + local cluster)

## Staging measurements (315-job dataset, 10-way concurrency, n=50 each, direct API)

| Endpoint | p50 | p95 | Notes |
| --- | --- | --- | --- |
| `GET /jobs?q=engineer` (FTS) | 122.7ms | 424ms | laptop Docker/VM overhead dominates at this scale |
| `GET /jobs?sort=salary_desc` | 156.6ms | 333ms | index-backed (0004) |
| `GET /health/ready` | 22.4ms | 33ms | pool ping |

Container resources at measurement: api 58MiB, worker 79MiB, postgres 49MiB,
minio 278MiB, proxy 58MiB (docker stats snapshot). These latencies reflect a
laptop VM, not production hardware — recorded as-is without invented targets.

## Database-scale regression (local cluster, 20k seeded jobs — P5 method)

- Salary sort: Seq Scan+sort 13.9ms → Index Scan 0.05ms (0004, still valid).
- Skills filter: API p50 128ms → 81ms at 20k rows (0005 GIN overlap);
  DB bitmap scan ~8.5ms.
- FTS relevance: ~6.7ms DB (seq plan optimal at 20% selectivity).
- Queue claim+complete throughput: ≈3,737/s (pg pool, autocommit).

## Frontend

Initial JS 515KB raw / 157KB gzip (post lazy-route split, P5); Dexie chunk
lazy (99.8KB). No further optimization was justified by P6.4 measurements —
staging dataset is small and API overhead (auth attach, scoring, serialization)
dominates DB time; the two P5 indexes remain the measured wins.

## Conditions & honesty

Staging dataset = 315 jobs (314 ingested + smoke-created) — latency figures
above are **not** extrapolated to production scale; they demonstrate healthy
behavior on the persistent staging stack. Production-scale validation needs
the deployment host (Blockers: no target infrastructure selected).
