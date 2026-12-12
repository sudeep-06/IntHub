# P4 Implementation Report — Production Integrations & External Service Reliability

Verdict: **READY WITH LIMITATIONS** — all integrations implemented and
tested against mocks/fakes plus a real S3-compatible endpoint; live Resend
and AWS S3 remain **unverified** (no credentials in this environment) and CI
has not yet run the new PostgreSQL test job. Nothing unverified is claimed ready.

## Implemented

- **Email infrastructure**: `EmailProvider` abstraction (Resend via fetch
  with header idempotency, in-memory Mock, honest Unconfigured), transactional
  delivery tracking (`email_deliveries`: status/provider/attempts/message-id,
  UNIQUE idempotency), 10 templates, provider-confirmed `sent` only.
- **Auth hardening**: email verification (24h hashed single-use tokens,
  resend rotation, optional `REQUIRE_EMAIL_VERIFICATION` login gate),
  password reset (1h tokens, anti-enumeration endpoint, session revocation,
  mailbox-ownership verification), frontend flows (forgot/reset/verify/invite
  pages, dashboard verification banner).
- **Notifications**: every application/job event fans out to in-app +
  email with dedupe keys (submitted, shortlisted, interview, rejected,
  status-changed, withdrawn, job published/expiring/expired).
- **Queue hardening**: stale-`processing` reclaim (worker-crash recovery),
  `request_id` correlation (migration 0003), structured per-job logs with
  duration/attempt, dead-letter visibility + admin retry, queue/email
  metrics. Pg-pool idle-error crash found & fixed (P3 follow-through).
- **Storage**: S3-compatible implementation behind the existing abstraction
  (private objects, 5-min presigned downloads for S3, unchanged API-mediated
  flow for local), factory selection by `S3_BUCKET`, MinIO/S3Mock-compatible.
- **Observability**: `GET /admin/integrations/health`, email-deliveries and
  background-jobs listings (payload-free), retry endpoint, admin UI section;
  correlation IDs end-to-end.

## Tested

API 81 passed / 2 skipped (live Resend + live S3 gated; S3 then run live
against S3Mock ✅), web 23/23, typecheck 6/6, lint ✅, build ✅, container
smoke with rebuilt P3 stack (verification + reset deliveries `sent`) ✅.
Details: `P4_TEST_REPORT.md`.

## Partially implemented

- Email: Resend code-complete + contract-tested with stubbed fetch;
  **live delivery unverified** (no credentials). Mock is the dev default and
  is labeled everywhere as not-real delivery.
- Storage: AWS S3 path identical to verified S3Mock path; **AWS itself
  unverified**. MinIO upstream images were unpullable here (registry access
  denied / bitnami backend failure) — S3Mock used instead, labeled.
- Invitation emails: token travels in email (worker-rendered) and is still
  returned to the inviter (transitional, documented).
- Rate limiting/cache remain in-memory (Redis seams from P1 unchanged).

## Not implemented

SMTP provider (Resend is the adapter; interface allows adding), email
webhooks/bounce handling, PITR (P3 limitation carried over), jsdom DOM
tests (blocked since P1, explicitly tracked).

## Blocked

Live Resend/AWS verification (credentials), GitHub CI first run with the
new PostgreSQL service (no runner here; YAML validated locally in P3).

## Files (principal)

Created: `infra/email.ts`, `infra/email-templates.ts`,
`modules/notifications/email-service.ts`, `modules/auth/tokens.ts`,
migration `0003_integrations.sql`, tests `email-auth`, `queue-observability`,
`storage-s3`; frontend `pages/auth/{VerifyEmail,ResetPassword,InviteAccept}Page.tsx`.
Modified: auth service/routes, applications/jobs/companies services (email
fan-out), queue (reclaim/correlation), worker handlers+logs, storage
(S3+presign), admin service/routes (observability), resumes (presign branch),
users (emailVerified), compose + `.env.example` (provider/S3 passthrough),
web api client/pages (auth flows, dashboard banner, admin integrations),
docs addenda. No architecture change; no commits; no data destroyed
(the one test DB dropped was created by the P3 native-restore test itself).
