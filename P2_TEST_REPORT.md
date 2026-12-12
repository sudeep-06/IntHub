# P2 — Test Report

Environment: Node 24.13, PostgreSQL 15.17 local cluster (5433),
`inthub_test` integration DB + `inthub_dev` migrated DB. All runs 2026-12-11.

## Workspace verification (final)

| Check | Result |
| --- | --- |
| `pnpm -r typecheck` | ✅ 6/6 projects |
| `pnpm -r lint` | ✅ api + web zero warnings |
| API tests (`DATABASE_URL=…inthub_test`) | ✅ **67/67** (12 files) |
| Web tests (node env) | ✅ **23/23** (tokens 14, result 5, api-client 4 new) |
| matching-engine | ✅ 3/3 |
| Production build (`pnpm build`) | ✅ |
| Live smoke (API + worker, migrated dev DB) | ✅ **18/18 checks pass** |

API suites skip (never fake) when `DATABASE_URL` is unset; CI must provision PostgreSQL.

## P2 suites added (28 new API tests)

| File | Tests | Covers |
| --- | --- | --- |
| `candidate-domain.test.ts` | 5 | Extended profile + completion, education/experience/certifications CRUD + ownership, year-range validation, privacy visibility (private 403 / public no-contact), photo upload + authorized download |
| `company-recruiter.test.ts` | 6 | Invitation create→accept, email-mismatch 403, verification request→admin verify, member-admin guard surface, logo upload/serve, member-only member list |
| `job-lifecycle-search.test.ts` | 7 | Draft invisibility, publish visibility, non-member edit/publish 403, lifecycle edges (pause/reopen/close/archive + 409s), salary/workplace/skills filters, salary sorts, stable pagination (disjoint pages), FTS keyword search, `expireDueJobs` sweep |
| `application-lifecycle.test.ts` | 6 | Draft-apply 404, idempotency-key replay, duplicate-active prevention, candidate stage-change 403, invalid transition 400, history timeline, internal-notes privacy, recruiter stage/search filters, withdraw + terminal state, worker notification |
| `saved-admin.test.ts` | 4 | Saved pagination meta, duplicate-save idempotence, unsave, per-user isolation, admin companies/jobs lists, job moderation archive, audit-log presence, non-admin 403s, suspended-user login/session rejection |
| `api-client.test.ts` (web) | 4 | Error-envelope parsing (code/message), legacy string errors, offline-cache fallback only on network failure, HTTP errors not hidden by cache |

Pre-existing suites (39) were updated for the new lifecycle (draft→publish
fixtures, stage names, queue-drained notifications, 0002 expectations) and pass.

## Migration verification

- Clean schema: 0001+0002 apply, idempotent re-run, FK + CHECK enforcement (`migrations.test.ts`).
- Real dev DB: 571 jobs `active→published`, 2 applications remapped, 2 history seeds, FTS vectors 571/571 (SQL-verified).

## Live smoke (18 checks, API+worker running)

Readiness with migrated data; recruiter register; company create; draft
hidden from feed; publish; FTS search finds job; candidate register;
education add; save; apply; idempotent replay; recruiter stage advance;
internal-notes hidden; **worker-delivered notification**; timeline length 2;
withdraw; saved list. Email jobs observed dead-lettering honestly
(`email_provider_not_configured`, attempts/backoff in worker log).

## Blocked / not run (honest)

- **jsdom DOM tests still blocked** (unchanged from P1): `shell.test.tsx`
  (5 tests) preserved + skipped + excluded from the node run; `test:dom`
  fails at environment load with the tracked css-color/lru-cache error.
  Not counted as passing anywhere.
- Playwright E2E not run (no browser harness in this environment).
- Frontend page flows are covered by typecheck/lint/build + API-client
  unit tests; full browser interaction testing awaits the jsdom fix.
