# P5 Production Audit (verified against source, 2026-12-11)

Method: read P1–P4 reports, inspected all modules/routes/schema/middleware/
frontend/docker/CI, re-ran baselines, and genuinely re-attempted the jsdom fix.
Claims below are code-verified; unverified items are marked as such.

## Verified architecture inventory

- **Backend**: Express modular monolith, 102 route handlers across
  auth/users/candidates/skills/companies/recruiters/jobs/applications/
  resumes/notifications/admin/health; Drizzle+PostgreSQL (migrations 0001–0003);
  session-cookie auth (hashed tokens, revocation), scrypt passwords, RBAC
  candidate/recruiter/admin with service-layer ownership checks.
- **Marketplace**: candidate profiles/education/experience/certifications/photo/
  privacy, skills, resumes (text + private files, signed downloads), companies
  (verification, invitations, logos), jobs (lifecycle draft→published→paused→
  closed/expired/archived, FTS search, server scoring), applications (lifecycle
  + history + withdraw + internal notes + idempotency), saved jobs, notifications.
- **Integrations**: email provider abstraction (Resend/mock/unconfigured),
  delivery ledger, templates; PG-backed queue with reclaim/retry/dead-letter;
  worker handlers (ingest/expire/resume/notifications/email); storage
  abstraction (local + S3-compatible, presigned URLs verified vs S3Mock in P4).
- **Infra**: Dockerfile + Compose (health-gated postgres/api/worker, named
  volumes, configurable ports), entrypoint migrations, backup/verify/restore
  scripts proven in P3, CI with typecheck/lint/test(+PG service)/build jobs.
- **Frontend**: React/Vite, public job/company pages, candidate + recruiter +
  admin surfaces, Dexie read-cache only, TanStack Query.

## Production blockers (actual)

| # | Blocker | Evidence | Severity |
| --- | --- | --- | --- |
| B1 | Live Resend delivery unverified (no credentials/domain) | P4 gated test skipped; provider contract-tested only | 🔴 Critical for email-dependent flows (verification/reset work via mock/unconfigured honesty, not real mail) |
| B2 | AWS S3 unverified (S3Mock/MinIO-path verified only) | P4 live test vs S3Mock ✅; no AWS account here | 🟠 High |
| B3 | jsdom DOM suite unrunnable | **P5 re-attempt**: jsdom 31 fixes collection (cssstyle lru-cache resolves), but rendering fails with duplicate-React “invalid hook call” under Vitest 2.1.9 AND 3.2.7 across dedupe/alias/inline/optimizer configs (single react@18.3.1 in store — instance split is Vite-ESM vs Node-CJS). jsdom 25/26 fail earlier at css-color load. Reverted to proven jsdom 25 + vitest 2.1.9 with suite skipped+excluded. Next step: happy-dom or Vitest browser mode. | 🟠 High (test coverage, not runtime) |
| B4 | GitHub CI never executed with new PG service job | YAML validated locally; no runner access here | 🟠 High (first-run risk) |
| B5 | Image size ~945MB | full workspace copy (P3 decision) | 🟡 Medium |
| B6 | In-memory rate limiting/cache | single-instance only (documented since P1) | 🟡 Medium |

## Risks / gaps found in audit (addressed in P5 where code-level)

- Password policy was length-only ≥8 (register/reset) → strengthened to ≥10
  with letter+digit (login left permissive for legacy accounts).
- Multer LIMIT errors fell through to 500 → mapped to 413/400.
- External `href`s (provider/employer URLs, company website) rendered without
  scheme validation → `safeExternalUrl` (http/https only) helper applied.
- No dedicated IDOR/CSRF/injection/upload-abuse regression suite → added in P5.
- No measured performance data existed → EXPLAIN + load measurements in P5;
  optimizations only where measurements justify (see P5_PERFORMANCE_REPORT).
- Health endpoints exist (liveness/readiness + worker DB ping + admin
  integrations health) ✅; deploy pipeline was CI-build only → P5 adds
  docker build job + manual deploy workflow + prod compose override + rollback script.

## Confirmed healthy (no action)

RBAC/ownership enforcement server-side everywhere (tested P2–P4), hashed
session/password/token storage, audit logging on sensitive ops, backup/restore
proven (P3), graceful shutdowns, structured logs with correlation IDs,
no secrets in source (re-scanned in P5), dependency audit run in P5.

## Baseline at P5 start

typecheck 6/6 ✅ · lint ✅ · API 81 pass / 2 live-gated skips · web 23/23
(node env; DOM suite skipped+excluded) · matching-engine 3/3 · build ✅.
