# P8 — Load Test Report

Profiles executed against the local API server (tsx, laptop VM) on an
isolated 20,000-job seeded test DB (synthetic fixture, truncated after —
never in staging/marketplace data). Concurrency 12, n=60 per scenario.

| Scenario | p50 | p95 | p99 | Errors |
| --- | --- | --- | --- | --- |
| Anon FTS relevance (`q=react engineer`) | 54ms | 107ms | 109ms | 0 |
| Auth score-ordered feed (SQL window, v2 scoring) | 150ms | 184ms | 208ms | 0 |
| Auth skills filter | 98ms | 134ms | 135ms | 0 |
| Anon salary_desc (deduped SQL) | 37ms | 47ms | 54ms | 0 |
| Anon newest (deduped SQL) | 35ms | 49ms | 65ms | 0 |

Worker throughput: 300 claim+complete cycles in 82ms ≈ **3,671/s** (pg pool,
autocommit — queue ceiling, not handler cost). Pool waiting stayed 0 in
admin metrics snapshots at idle; no connection exhaustion under load.

Concurrency correctness (automated, 3 consecutive green runs):
- 8 parallel duplicate applications → 1 row, same id returned to all.
- Racing stage transitions → optimistic-concurrency 409 for the loser when
  interleaved at read time, or a valid sequential linearization otherwise;
  timeline chain invariant holds in both cases (this exposed and fixed a
  real TOCTOU defect: row-lock `FOR UPDATE` in the transition transaction).
- 6 parallel saves → 1 bookmark; parallel saved-search creates + duplicate
  email enqueue → single delivery/provider send.

Staging-stack latencies (P6.5/P6.6, 315–398 jobs) remain the production-like
reference; this report's 20k numbers are the scale headroom evidence.
