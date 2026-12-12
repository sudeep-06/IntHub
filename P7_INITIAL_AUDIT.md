# P7 Initial Audit (verified against source, 2026-12-11)

## Search today

- `GET /jobs`: SQL filters (FTS `search_vector` trigger+GIN, workplace,
  employment type, location/company ILIKE, industry join, salary/experience
  range overlap, posted-within, skills via `tags_lower` GIN overlap (0005),
  company/source), sorts newest/salary_asc/salary_desc (index-backed after
  0004)/relevant (ts_rank; score-ordered bounded 500-row fetch when signed-in
  without query), page/limit + `meta` totals. Stable tie-breaks (posted,id).
- Gaps: relevance is pure `ts_rank` (no title boost, no recency component);
  no suggestions endpoint; no saved searches; frontend exposes only
  q/workplace/type/posted/sort/page (salary/experience/skills/location
  filters API-supported but no UI); job-detail links drop filter query params.

## Matching today (duplication confirmed)

- API feed uses `apps/api/src/matching.ts` `scoreJob`: single-factor skills
  overlap (60% tag coverage capped 4 / 40% skill usage capped 4, title-word
  fallback), returns score/matched/missing. No required-vs-preferred split,
  no experience/role/location/salary components, no breakdown, no weights config.
- `packages/matching-engine` (`CONFIG_V1` + `calculateMatch`) implements the
  richer explainable model (weights, proficiency, role, experience, location)
  but is **not wired into the API feed** (different CandidateProfile shape,
  verified skills, etc.) — pre-existing duplication documented since P1.
- `job_skills` table exists but is **never populated** (ingestion and employer
  create both skip it) — required/preferred distinction is therefore unavailable.
- `jobs.fingerprint` column exists but is **never populated** — cross-source
  duplicates (same posting on Remotive+Arbeitnow) cannot be detected/deduped.

## Performance evidence carried in

20k-row EXPLAIN baseline (P5): FTS ~6.7ms (seq-optimal at 20% selectivity),
salary sort 0.05ms after 0004, skills GIN ~8.5ms DB / API p50 81ms after 0005,
queue claims ≈3,737/s. Staging (398 jobs) p50s 46–157ms under concurrency are
VM/runtime-dominated. N+1 check: feed does 1 jobs query + 1 skills query;
dashboard calls `listForUser` twice (count + top-5) — a removable double fetch.

## P7 plan (no rewrites, no new infra)

1. Matching v2 in the existing API scorer: configurable weights,
   required/preferred skills when present, experience/role/location/salary
   components with renormalized missing-data handling, explainable breakdown;
   legacy no-context calls keep exact legacy scores (tests preserved).
2. Populate `job_skills` for employer jobs (required/preferred arrays);
   compute ingestion `fingerprint` (sha256 of normalized parts) and dedupe
   feed results by fingerprint.
3. Relevance: title-match boost + small recency term in SQL ordering
   (deterministic, documented formula); suggestions endpoint from real data.
4. Saved searches (migration 0006 + CRUD) + frontend save/apply; frontend
   salary/experience/skills/location filters URL-synced; detail links preserve
   discovery params.
5. Dashboard single-fetch optimization; EXPLAIN + latency re-benchmarks;
   full regression; docs.
