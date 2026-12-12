# P6.3 — Integration Security Report

## Credential exposure review

- No Resend/AWS/GitHub secrets exist in repo, env templates, compose files,
  logs, or reports (presence-checked only; values never printed). All secret
  material is env-injected at runtime; staging secrets live only in the
  gitignored `.env.staging` on this host.
- Frontend bundle contains no credentials (provider/S3 keys are server-side
  env only; presigned URLs are the sole client-visible storage artifact,
  5-min expiry, issued post-authorization).
- CI secrets are separated: CI uses no real secrets (throwaway PG password);
  deploy uses GHCR token + environment-scoped SSH secrets. Workflow actions
  now SHA-pinned; CI runs with `contents: read` only.

## IAM / bucket posture (target state, documented for provisioning)

Least-privilege AWS policy to provision (not yet applied — no account):
`arn:aws:s3:::inthub-staging` (ListBucket/HeadBucket) +
`arn:aws:s3:::inthub-staging/*` (Put/Get/DeleteObject) only; Block Public
Access ON; no `iam:*`, no `s3:*`, no cross-bucket access. MinIO local
equivalent verified: anonymous GET → 403, wrong credentials → 403.

## Signed URL security

Presigned GETs expire in 5 minutes; tampered/expired signatures → 403
(verified live vs MinIO: expired URL fetch = 403). Issuance requires the
same owner/admin/related-recruiter authorization as API-mediated downloads;
issuance is audit-logged; no permanent public resume URLs exist anywhere.

## Enumeration & privacy

- Forgot-password remains anti-enumeration (generic 200); login failures
  generic; register duplicate-email message is the only existence signal
  (pre-existing, documented tradeoff for usability).
- Delivery logs/admin views exclude bodies and tokens; background-job
  admin listing excludes payloads; integration health exposes only
  provider kind + counts (no endpoints/keys).
- No candidate PII in logs: email payloads carry names/IDs only in transit
  to the provider; DB-stored metadata excludes tokens (invitation token
  exists only in the queued job payload + emailed link — flagged in P4).

## Residual risks

GitHub token scopes on this host include `repo`+`workflow` (operator
credential, outside repo control); presigned URLs are bearer artifacts for
5 minutes (by design); Resend account compromise would enable mail spoofing
within domain limits (mitigated by domain-aligned EMAIL_FROM + DKIM once
provisioned — currently BLOCKED on credentials).
