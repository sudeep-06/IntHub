# P6.1 — Security Validation

## Environment & secret handling (validated)

- No secrets in source/scripts/reports (grep scan clean in P5; P6.1 adds only
  placeholders in `deploy/*.env.example`). All credentials env-only:
  `POSTGRES_PASSWORD`, `AUTH_SECRET`, `MINIO_ROOT_*`, AWS chain, `RESEND_API_KEY`.
- Fail-fast: staging/production refuse to boot without ≥32-char AUTH_SECRET
  (app `loadEnv` throw + entrypoint validator + compose `${VAR:?}` guards);
  no silent development-credential fallback (a too-short override secret is
  also rejected — defect found & fixed during P6.1 testing).
- Staging/production require HTTPS `APP_BASE_URL`/`WEB_ORIGIN` (validator);
  production rejects mock email; staging warns on mock.
- Database/storage/email credentials are separated per environment
  (matrix in `P6_1_ENVIRONMENT_MATRIX.md`); staging uses its own volumes,
  bucket, and MinIO root credentials.

## Session/cookie/CSRF (re-validated)

- HttpOnly session cookies, `Secure` in staging+production (production-like
  flag), SameSite=Lax; hashed tokens at rest; revocation on logout/reset/
  suspend/delete (suites green).
- CSRF: SameSite + Origin guard on mutations (403 cross-origin tested P5,
  unchanged in P6.1).
- Admin endpoints (integrations health incl. storage probe, deliveries,
  failed jobs, retry) remain admin-only; health payloads contain no
  credentials, endpoints, or internal config beyond provider/storage kind.

## Storage security (validated live on MinIO staging)

- Private bucket: anonymous GET → 403 (verified by curl against MinIO).
- Downloads only via 5-min presigned URLs issued after owner/related-
  recruiter authorization (API still gates issuance; S3 path verified in
  staging smoke: presigned fetch inside container returned the object).
- Upload validation (MIME allowlist + size caps) unchanged; keys are
  server-generated; storage-down fails honestly (500 envelope, no DB row).

## Remaining risks

AWS/Resend live credentials absent (integrations unverified — see infra
report); in-memory rate limiting single-instance; presigned URLs are
bearer-style for 5 minutes by design; Caddy internal-CA TLS is for local
staging only (real staging needs a domain + public CA via the Caddyfile
site-address change documented in the staging guide).
