# P8 Initial Audit (verified against source, 2026-12-11)

## Matching duplication (confirmed)

- **Authoritative-in-practice**: `apps/api/src/matching.ts` — P7 v2 scorer
  (legacy 60/40 skills formula + optional context components), used by the
  jobs feed via `jobToJson`. Tests: `apps/api/tests/matching.test.ts` (13).
- **Unused duplicate**: `packages/matching-engine` (`CONFIG_V1` +
  `calculateMatch`, proficiency/role/experience/location model) — grep proves
  **zero consumers** outside its own tests (written in P3 to make the
  workspace green). Two scorers, two weight systems, one dead.
- `job_skills` is populated since P7 (employer jobs only); ingestion leaves it
  empty by design (provider tags ≠ declared required/preferred).

## Search path bounds (confirmed)

- Score-ordered feed (signed-in, no query): `listPublicCandidates` fetches
  ≤500 rows ordered by **recency**, then exact-scores/sorts/paginates in
  memory. The 500-window is recency-biased — a high-overlap older job can be
  crowded out. This is the deferred bounded-fetch issue.
- SQL paths (newest/salary/FTS): paginated in SQL with DB counts, but
  dedupe is **post-fetch within-page only** (service-level), so `meta.total`
  counts duplicates and pages can shrink below `limit`. Totals ≠ returned
  universe — the P7-documented accuracy gap.
- Indexes in effect: FTS GIN (trigger vector), tags_lower GIN (0005),
  salary-sort composite (0004), status+posted composite, PK/unique source.
  P5 EXPLAINs: salary 0.05ms, FTS ~6.7ms, skills bitmap ~8.5ms @20k rows.

## Consolidation decision

Move the **production** P7 scorer (exact code, exact weights) into
`packages/matching-engine` as the single implementation; delete the unused
CONFIG_V1 engine; `apps/api/src/matching.ts` becomes a re-export shim so all
existing imports/tests keep working. API gains a `workspace:*` dependency.
No score changes: same formulas, same tests relocated/extended.

## P8 plan

1. Consolidate scorer + fingerprint into the package; regression-pin scores.
2. Score-path: SQL-ordered candidate window (tag-overlap proxy DESC, then
   recency) replacing the recency-only 500 window; exact scoring unchanged
   inside the window (documented bound).
3. SQL dedupe via `DISTINCT ON (dedupe_key)` + `COUNT(DISTINCT …)` totals on
   all SQL sorts incl. industry-join path; remove service-level SQL dedupe.
4. Concurrency tests (parallel duplicate applies, racing stage updates,
   saved-search races) + load benchmarks on 20k local dataset + staging smoke.
5. Redeploy staging via pipeline; regression; docs (8 deliverables).
