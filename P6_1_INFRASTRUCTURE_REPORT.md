# P6.1 — Infrastructure Report

## Implemented in P6.1 (on top of P1–P5, no architecture change)

1. **Environment separation** — `staging` is now a first-class, production-like
   environment in app code (`isProduction` includes staging: Secure cookies,
   mandatory AUTH_SECRET, unconfigured≠mock email) and in
   `scripts/validate-env.sh` (https URLs, S3_BUCKET required, prod mock-email
   rejection). `loadEnv` also validates NODE_ENV membership and port range.
   Per-environment templates: `deploy/staging.env.example`,
   `deploy/production.env.example` (+ updated root `.env.example`).
2. **Staging compose stack** (`docker-compose.staging.yml`): PostgreSQL,
   api (127.0.0.1-bound), worker, **MinIO** (S3-compatible storage with
   healthcheck + own volume), **Caddy HTTPS proxy** (`tls internal` for
   localhost, HSTS, gzip, JSON access log) — all ports/env configurable,
   secrets required via `${VAR:?}`.
3. **Storage health probe** — `ObjectStorage.ping()` (S3 HeadBucket / local
   dir write-check) surfaced as `storage.reachable` in admin integrations
   health. Verified live: true with MinIO up, false when MinIO stopped.
4. **Migration-failure honesty** — migrator rollback proven by test (broken
   migration file → reject, no partial table, no ledger row); entrypoint
   migrate failure exits non-zero (verified against unreachable DB).

## Verified live on the staging stack (project `inthubp61`, since cleaned up)

- Clean startup: all 5 services healthy; entrypoint applied migrations 0001–0005.
- HTTPS: `curl -k https://localhost:8443/api/v1/health/ready` → 200 with HSTS +
  nosniff; HTTP → 308 redirect to HTTPS (note: redirect drops custom port —
  correct for real 443 domains).
- S3/MinIO: bucket created, resume uploaded via API (stored in MinIO),
  presigned URL fetched successfully inside the container network,
  anonymous object GET → **403** (private bucket behavior).
- Storage-down: upload → honest 500 envelope; integrations health
  `storage.reachable:false`; recovery on MinIO restart → `true`.
- DB-down: readiness 503, liveness 200, same API process (restarts=0)
  recovers to 200 when Postgres returns.
- Worker restart: new registration processed (verification delivery `sent`).
- Backup on staging stack → isolated restore (`inthub_staging_restored`):
  users=3, resumes=1, migration 0005, JSON report.
- Cleanup: only `inthubp61_*` resources removed (exact names); pre-existing
  `agentic-*` project and local dev clusters verified untouched.

## External classifications

- MinIO (S3-compatible): **VERIFIED** (live this session).
- AWS S3: **UNVERIFIED** (no credentials/account; identical SDK path as MinIO).
- Resend: **UNVERIFIED live** (no credentials/domain); mock/unconfigured
  honesty verified in-container (`provider=mock`, labeled).
