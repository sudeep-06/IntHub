# P7 — Performance Report

Conditions: local PostgreSQL 15 (5433) seeded with 20,000 published jobs
(synthetic benchmark fixture, truncated afterwards — never mixed into
marketplace data, per integrity rules); API via local tsx server; staging
numbers from P6.5/P6.6 runs on the 315–398-job persistent stack are cited
where noted. All figures executed in P7.

## Query plans (EXPLAIN ANALYZE, 20k rows)

| Query | Plan | Time |
| --- | --- | --- |
| Salary-desc listing | Index Scan `jobs_salary_sort_idx` | 0.05ms (unchanged from P5 fix) |
| Skills filter (`tags_lower && ARRAY['react']`) | Index Scan `jobs_published_posted_idx` + filter (planner-optimal at 20% density) | 0.04ms |
| FTS relevance with P7 boost expression | Seq Scan + top-N heapsort over 4,020 matches | 10.9ms |
| FTS plain (P5 baseline) | Seq Scan + top-N | 6.7ms |

The P7 title-boost/recency expression adds ~4ms at 20k rows (sort over the
match set) — accepted cost for relevance quality; at 200k rows it would want
a materialized rank column (documented future option, not built speculatively).

## API latency (20k-row DB, 12-way concurrency, n=60)

| Scenario | p50 | p95 | p99 | Errors |
| --- | --- | --- | --- | --- |
| Anon FTS `q=react engineer` | 63ms | 101ms | 114ms | 0 |
| Auth score-ordered feed (context scoring v2) | 104ms | 193ms | 197ms | 0 |
| Auth skills filter | 96ms | 150ms | 161ms | 0 |

Auth feed pays: session attach + profile view for context + 500-candidate
fetch + batch job_skills + scoring 500 rows — the documented bounded path.
DB time within these requests is single-digit ms; the rest is app/VM overhead.

## Frontend

Initial JS 520KB raw / 159KB gzip (lazy Admin/Company/Recruiter chunks +
Dexie lazy chunk unchanged); dashboard now does **one** scored fetch instead
of two. No other bundle changes; no caching layer added (Dexie cache remains
feed-only read-through, unchanged).
