# P6.6 — Performance Report

Conditions: local Docker (Colima VM, laptop), prod-config stack, 315-job
dataset (314 ingested + smoke-created), 12-way concurrency, n=60/scenario,
direct API port. Staging-stack numbers from P6.5 (398 jobs) are consistent.

| Scenario | p50 | p95 | p99 | Errors |
| --- | --- | --- | --- | --- |
| `GET /jobs?q=engineer` (FTS) | 102ms | 274ms | 292ms | 0 |
| `GET /jobs?sort=salary_desc` | 50ms | 77ms | 78ms | 0 |
| `GET /health/ready` | 8ms | 13ms | 14ms | 0 |

Resource snapshot (idle-warm): api 98MiB, worker 119MiB, postgres 75MiB,
minio 206MiB, proxy 14MiB; CPU low single-digits.

## Interpretation (no invented targets)

- Latencies are dominated by VM/container + tsx runtime overhead at this
  dataset size; DB time for the same queries is sub-ms to ~10ms (P5 EXPLAINs
  on 20k rows remain the scale evidence: salary index scan 0.05ms, skills
  GIN bitmap ~8.5ms, FTS ~6.7ms).
- Worker claim throughput ≈3,737/s (P5 measurement) — orders of magnitude
  above observed notification rates.
- No new bottleneck was introduced by P6.6 changes (metrics middleware adds
  a finish-hook timestamp per request; health p95 13ms incl. DB ping).
- Production hardware will differ; re-baseline on the target host during
  activation (same script shape: concurrency × scenarios above).
