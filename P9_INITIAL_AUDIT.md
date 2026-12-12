# P9 Initial Audit (read-only, 2026-12-11)

Scope inspected: P1–P8 reports (48+ report files at repo root), API modules
(auth, users, candidates, companies, recruiters, jobs, applications, resumes,
notifications, searches, skills, admin, health), PostgreSQL schema + migrations
0001–0009, `packages/matching-engine` (consolidated P8), web router
(`apps/web/src/app/router/routes.tsx`), staging stack + release record.

## Frontend routes (verified in router)

Public: `/`, `verify-email`, `reset-password`, `invite`, `jobs`, `jobs/:jobId`,
`companies/:companyId`. Candidate: `dashboard`, `tracker`, `saved`,
`notifications`, `candidates/:userId`, `resume`, `analytics`, `profile`,
`skills`, `assessments`, `settings/{account,alerts,privacy}`. Recruiter:
`recruiter`, `recruiter/jobs`, `recruiter/applications`, `company`. Admin:
`admin`. Catch-all 404. All routes have `RouteError` boundaries.

## API test coverage (21 suites, 127 tests)

auth, email-auth, candidate-domain, company-recruiter, job-lifecycle-search,
application-lifecycle, marketplace-flow, rbac-isolation, saved-admin,
security, reliability, worker, queue-observability, metrics, migrations,
concurrency (P8), search-p7, matching, env, storage-s3 (skipped w/o live
bucket), api-foundation. Web unit tests 23 (node env); jsdom shell suite
preserved `describe.skip` (blocked since P5).

## Carried limitations (from P5–P8 evidence, re-classified in P9)

- Resend live delivery: BLOCKED (no API key / verified domain).
- AWS S3 live: BLOCKED (no credentials/bucket); MinIO/S3-compat verified.
- GitHub Actions execution of current workflows: BLOCKED (no push auth).
- jsdom DOM suite: BLOCKED (duplicate-React under Vitest).
- Container image ~945MB; single-instance rate limiting; FTS match-set sort
  at very large corpora — PARTIAL (measured headroom at 20k rows).

## Staging baseline

Project `inthub-staging`, image `p6.2-b55a12c-202612110722`, migration ledger
`0009_dedupe_partial.sql`, readiness ok, jobs=627 (scheduled legitimate
ingestion increments count). Pipeline smoke 19/19 at deploy.

## P9 acceptance approach

1. Fresh full regression (typecheck/lint/tests/audit/build) on local PG.
2. Staging smoke script (unique accounts per run) + focused P9 E2E with
   clearly-identified test resources (candidate → apply → full lifecycle to
   HIRED → notifications), job closed afterwards; no unrelated data touched.
3. Security/privacy regression via existing suites + targeted probes.
4. Frontend: route/contract inspection + web unit tests; jsdom gap classified,
   not hidden. No redesign without demonstrated defect.
