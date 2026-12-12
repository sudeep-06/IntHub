# P2 Initial Audit — IntHub (verified 2026-12-11)

Method: inspected the full repository (backend modules, schema/migrations,
auth middleware, frontend pages/components, API client, shared packages),
read the P1 reports, and re-ran the baseline suite against a local
PostgreSQL 15 cluster. P1 claims were **verified, not assumed**.

## Baseline (re-run at P2 start)

| Check | Result |
| --- | --- |
| `pnpm -r typecheck` | ✅ 6/6 projects |
| `pnpm -r lint` | ✅ api + web, zero warnings |
| API tests (`DATABASE_URL=…inthub_test`) | ✅ 39/39 (7 files, real PostgreSQL) |
| Web tests (node env) | ✅ 19/19 (tokens 14, result 5); DOM suite jsdom-blocked (see P1 report) |
| matching-engine tests | ✅ 3/3 |

## Implemented (P1, working — do not rebuild)

- Backend: session-cookie auth (hashed tokens, revocation), scrypt passwords,
  candidate/recruiter/admin RBAC middleware, modular routes/services/repos,
  Drizzle + single migration `0001_init.sql`, SQLite→PG data preserved.
- Features: registration/login/logout/demo(env-gated), candidate profile
  (headline/location/links/experience_years), skills CRUD, text resume +
  owner-only file upload/download, companies CRUD + membership, jobs feed
  (Remotive/Arbeitnow server ingestion, q/remote/minScore filters, scoring),
  saved jobs (basic), applications (legacy stages
  saved/applied/interviewing/offer/rejected), notifications (synchronous
  creation), admin user list + role/status + stats, PG-backed queue + worker
  handlers (jobs.ingest/resume.process/application.notification/email.send
  honest-fail), `/api/v1` envelope + legacy alias, health/readiness.
- Frontend: Welcome/auth, dashboard, job board, tracker, resume, analytics,
  profile, skills, settings, assessments shells, Company + Admin pages (P1),
  role-aware TopNav, Dexie lazy read cache for the job feed.

## Partial (exists but incomplete vs P2 requirements)

- Candidate profile: no phone/photo/designation/expected salary/notice
  period/privacy settings/completion %; no education, experience, or
  certification entities (UI or API).
- Resumes: file download is owner/admin only (no signed URLs, no related-
  recruiter access); no resume manager UI for uploaded files.
- Companies: no verification workflow, no invitations, no logo upload,
  no headquarters field; member management is API-only (no list UI beyond CRUD).
- Jobs: single `active` status (no draft/published/paused/closed lifecycle),
  missing department/workplace/salary-range/experience-range/responsibilities/
  qualifications/benefits/deadline/vacancy fields; search fetches ≤1000 rows
  and filters/scores in memory (no FTS, no SQL salary/experience filters, no
  stable keyset-style ordering guarantees beyond postedAt).
- Applications: legacy stages only; no status-history table, no withdraw,
  no recruiter internal notes, no idempotency key; notifications written
  synchronously in services instead of via the queue.
- Admin: no company verification queue, no job moderation, no audit log.
- Frontend: no public (unauthenticated) job search/detail/company pages
  (`/jobs` sits behind RequireAuth), no saved-jobs page, no notifications
  page, no recruiter job-management/applicant-pipeline pages, Tracker uses
  legacy stage labels.

## Missing entirely

Education/experience/certification CRUD; profile photo; signed resume
downloads; company invitations + verification; job lifecycle transitions +
automatic expiration; PostgreSQL full-text search; application
history/withdraw/internal-notes/idempotency; saved-jobs pagination;
job-expiry notifications; audit logging; recruiter dashboards.

## Duplication / drift risks found

- `packages/matching-engine` (rich scorer) vs `apps/api/src/matching.ts`
  (simple scorer): pre-existing, documented in P1; P2 keeps the API scorer
  for feed ranking and does not add a third implementation.
- Dashboard/analytics stage names are hardcoded in
  `modules/candidates/service.ts` — must move with the new lifecycle.
- Frontend `Stage` type mirrors backend stages — must change together.

## P2 plan (sequential)

1. Migration `0002` + schema: candidate extras + education/experience/
   certifications; company verification/invitations/logo; job lifecycle
   fields + FTS vector; application lifecycle + history + internal notes +
   idempotency; audit log. Data-mapped stage/status conversions.
2. Backend domains (candidates → companies/recruiters → jobs lifecycle +
   search → applications → saved jobs → resumes signed downloads → admin
   moderation/audit → worker events/expiry).
3. Frontend integration (api client, public pages, candidate profile/resume/
   saved/tracker, recruiter jobs/applicants/dashboard, admin extensions).
4. Tests per domain + smoke with worker; docs (`P2_*` deliverables).
