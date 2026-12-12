# P6.1 — Staging Deployment Guide

## Prerequisites

Docker Engine + Compose v2 (or Colima locally), git. No other tooling —
the stack is self-contained (Postgres, API, worker, MinIO, Caddy).

## 1. Configure staging env

```bash
cp deploy/staging.env.example .env.staging
# Fill: POSTGRES_PASSWORD (URL-safe), AUTH_SECRET (openssl rand -hex 32),
# MINIO_ROOT_USER / MINIO_ROOT_PASSWORD, ADMIN_EMAILS (optional)
sh scripts/validate-env.sh --host-ports   # with .env.staging sourced/exported
```

## 2. Start

```bash
docker compose -p inthub-staging --env-file .env.staging \
  -f docker-compose.yml -f docker-compose.staging.yml up -d --build
docker compose -p inthub-staging ps        # all healthy
```

Entrypoint (api) validates env and runs migrations automatically; worker
validates and starts processing; MinIO + Postgres gate startup via
healthchecks; Caddy serves HTTPS (internal CA for localhost).

## 3. Create the storage bucket (MinIO)

```bash
# From a host with the repo deps installed (or any S3 client):
S3_ENDPOINT=http://127.0.0.1:${MINIO_PORT:-59000} \
S3_TEST_ACCESS_KEY_ID=$MINIO_ROOT_USER \
S3_TEST_SECRET_ACCESS_KEY=$MINIO_ROOT_PASSWORD \
S3_TEST_BUCKET=$S3_BUCKET pnpm --filter @inthub/api test storage-s3  # gated live suite creates it
# …or any S3 CLI: aws --endpoint-url http://127.0.0.1:59000 s3 mb s3://$S3_BUCKET
```

## 4. Smoke checks

```bash
curl http://127.0.0.1:4000/api/v1/health/ready                 # direct (localhost-bound)
curl -k https://localhost:8443/api/v1/health/ready             # via Caddy HTTPS
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' http://127.0.0.1:8080/  # → https redirect
# Register a user, upload a resume (web UI at https://localhost:8443),
# confirm integrations health (admin): storage.kind=s3 reachable=true.
```

## 5. Backup / restore drill

```bash
docker compose -p inthub-staging exec api sh /app/scripts/backup.sh
docker compose -p inthub-staging exec api sh /app/scripts/restore.sh \
  /backups/<dump> --target inthub_staging_restored   # isolated first, always
```

## 6. Stop / cleanup

```bash
docker compose -p inthub-staging ... down        # SAFE: volumes preserved
# Full teardown of THIS staging project only (never production):
docker volume rm inthub-staging_pgdata inthub-staging_uploads \
                  inthub-staging_minio_data inthub-staging_caddy_data inthub-staging_caddy_config
```

## 7. Promoting to production

Use `.github/workflows/deploy.yml` (manual, environment-gated) with
`docker-compose.prod.yml` + real domain Caddyfile (`deploy/Caddyfile.example`
with public CA) — see `DEPLOYMENT_ARCHITECTURE.md` and P5 deployment report.
Localhost/internal-CA settings in this guide are staging-only by design.
