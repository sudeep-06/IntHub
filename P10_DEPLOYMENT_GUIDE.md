# P10 — Deployment Guide (production preparation; NOT executed)

No production deployment was performed in P10 (no host, domain, or
credentials available; unauthorized deployment is prohibited). This guide
prepares the exact procedure using artifacts already in the repo.

## Artifacts

- Compose: `docker-compose.yml` (postgres/api/worker) + `docker-compose.prod.yml`.
- Proxy/TLS: `deploy/Caddyfile.example` (replace `localhost` with the real
  domain → automatic Let's Encrypt), `deploy/nginx.conf.example` alternative.
- Env template: `deploy/production.env.example` (placeholders only —
  `NODE_ENV=production`, ≥32-char `AUTH_SECRET`, `RESEND_API_KEY`,
  `EMAIL_FROM`, `S3_*`, `WEB_ORIGIN`/`APP_BASE_URL` = real domain,
  `REQUIRE_EMAIL_VERIFICATION=true`, `IMAGE_TAG`). Copy to `.env.production`
  **outside Git**; production validator rejects mock email, http origins and
  missing secrets (fail-fast, P6.1).
- Secrets: env-file or host secret manager only; never committed, never logged.
  Rotate `POSTGRES_PASSWORD`/`AUTH_SECRET` per-environment.

## Procedure (when credentials + authorization exist)

1. Provision host + DNS (A/AAAA → host) for the domain.
2. Provision PostgreSQL (managed or compose volume) and a **private** S3
   bucket with a least-privilege IAM user (object ops on one prefix).
3. Create verified Resend domain (SPF/DKIM/DMARC) on the app domain.
4. Fill `.env.production` from the template; run `scripts/validate-env.sh`.
5. `docker compose -f docker-compose.yml -f docker-compose.prod.yml pull|build`
   with the release `IMAGE_TAG`; `up -d` (migrations run at entrypoint;
   ledger verified afterwards).
6. Verify: `/api/v1/health/ready`, web shell at domain root, CSP header on
   `/` includes `connect-src 'self'` (P10 regression check).
7. Smoke: `SMOKE_BASE_URL=https://<domain> node scripts/staging-smoke.mjs`
   + `pnpm --filter @inthub/web e2e` with baseURL overridden to the domain.
8. Record release in `deploy/staging-release.json`-style record (prod twin):
   tag, previousTag, migration, timestamp.

## Backups on the host

Schedule `scripts/backup.sh` (cron/systemd): pairs pg_dump with the uploads
volume; verify with `scripts/verify-backup.sh`; retain per `RETENTION_DAYS`.

## Incident response (runbook summary)

- **Bad deploy**: execute `P10_ROLLBACK_GUIDE.md` (previous image tag).
- **DB failure**: readiness returns 503 honestly; restore per
  `P10_DATABASE_RECOVERY_REPORT.md` into an isolated DB first, verify counts,
  then swap.
- **Worker backlog**: check `/admin/metrics` queue depth; dead-lettered jobs
  are admin-retryable; no data loss path (idempotent handlers).
- **Credential compromise**: rotate secrets in env, restart services
  (sessions hashed at rest; `AUTH_SECRET` rotation invalidates signed tokens).
- **Email/S3 provider outage**: deliveries fail to ledger/dead-letter or
  storage returns honest 500s — never fake success (verified behavior).
