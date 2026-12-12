# P1 — Test Report

Environment: Node 24.13, PostgreSQL 15.17 (local cluster, port 5433,
`inthub_test` / `inthub_dev`), pnpm 10.20. All results below are actual
executions during P1 (2026-12-10).

## 1. Workspace verification

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (all 6 projects) | `pnpm -r typecheck` | ✅ PASS (api, web, matching-engine, job-normalization, shared-types, validation) |
| ESLint (api + web; packages define no lint script) | `pnpm -r lint` | ✅ PASS, zero warnings |
| API tests (PostgreSQL integration) | `DATABASE_URL=…inthub_test pnpm --filter @inthub/api test` | ✅ 39/39 passed (7 files) |
| Web tests (node environment) | `pnpm --filter @inthub/web test` | ✅ 19/19 passed (tokens 14, result 5) |
| Web DOM tests (jsdom) | `pnpm --filter @inthub/web test:dom` | ⚠️ **BLOCKED — not passing, not counted** (see §4) |
| matching-engine tests | `pnpm --filter @inthub/matching-engine test` | ✅ 3/3 passed (new real tests; previously “no test files found” exit 1) |
| Web production build | `pnpm --filter @inthub/web build` | ✅ PASS (Dexie lazy-loaded) |

Without `DATABASE_URL`, API integration suites **skip** (they never fake a
database). CI must provision PostgreSQL and set `DATABASE_URL`.

## 2. API suite breakdown (39 tests)

| File | Tests | Covers |
| --- | --- | --- |
| `tests/matching.test.ts` (pre-existing) | 8 | Deterministic scoring + HTML stripping (pure) |
| `tests/auth.test.ts` | 8 | Register/login/logout, cookie flags, duplicate 409, validation 400, generic login failure, password-change session revocation, env-demo login, legacy `/api` alias |
| `tests/rbac-isolation.test.ts` | 8 | Cross-candidate reads/writes denied, skill-delete scoping, admin-only endpoints, last-admin protection, related vs unrelated recruiter applicant access, company-management guard, unauthenticated 401s |
| `tests/api-foundation.test.ts` | 5 | Health + readiness, 404 error envelope + requestId, pagination meta (3 jobs → 2+1), limit validation, auth rate limiting (429 after configured max) |
| `tests/marketplace-flow.test.ts` | 5 | Company → employer job → public feed → apply (idempotent) → recruiter notification → stage advance → candidate notification → saved-job isolation → text resume owner scoping |
| `tests/worker.test.ts` | 4 | `resume.process` marks upload ready, notification dedupe by key, queue idempotency keys, unconfigured email retries → dead-letter (memory queue) |
| `tests/migrations.test.ts` | 1 | Clean-schema migration apply, idempotent re-run, expected tables, FK enforcement |

## 3. Database migration verification

- Clean-environment migrations: `0001_init.sql` applied from an empty
  schema, second run a verified no-op; FK violation correctly rejected.
- SQLite → PostgreSQL against the real P0 database
  (`apps/api/data/inthub.db`, untouched on disk):
  users 2 · candidate skills 7 · jobs 313 · saved jobs 2 ·
  applications 2 · resumes 0 · sessions intentionally 0 (4 skipped) ·
  demo user migrated **disabled**. Zero skipped rows.
- Live smoke (API on migrated dev DB): `/health` + `/health/ready` OK
  (313 jobs at boot), demo login (env-seeded), `/auth/me`, `/jobs?limit=2`
  with `meta.total`, `/skills`, `/dashboard` KPIs, 401 envelope when
  unauthenticated, logout revocation — all correct. The feed also triggered
  a real background refresh (provider fetch succeeded server-side).

## 4. Known blocked area — jsdom / css-color (explicitly NOT passing)

`jsdom@25.0.1` vendors `@asamuzakjp/css-color`, whose CJS bundle fails
(`lru-cache` resolution / `LRUCache is not a constructor`) while merely
**loading/collecting** the DOM suite (`tests/unit/shell.test.tsx`, 5 tests).
P1 handling, per constraints (no dependency upgrade to conceal):

- Suite preserved verbatim in the repo with `describe.skip` + explanation.
- Excluded from the supported default (`node`) web run via
  `vitest.config.ts` `exclude`, with a config comment.
- Runnable on demand: `pnpm --filter @inthub/web test:dom` — currently
  fails at environment load with the tracked error (exit 1). It is **not**
  reported as passing anywhere.
- Unblock path (P2): upgrade jsdom/@asamuzakjp/css-color to compatible
  versions (or switch test env to happy-dom), remove the exclusion and
  `.skip`, and re-verify.

## 5. Skipped/untested coverage (honest inventory)

- Frontend: DOM/component integration (above), E2E (Playwright scripts
  exist but were not run in P1 — no browser harness in this environment).
- API: email sending (provider not configured — handler dead-letters by
  design, tested), Redis paths (not implemented in P1), assessment flows
  (client-side placeholders unchanged), file-download happy path beyond
  upload→process (covered indirectly by worker test + storage abstraction).
- No flaky tests observed across repeated runs; suites are single-fork and
  truncate between contexts for determinism.
