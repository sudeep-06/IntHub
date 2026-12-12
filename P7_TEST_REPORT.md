# P7 — Test Report

## New/changed tests

| Area | Tests | Result |
| --- | --- | --- |
| Matching v2 unit (`matching.test.ts` extension) | 5 new (required/preferred, experience edges, role/location/salary, unparseable salary, zero-hit) | ✅ (13 total in file) |
| Search P7 integration (`search-p7.test.ts`) | 7: title-boost ordering, fingerprint dedupe, suggestions (real data), context components end-to-end, combined filters, saved-search CRUD+sanitization+isolation, unauthenticated rejection | ✅ |
| Migrations | 0004/0005 (P5/P6.5) + 0006 expectations | ✅ |

One real defect was found and fixed by these tests: Drizzle `ANY(arrayParam)`
binding silently failed for batch `jobSkills` lookup (caught→empty) — replaced
with a bound IN-list; context-scoring test then passed.

## Full regression (executed)

| Suite | Result |
| --- | --- |
| TypeScript 6/6 projects | ✅ |
| ESLint api+web | ✅ |
| API tests | ✅ **120 passed, 2 skipped** (live Resend/S3 gated) |
| Web tests (node env) | ✅ 23/23 |
| matching-engine | ✅ 3/3 |
| Production build | ✅ (initial JS 520KB/159KB gzip) |
| Dependency audit | ✅ clean (carried from P5) |

## Benchmarks

20k-row EXPLAIN + API latency recorded in `P7_PERFORMANCE_REPORT.md`
(seeded synthetic fixture only in the disposable test DB, truncated after;
never introduced into staging/marketplace data — integrity rule).

## Skipped/blocked (explicit, unchanged)

- jsdom DOM suite (5 tests): still blocked (duplicate-React; P5 evidence) — preserved, skipped, excluded; node-env web suites pass.
- Live Resend/AWS (no credentials): gated suites skip; mock/MinIO evidence stands (P6.3/P6.4).
- GitHub Actions execution: push not authorized; local pipeline equivalence stands (P6.2/P6.4).
