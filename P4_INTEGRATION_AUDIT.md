# P4 Integration Audit (verified 2026-12-11)

Method: read P1–P3 reports, inspected current code (auth, notifications,
worker/queue, storage, resumes/companies/jobs enqueue sites, env), confirmed
container runtime availability (Colima running, Docker 29.5.2) and the
preserved local PostgreSQL cluster (stopped, data intact).

## Existing (verified — do not duplicate)

| Area | Current state |
| --- | --- |
| Auth/sessions | Session-cookie (hashed at rest, revocable), scrypt passwords, RBAC candidate/recruiter/admin, soft-delete/disable lifecycle. **No email verification, no password reset, no auth-token table.** |
| Email | Stub only: `email.send` queue handler throws `email_provider_not_configured` (or logs skip). Enqueue sites exist (application submitted/status-changed, job published) creating raw `email.send` jobs with **no delivery record, no provider, no templates**. `SMTP_URL` env flag exists but is unused beyond a boolean. |
| Notifications | In-app only (`notifications` table + worker `application.notification` handler, dedupe keys). Types: application.submitted/status_changed, job.published/expiring_soon/expired. No withdraw/shortlist-specific types, no email channel. |
| Queue | PostgreSQL `background_jobs`: `FOR UPDATE SKIP LOCKED` claim, attempts, exponential backoff (1s·2^n capped 60s), idempotency keys, dead state. **Gaps**: no stale-`processing` reclaim (worker crash mid-job strands it), no failed-job admin visibility/retry, no correlation IDs, no queue metrics. |
| File storage | `ObjectStorage` abstraction + `LocalFsStorage` (env `STORAGE_DIR`). Resumes/photos/logos flow through it. **No S3 implementation, no presigned URLs** (downloads are API-mediated HMAC tokens — P2). |
| Worker | Separate process (`src/worker.ts`), SIGTERM handling, structured logs. Handlers: jobs.ingest/expire, resume.process, application.notification, email.send (stub). |
| Observability | Request IDs + pino JSON logs; `/health` + `/health/ready` (PG ping). Worker healthcheck = DB ping script (P3). **No integration/provider health, no delivery logs, no failed-job monitoring, no retry metrics.** |
| Env/config | Central `config/env.ts` fail-fast (DATABASE_URL, prod AUTH_SECRET); `.env.example` has SMTP_URL/REDIS_URL placeholders. No RESEND/S3/APP_BASE_URL vars. |
| Tests | API 67 (incl. worker retry/dead-letter + honest email failure), web 23 node-env, jsdom DOM suite still blocked (unchanged). No email-provider, S3, verify/reset, or delivery-tracking tests. |

## Gaps P4 must close (no duplication)

1. Email provider interface + Resend implementation + delivery tracking table; rewire `email.send` to real transactional flow with idempotent enqueue → delivery row → provider-confirmed status.
2. Email verification + password reset token lifecycle (hashed, expiring, single-use) on top of existing sessions/RBAC.
3. Notification event expansion (withdraw, shortlisted, interview scheduled, pipeline updates) across in-app + email.
4. Queue hardening: stale-processing reclaim, failed-job admin visibility + manual retry, correlation IDs, retry/queue metrics.
5. S3-compatible storage behind the existing abstraction (+ presigned downloads), MinIO-verifiable locally.
6. Observability endpoints: integration health, email deliveries, failed jobs.
7. Frontend: verify/reset flows, verification banner, admin integrations section.

## Constraints honored

No architecture change (modular monolith, PG source of truth, Dexie cache-only),
no secrets in repo (provider credentials env-only; none available in this
environment → Resend/S3-live labeled **unverified**, mocked/failed-path tests
required), no data destruction, no commits.
