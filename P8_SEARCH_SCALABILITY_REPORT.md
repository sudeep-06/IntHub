# P8 — Search Scalability Report

## Bounded score path (fixed)

Before: signed-in relevance feed fetched the **newest 500** rows and exact-scored
them in memory — high-overlap older jobs could be crowded out by recency.
After: `listScoreCandidates` orders the window in SQL by exact tag-overlap
count `count(tags_lower ∩ candidateSkills) DESC, posted_at DESC, id ASC`
(GIN-backed), then exact v2 scoring sorts within the window. The bound is now
relevance-aware; exact semantics inside the window are unchanged.
Regression test added (score-ordered feed sortedness) after a bench caught a
SQL defect (`cardinality(boolean)` — overlap returns boolean; replaced with a
scalar subquery count).

## SQL dedupe with accurate totals (fixed)

All SQL sorts (newest / salary / FTS-relevance / industry-join) now dedupe in
SQL via `DISTINCT ON (dedupe_key)` where dedupe_key =
`fingerprint or id`, ordered by `(dedupe_key, <sort>)`, with totals from
`COUNT(DISTINCT …)` rewritten as GROUP BY subquery counts (measured 70ms →
~8ms at 20k rows). No duplicates across pages; metadata totals match the
deduped universe (test-asserted). Service-level dedupe remains only for the
in-memory score path.

Measured cost of correctness: initial DISTINCT ON forced full sorts
(newest 43ms, salary API p50 438ms at 20k rows under load). Fixed with
expression indexes (0008, then partial 0009 for index-only scans):
newest page query 0.055ms, salary page query 0.038ms (EXPLAIN ANALYZE, 20k rows).

## Index effectiveness (verified by EXPLAIN)

- FTS: seq+top-N over match set (10.9ms @20k, 20% selectivity — planner-optimal).
- Skills: GIN `tags_lower` overlap / index-ordered scans (<0.1ms page queries).
- Salary: composite index (0004) + dedupe expression index (0009).
- No new infrastructure (no Elasticsearch/Redis) — justified by measurements.
