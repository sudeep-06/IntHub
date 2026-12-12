# P8 — Final Report: Marketplace Scale, Matching Consolidation & Reliability

## Verdict: PASS WITH LIMITATIONS

All P8 objectives are met with live evidence. Limitations are the carried
external ones (live Resend/AWS/GitHub execution credential-blocked since
P6.3; jsdom DOM suite blocked) — none introduced or concealed by P8.

## Matching consolidation
- Single authoritative scorer now lives in `packages/matching-engine`
  (`scorer.ts`); the unused CONFIG_V1 engine was deleted (zero consumers,
  verified by grep). API re-exports via `apps/api/src/matching.ts` shim;
  all consumers (feed, detail, dashboard) use the same implementation.
- Semantics preserved exactly (legacy tests byte-identical; weights exported
  and asserted). Fingerprint computation also consolidated into the package.

## Search scalability
- Score path: SQL-ordered bounded window (tag-overlap proxy) replaces the
  recency-only 500 fetch; exact v2 scoring unchanged inside the window.
- SQL dedupe everywhere with accurate totals (`DISTINCT ON` + GROUP BY
  counts, expression indexes 0008/0009): newest/salary page queries are
  index scans (0.04–0.06ms @20k rows); dedupe count ~8ms.
- Dashboard double-fetch eliminated.

## Reliability defect found & fixed
Racing application stage transitions could both succeed from a stale read,
corrupting timeline semantics. Fixed with row-lock + optimistic-concurrency
409 inside the transition transaction, plus monotonic history ordering
(migration 0007). Concurrency suite (parallel applies, racing transitions,
parallel saves, parallel searches/email dedupe) passes repeatedly.

## Benchmarks (actual, reproducible conditions in P8_LOAD_TEST_REPORT.md)
20k-row DB: FTS p50 54ms, score-feed p50 150ms, skills p50 98ms,
salary/newest deduped p50 35–37ms (12-way concurrency); queue claims
≈3,671/s; zero errors in all scenarios.

## Changed files (principal)
- `packages/matching-engine/src/{scorer,index,matching-engine.test}.ts`,
  package.json (exports; pruned deps) — deleted `matching-engine.ts` (CONFIG_V1).
- `apps/api/src/matching.ts` (shim), `modules/jobs/{providers,repository,service,routes}.ts`
  (fingerprint import, SQL dedupe, score window, suggestions, context wiring),
  `modules/applications/{repository,service}.ts` (row-lock + optimistic concurrency),
  `modules/candidates/service.ts` (dashboard single fetch + context),
  `modules/searches/routes.ts` (new, from P7), migrations 0006/0007/0008/0009,
  schema.ts parity.
- Frontend: `lib/api.ts`, `JobBoardPage.tsx`, `RecruiterJobsPage.tsx` (P7 items),
  carried through P8 regression; staging redeployed with P8 code via pipeline
  (migration 0009 applied, smoke pass, release record updated).

## Remaining bottlenecks & risks
Bounded 500-row score window (documented), FTS sort over match set at very
large corpora (materialized rank = next lever), single-instance rate limiting,
945MB image, live external integrations still credential-blocked, jsdom suite
blocked. None block the P8 acceptance criteria.
