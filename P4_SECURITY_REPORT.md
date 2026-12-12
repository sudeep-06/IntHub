# P4 — Security Report

## Authentication hardening (new)

- **Email verification**: register → single-use hashed token (24h) emailed;
  `POST /auth/verify-email`; resend re-issues (invalidating prior tokens);
  `emailVerified` exposed in session payload; dashboard banner + resend.
  Optional strict mode `REQUIRE_EMAIL_VERIFICATION=true` blocks login (403)
  until verified — tested via dedicated context wiring available in harness.
- **Password reset**: `POST /auth/forgot-password` is **anti-enumeration**
  (identical generic 200 for unknown/inactive emails); 1h single-use hashed
  token; `POST /auth/reset-password` sets password, marks email verified
  (mailbox ownership proven), and **revokes all sessions**. Tokens are
  SHA-256-hashed at rest, single-use, purpose-bound, prior-token invalidation
  on re-issue. Both endpoints ride the existing auth rate limiter.
- **Sessions** (retained, re-verified): opaque tokens hashed at rest,
  HttpOnly/SameSite=Lax (+Secure in prod), 30-day expiry, server-side
  revocation on logout/password-change/reset/delete/suspend.
- Token material never appears in logs: email payloads carry links only to
  the provider call; delivery `metadata` excludes tokens/bodies; admin
  background-job listing excludes payloads entirely.

## Integration security

- **Email**: Resend key env-only (never source/logged); provider errors
  surface as exceptions → queue retry/dead-letter, never fake `sent`.
  Mock provider results are labeled `provider='mock'` in DB and logs.
- **Storage**: private S3 objects; presigned URLs (5 min) issued only after
  owner/admin/related-recruiter authorization (unchanged P2 checks);
  upload MIME/size validation retained; no public resume exposure.
- **Observability endpoints**: integrations health, deliveries, background
  jobs, retry — all `requireAdmin`; candidate/recruiter 403s tested.
  Job retry is audit-logged.
- **Correlation IDs** (`request_id`) propagate request → queue → delivery
  for incident tracing without logging secrets or private contents
  (resume bodies, notes, tokens are never logged — template rendering
  happens worker-side from typed data).

## Regression posture

P1/P2 security guarantees re-verified by the full suite (81 API tests incl.
RBAC isolation, internal-notes privacy, suspended-user rejection, signed
downloads). No authorization checks weakened; frontend role checks remain
UX-only. jsdom DOM-test blocker unchanged and still explicitly tracked
(not a security control, but test honesty is retained).
