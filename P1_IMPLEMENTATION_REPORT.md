# P1 Implementation Report — Architecture Realignment & Backend Foundation

Date: 2026-12-10 · Scope: P1 per the implementation prompt (Phases 1–8)
Companions: `P1_ARCHITECTURE_DECISIONS.md`, `P1_TEST_REPORT.md`,
`docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`

## 1. Summary

IntHub's pre-P1 reality was a working Express + SQLite server monolith
(`routes.ts`/`db.ts`/`auth.ts`) contradicting its own local-first
documentation, with single-role users, a hardcoded demo credential, no
RBAC, no pagination contract, and empty shared packages. P1 realigned the
architecture to the mandated **server-first modular monolith**: PostgreSQL
(Drizzle) is authoritative, modules have explicit routes/service/repository
boundaries, session auth now enforces candidate/recruiter/admin RBAC with
verified cross-user isolation, the API contract is standardized under
`/api/v1`, a PostgreSQL-backed background worker foundation exists, the
frontend integrates role-aware navigation + session-expiry handling +
optional Dexie read cache, and all P0 SQLite data was migrated and verified
without discarding a record. No UI was rebuilt; no commits were made.

## 2. What changed, by phase

### Phase 1 — Architecture documentation
- `docs/architecture/ADR-001-server-first-saas.md` (pre-existing, kept as normative) + new `ADR-002-foundation-choices.md`.
- Rewrote `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, `docs/SECURITY.md` for the server-first system (M0 local-first originals preserved: `ARCHITECTURE.local-first-v1.md` + git history); prepended a reconciliation map to `docs/DOMAIN_MODEL.md`; new `docs/MIGRATION_PLAN.md`; `.env.example`; `README.md` rewritten for current stack. Documented: source of truth, ownership, API boundaries, auth lifecycle, authz model, caching, failure/recovery.

### Phase 2 — Backend modules
New `apps/api/src/modules/` — `auth`, `users`, `candidates`, `skills`,
`companies`, `recruiters`, `jobs`, `applications`, `resumes`,
`notifications`, `admin`, `health` — each with routes/service/repository
(and schemas via Zod). Infrastructure in `src/infra/` (db client/schema/
migrator, queue, cache, storage, logger, worker), `src/middleware/`
(auth, security, rate limiting, request context), `src/shared/` (error
envelope, pagination/validation helpers), `src/config/env.ts`.
Deleted the P0 monolith files `src/db.ts`, `src/routes.ts`, `src/auth.ts`,
`src/jobs.ts`, `src/env.ts` (no duplicate implementations remain);
`src/matching.ts` retained as the pure scorer.

### Phase 3 — PostgreSQL
Drizzle schema + `0001_init.sql` (18 tables incl. ledger): users, sessions
(token hashes), candidate/recruiter profiles, user_settings, companies +
memberships, skill taxonomy + candidate_skills, jobs (+job_skills),
saved_jobs, applications (snapshot, partial-unique active index), resumes
(text + file metadata), notifications (dedupe), ingestion_runs,
background_jobs. FKs, CHECK constraints, indexes (incl. GIN on job tags),
timestamps, soft deletes. Transactional migrator + `db:migrate` /
`db:migrate:sqlite` scripts — see §4.

### Phase 4 — AuthN/AuthZ
scrypt passwords (P0-compatible `salt:hash`); opaque session tokens hashed
at rest; HttpOnly/SameSite=Lax cookies; logout revocation; password change
revoking other sessions; account soft-delete; roles candidate/recruiter/
admin (admin via `ADMIN_EMAILS`/admin action only); ownership checks on
every protected handler; auth rate limiting. Hardcoded demo credentials
**removed** — demo is env-gated (`ENABLE_DEMO_ACCOUNT` + env password).

### Phase 5 — API foundation
`/api/v1` + legacy `/api` alias; standardized success (`meta` pagination)
and error (`{error:{code,message,details},requestId}`) envelopes;
Zod validation; filtering/sorting/pagination on jobs and admin users;
auth + API rate limiting; helmet/CORS/origin-guard; `POST /jobs/refresh`
now admin-only (documented breaking change).

### Phase 6 — Frontend integration
`lib/api.ts`: `/api/v1` base, envelope-aware `ApiError` (with `code`),
401 session-expiry hook, `User.role`, company/recruiter/notification/admin
methods, jobs read-through Dexie cache (network-failure fallback only,
cleared on mutation). `lib/auth.tsx`: expiry handler clears auth+cache,
`RequireRole` guard. Role-aware `TopNav` (Company/Admin tabs) + new
`CompanyPage`/`AdminPage`; routes wired. CSP tightened to
`connect-src 'self'` (vite + vercel). Candidate pages unchanged.
Dexie (`lib/offline-cache.ts`, lazy-imported) is cache-only by construction.

### Phase 7 — Background processing
`background_jobs` PG queue (`FOR UPDATE SKIP LOCKED`, idempotency keys,
attempts, exponential backoff, dead-letter) + `src/worker.ts` handlers:
`jobs.ingest` (real ingestion), `resume.process` (storage-verified),
`application.notification` (real, deduped), `email.send` (fails loudly
until a provider is configured — never faked). Cache/storage/queue
interfaces are the Redis/S3 seams; `REDIS_URL` reserved, unused in P1.

### Phase 8 — Testing
See `P1_TEST_REPORT.md`: workspace typecheck ✅, lint ✅, API 39/39 ✅
(PostgreSQL-backed), web node-env 19/19 ✅, matching-engine 3/3 ✅,
production build ✅. DOM/jsdom suite remains **blocked and explicitly
unpassed** (§7).

## 3. Files created / modified / deleted

Created (principal): `apps/api/src/config|infra|middleware|shared|modules/**`,
`apps/api/src/worker.ts`, `apps/api/scripts/{migrate,migrate-sqlite,seed-demo}.ts`,
`apps/api/vitest.config.ts`, `apps/api/tests/{auth,rbac-isolation,api-foundation,marketplace-flow,migrations,worker}.test.ts`,
`apps/api/tests/helpers/harness.ts`, `apps/web/src/lib/offline-cache.ts`,
`apps/web/src/pages/{company,admin}/`, `packages/matching-engine/src/matching-engine.test.ts`,
`.env.example`, `docs/MIGRATION_PLAN.md`, `docs/architecture/ADR-002-*.md`,
`P1_IMPLEMENTATION_REPORT.md`, `P1_ARCHITECTURE_DECISIONS.md`, `P1_TEST_REPORT.md`.
Modified: API `app.ts`/`server.ts`/`package.json`; web `lib/api.ts`,
`lib/auth.tsx`, `TopNav`, `routes.tsx`, `WelcomePage`, `vite.config.ts`,
`vitest.config.ts`, `package.json`, `tests/setup.ts`, `tests/unit/shell.test.tsx`
(restored + skipped/documented); `docs/{ARCHITECTURE,DATABASE_SCHEMA,API_CONTRACTS,SECURITY,DOMAIN_MODEL}.md`;
root `package.json`, `README.md`, `vercel.json`, `pnpm-lock.yaml`.
Deleted: `apps/api/src/{db,routes,auth,jobs,env}.ts` (replaced by modules);
web direct `lru-cache` dependency (unused in app code).

## 4. Database changes & data migration

Schema/migrations as §2 Phase 3. SQLite→PostgreSQL executed against the
real P0 database: **2 users, 7 skills, 313 jobs, 2 saved, 2 applications,
0 resumes preserved; 4 sessions intentionally not migrated; demo user
preserved but disabled** (its old published password no longer works).
Source SQLite file untouched. Clean-schema migration + idempotency +
FK integrity proven by `tests/migrations.test.ts`. Details:
`docs/MIGRATION_PLAN.md`.

## 5. Security implementation

Hashed session tokens + revocation lifecycle; scrypt passwords; generic
login errors; server-side RBAC/ownership on all routes (frontend checks
UX-only); helmet/CORS/origin-guard; auth+API rate limits; Zod validation;
256kb body cap; structured redacted logs; env-only secrets (demo/admin
bootstrap included); `Secure` cookies in production; CSP `connect-src 'self'`.
No `any` type escapes, no suppressed TS errors, no weakened checks to pass tests.

## 6. Test execution (summary)

Full detail in `P1_TEST_REPORT.md`. Headline: typecheck 6/6 projects ✅ ·
lint ✅ · API 39/39 ✅ · web (node) 19/19 ✅ · matching-engine 3/3 ✅ ·
build ✅ · live smoke against migrated data ✅ · migrations verified ✅.

## 7. Known limitations & blockers

1. **jsdom/css-color DOM tests blocked** (`jsdom@25` vendored
   `@asamuzakjp/css-color` fails at load/collect). Suite preserved,
   skipped, excluded from the node run, runnable via `test:dom` (currently
   failing with the tracked error). **Not reported as passing.**
   Unblock = compatible jsdom/css-color upgrade or happy-dom (P2).
2. Email sending unimplemented (`email.send` dead-letters honestly);
   no password-reset/email-verification flows yet.
3. Rate-limit/cache stores in-memory (single-instance); Redis seams ready.
4. Matching scores computed per-request over a bounded 1000-row fetch
   (documented P1 behavior); materialized scores are P2.
5. Recruiter UI is foundation-level (company page + application inbox via
   API); full recruiter workspace pages are P2. Assessments remain
   client-side placeholders from P0.
6. Playwright E2E not run (no browser harness in this environment).

## 8. P2 recommendations

1. Unblock DOM tests (jsdom bump/happy-dom), re-enable shell suite, add E2E harness to CI.
2. Provision Redis (cache + rate-limit store + queue impl) and S3-compatible storage behind existing interfaces; wire `email.send` to a real provider + password-reset/verification flows.
3. Recruiter workspace: job posting UI, applicant pipeline views, company branding/members management UI; candidate assessments persisted server-side.
4. Materialized/persisted match scores + job_skills extraction at ingestion; search ranking beyond fetch-bound scoring.
5. Remove legacy `/api` alias after one release; transparent password rehash (argon2id) on login; audit logging table for admin actions.
6. CI: provision PostgreSQL service, run `db:migrate` + full suite incl. DOM tests; add restore-from-backup drill.
