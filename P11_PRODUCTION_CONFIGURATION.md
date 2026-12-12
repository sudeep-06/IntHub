# P11 — Production Configuration

Validated against the frozen P10 baseline. Secret **values** were never read
or printed; presence/absence and validator rule outcomes only.

## Environment validation (executed)

- `tests/env.test.ts`: **5/5 pass** — production/staging fail-fast rules:
  `NODE_ENV=production|staging` requires ≥32-char `AUTH_SECRET`, HTTPS
  `APP_BASE_URL`/`WEB_ORIGIN`, non-mock `EMAIL_PROVIDER`, `S3_BUCKET` set;
  mock email and http origins are rejected at boot.
- Template `deploy/production.env.example` contains placeholders only
  (NODE_ENV, POSTGRES_*, API_PORT, AUTH_SECRET, APP_BASE_URL, WEB_ORIGIN,
  EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM, REQUIRE_EMAIL_VERIFICATION,
  BACKUP_HOST_DIR, RETENTION_DAYS, IMAGE_TAG) — no real secrets.

## Secure session configuration

Session cookies: HttpOnly; `Secure` forced in staging/production modes
(verified P6.6); SameSite=Lax primary CSRF control + origin guard
defense-in-depth (P10 browser-proven); hashed session tokens at rest;
logout revokes server-side (smoke-verified).

## Connectivity / integrity (staging-proven, production-unverified)

- **Database**: staging Postgres 16 healthy; migration ledger at
  `0009_dedupe_partial.sql`; fresh pre-deployment dump taken and catalog-
  verified in P11 (722KB, 27 TABLE DATA entries) — production DB does not
  exist yet → **BLOCKED** on provisioning.
- **Migrations**: forward-only, idempotent ledger apply at entrypoint;
  restore-tested (P10) against real data.
- **Object storage**: MinIO live-verified; AWS **BLOCKED** (no account).
- **Email**: mock/stub verified with delivery ledger; Resend **BLOCKED**.
- **Worker**: PG-backed queue healthy on staging (auto-recovered after
  daemon restart in P11); production worker blocked on host provisioning.
- **Readiness**: `/api/v1/health/ready` → `{"ok":true,"db":"up","jobs":635}`;
  production endpoint cannot exist until deployment.

## Checksum of readiness

Configuration code + validators: PASS. Production configuration *values*:
absent by environment, not by defect. Every validator rule that production
boot depends on is test-proven; supplying real values is the only delta.
