# P4 — Email Implementation Report

## Architecture

```
enqueue (domain service) ──► email_deliveries row (queued, idempotent)
        └─► background_jobs: email.send {deliveryId, templateData}
worker: EmailService.deliver()
        ├─ already sent/dead → skip (idempotent)
        ├─ provider.send() ──► success: status=sent + provider_message_id
        └─ failure ──► status=failed/dead (attempts tracked on the delivery),
                       job retries with queue backoff (max 3), then dead-letters
```

- **Provider interface** (`infra/email.ts`): `EmailProvider.send()` resolves
  only on provider acceptance (message id returned). Delivery is **never**
  reported without that confirmation.
- **Resend** (`ResendProvider`): `POST https://api.resend.com/emails`, Bearer
  auth from `RESEND_API_KEY` (env only), `Idempotency-Key` header per
  delivery, 15s timeout, non-2xx/missing-id → throw. No SDK dependency.
- **Mock** (`MockEmailProvider`): in-memory capture for dev/tests; deliveries
  are labeled `provider='mock'` and worker logs warn they were NOT really
  delivered.
- **Unconfigured**: in production without a key, provider always throws
  `email_provider_not_configured` → deliveries dead-letter honestly.
- **Selection** (`EMAIL_PROVIDER=auto|resend|mock`): auto = Resend when key
  present, mock in non-production, unconfigured in production.
- **Templates** (`infra/email-templates.ts`): verification, password reset,
  recruiter invitation, application submitted/shortlisted/interview/
  rejected/status-changed/withdrawn, job published. HTML-escaped, with
  plain-text fallbacks; links built from `APP_BASE_URL`.
- **Tracking** (`email_deliveries`, migration 0003): recipient, template,
  provider + message id, status (queued/sent/failed/dead), attempts,
  last_error, idempotency key) UNIQUE, `request_id` correlation, safe
  metadata only (never bodies/tokens). Visible via admin deliveries API.

## Wired flows

- Registration → `email_verification` (24h single-use token)
- Forgot password → `password_reset` (1h token; generic anti-enumeration response)
- Recruiter invitation → `recruiter_invitation` (token in worker-rendered link; token also returned to inviter as before)
- Application submitted → recruiter `application_submitted`
- Stage changes → candidate template by stage (shortlisted / interview_scheduled / rejected / status_changed)
- Candidate withdrawal → recruiters `application_withdrawn`
- Job published → company members `job_published`

## Verification status (honest)

- Mock-provider end-to-end: ✅ integration-tested (delivery rows, idempotent
  enqueue = exactly one provider send, failure→retry→dead-letter tested).
- Resend HTTP contract: ✅ unit-tested with stubbed fetch (headers, id,
  error propagation). **Live Resend delivery: UNVERIFIED** — no credentials
  in this environment; a gated live test exists
  (`RESEND_API_KEY`+`RESEND_TEST_TO` → `describe.skipIf`, clearly labeled).
- Container smoke (P3 stack rebuilt with P4 code, `EMAIL_PROVIDER=mock`):
  register → `email_verification sent (mock)`; forgot-password →
  `password_reset sent`. ✅
