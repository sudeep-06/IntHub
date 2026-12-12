# P8 — Database Optimization Report

## Migrations added

| Migration | Change | Measured effect (20k rows) |
| --- | --- | --- |
| 0008_dedupe_indexes | Expression indexes on dedupe key × (posted_at, salary) orderings | DISTINCT ON page queries 43ms sort → 0.05ms index scans |
| 0009_dedupe_partial | Replaced with partial (`status='published'`) versions | GROUP BY dedupe counts 70ms → ~8ms; index-only scans |

0007 (history `seq` identity) is a correctness migration (deterministic
timeline order), not perf.

## Query-plan evidence (EXPLAIN ANALYZE, 20k published jobs)

- Newest deduped page: `Index Scan jobs_dedupe_posted_idx` 0.055ms.
- Salary deduped page: `Index Scan jobs_dedupe_salary_idx` 0.038ms.
- Skills filter page: `Index Scan jobs_published_posted_idx` + filter 0.044ms.
- FTS relevance (boosted): Seq Scan + top-N heapsort over 4,020 matches, 10.9ms.
- Dedupe count (GROUP BY form): HashAggregate over seq scan, 7.7ms.

## N+1 audit

Feed: 1 jobs query + 1 batch job_skills query (IN-list) + 1 skills lookup.
Dashboard: previously 2 scored fetches → now 1 (meta.total carries the count).
Detail: 1 + batch skills. Saved lists: single join query. No per-row queries
remain in hot paths (verified by code inspection + query-shape tests).

## Pooling

Pool max=10/process; `/admin/metrics` exposes total/idle/waiting. Load runs
(12-way concurrency) showed waiting=0 at idle snapshots; guidance stands:
scale = replicas × pool budget, PgBouncer beyond ~5 replicas.
