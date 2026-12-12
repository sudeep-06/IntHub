# P2 Implementation Report — Core Job Marketplace

Date: 2026-12-11 · Builds on P1 (verified by re-running its baseline first —
see `P2_INITIAL_AUDIT.md`). No commits made, per instructions.

## Implemented (end-to-end, tested)

**Candidates** — extended profiles (phone, designation, summary, expected
salary, notice period, photo upload, privacy visibility, server-computed
completion %), education/experience/certification CRUD with ownership checks,
skills (P1), resume text + private file storage with **signed, expiring
download links** authorized for owner/admin/related recruiters.

**Companies & recruiters** — company profiles (HQ, industry, logo upload),
membership with role checks, **invitation lifecycle** (create/list/revoke/
accept, hashed expiring tokens, email-match enforcement), **verification
workflow** (request → admin decision; members can never self-approve, even
member-admins), recruiter profiles/applicant views with company isolation.

**Jobs** — full lifecycle `draft → published → paused → closed/expired/archived`
with permission-gated transitions and audit entries, employer CRUD, automatic
expiration sweep + expiring-soon/expired notifications, visibility rules
(public = effectively published only). Ingested Remotive/Arbeitnow jobs are
published with derived workplace/FTS vectors.

**Discovery** — server-side filtering (FTS text search via trigger-maintained
tsvector+GIN, workplace, employment type, location, industry, salary-range
overlap, experience-range overlap, posted-within, required skills, company),
deterministic SQL pagination, sorts (relevant incl. ts_rank, newest, salary
asc/desc), URL-synced filters + pagination in the UI. No whole-table browser fetches.

**Applications** — `applied → under_review → shortlisted → interview →
offered → hired` (+ rejected/withdrawn), transactional creation with history
rows for every transition, duplicate-active prevention (partial unique index),
submission idempotency keys, candidate withdraw, recruiter internal notes
(never exposed to candidates), stage/search/sort applicant filtering,
event notifications via the worker queue.

**Saved jobs** — unique (user, job) constraint, idempotent save, paginated
list retaining closed jobs with status, per-user isolation.

**Admin** — user management (P1) + company verification queue, job moderation
(archive/close/publish/pause), marketplace stats, append-only **audit log**
(admin actions, verification, lifecycle, download tokens).

**Frontend** — public job board/detail + company pages (signed-out browsing),
candidate dashboard/profile editor/resume manager/saved jobs/tracker with
history, recruiter dashboard/jobs/applicants/company pages, admin extensions,
notifications page. Every action calls a real API; destructive actions confirm;
loading/empty/error states throughout; TanStack invalidation on mutation.

## Tested

TypeScript 6/6 ✅ · ESLint ✅ · API **67/67** (28 new P2 tests; real
PostgreSQL) ✅ · Web node-env **23/23** (incl. 4 new API-client tests) ✅ ·
matching-engine 3/3 ✅ · production build ✅ · migrations clean-apply +
idempotency + FK ✅ · live smoke API+worker **18/18** ✅ (details:
`P2_TEST_REPORT.md`).

## Partially implemented

Email delivery (queue jobs exist; no provider configured → honest
dead-lettering), invitation-token delivery to inviter (until email exists),
score-based relevance over a bounded 500-row SQL-filtered set (FTS relevance
with a query is fully SQL), industry filter for employer jobs only,
resume download for recruiters when attached to the application,
compact education/experience UI forms, in-memory rate-limit/cache stores.

## Not implemented

Email verification/password reset, server-side assessments, saved-search
alerts engine, CDN image handling, dedicated search service (documented
replacement path), Redis implementations.

## Blocked

jsdom DOM/component tests (5 preserved shell tests) — dependency-level
`jsdom@25`/`@asamuzakjp/css-color` incompatibility, unchanged from P1,
explicitly tracked in `P2_KNOWN_LIMITATIONS.md` and not reported as passing.
Playwright E2E not run (no browser harness here).

## Database changes

Migration `0002_marketplace.sql`: candidate/company/job/application
extensions, 6 new tables, FTS trigger+index, stage/status data mappings
verified on real data. See `P2_DATABASE_CHANGES.md`.

## API changes

See `P2_API_CONTRACTS.md` (delta over `docs/API_CONTRACTS.md`).

## Security

See `P2_SECURITY_REPORT.md` (isolation matrix, signed downloads, upload
validation, no-self-approval verification, audit logging, suspended-user
session rejection).

## P3 recommendations

1. Unblock DOM tests (jsdom bump or happy-dom) + browser E2E in CI.
2. Email provider (SMTP/SES) behind `email.send`; password reset + email verification; emailed invite links.
3. Redis cache/rate-limit/queue + S3 storage behind existing interfaces; run worker autoscaling.
4. Materialized job_skills extraction + persisted match scores; consider OpenSearch when corpus/search load warrants (FTS column/query shape already isolates this).
5. Server-side assessments + verified skills; saved-search alerts.
6. Remove legacy `/api` alias after one release; argon2id rehash-on-login.
