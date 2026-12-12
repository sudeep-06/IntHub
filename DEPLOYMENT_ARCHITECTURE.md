# IntHub — Deployment Architecture (P3)

Production topology (unchanged modular monolith, now containerized):

```
                         host
  ┌──────────────────────────────────────────────────────────────┐
  │ docker compose (project: inthub)                             │
  │                                                              │
  │  api       built image, ROLE=api                             │
  │            entrypoint: validate-env → migrate → serve HTTP   │
  │            :${API_PORT:-4000} → container 4000 (API + SPA)   │
  │            volumes: uploads (named), backups (bind, rw)      │
  │                                                              │
  │  worker    same image, ROLE=worker, command=worker.ts        │
  │            volume: uploads (shared with api)                 │
  │                                                              │
  │  postgres  postgres:16-alpine, :${POSTGRES_PORT:-5432}→5432  │
  │            volume: pgdata (named) — NEVER `down -v`          │
  └──────────────────────────────────────────────────────────────┘
        backups/ (host dir) ◄── bind-mounted into api at /backups
```

## Configuration (all via env; see `.env.example`)

| Variable | Used by | Notes |
| --- | --- | --- |
| `POSTGRES_USER/PASSWORD/DB` | postgres, api/worker `DATABASE_URL` | Password **required**, URL-safe charset `[A-Za-z0-9._-]` |
| `POSTGRES_PORT` / `API_PORT` | host port bindings | Defaults 5432 / 4000; validated 1–65535 |
| `AUTH_SECRET` | api, worker | Required ≥32 chars in production |
| `BACKUP_HOST_DIR` | api bind mount `/backups` | Must be writable by container UID (see Permissions) |
| `RETENTION_DAYS` | backup pruning | Default 30 |
| `WEB_ORIGIN`, `LOG_LEVEL`, `NODE_ENV` | api/worker | Production = `production` |

Validate before deploy: `sh scripts/validate-env.sh --host-ports`
(refuses missing/invalid values and ports already in use on the host).

## Day-2 operations

```bash
cp .env.example .env        # fill POSTGRES_PASSWORD + AUTH_SECRET (openssl rand -hex 32)
sh scripts/validate-env.sh --host-ports
docker compose up -d --build
docker compose ps           # api/worker/postgres healthy
curl localhost:${API_PORT:-4000}/api/v1/health/ready
```

- **Stop (safe)**: `docker compose down` — containers/network removed, **volumes preserved**.
- **⛔ Never** `docker compose down -v` on a real environment: it deletes `pgdata`.
- **Restart**: `docker compose restart api worker postgres` (data persists in volumes).
- **Logs**: `docker compose logs -f api worker` (structured JSON from the app;
  shell scripts emit `ts level=… event=… key=value` lines — never secrets).

## Permissions note (bind-mounted backups)

The api container runs as non-root `inthub`. `BACKUP_HOST_DIR` must be
writable by that UID on the host (e.g. `chmod 777` a dedicated backups dir on
macOS/Colima, or `chown` to the container UID on Linux). Named volumes
(`pgdata`, `uploads`) need no host preparation. On Colima/macOS prefer a
$HOME-based path over `/tmp` (virtiofs permission quirks observed in P3 testing).

## Backups (manual + scheduled)

```bash
# Manual (in-container, PG16-native tools):
docker compose exec api sh /app/scripts/backup.sh
# Manual (host, needs pg_dump/pg_restore >= server major on PATH):
DATABASE_URL=postgres://… BACKUP_DIR=./backups sh scripts/backup.sh
sh scripts/verify-backup.sh backups/inthub-<ts>-<db>.dump
```

Scheduled (host cron example — nightly 02:15, retention via `RETENTION_DAYS`):
```
15 2 * * * cd /opt/inthub && docker compose exec -T api sh /app/scripts/backup.sh >> backups/backup.log 2>&1
```
Each run writes `inthub-<UTC ts>-<db>.dump` + `.sha256`, verifies with
`pg_restore --list`, logs structured events, prunes files older than
`RETENTION_DAYS`, and exits non-zero on any failure (cron/mail alerts hook here).

## Restore (isolated first — always)

```bash
docker compose exec api sh /app/scripts/restore.sh /backups/<file>.dump --target <isolated_db>
# verifes integrity -> creates target -> pg_restore --exit-on-error ->
# checks counts + latest migration -> writes restore-reports/*.json
```

### Production restore authorization (separate, explicit step)
Restoring **over** the live database (`--target` = the `DATABASE_URL`
database) is refused by default. It requires BOTH deliberate operator
authorization recorded out-of-band (ticket/change approval) AND
`CONFIRM_PROD_RESTORE=RESTORE` in the environment of the restore command,
plus `--drop-existing-target` if replacement is intended. Steps: announce
maintenance window → stop api/worker → final backup of current state →
run restore with authorization env → verify report → start api/worker →
smoke `/health/ready` + login. See `P3_DISASTER_RECOVERY_REPORT.md`.

## Image notes

- Multi-stage `Dockerfile`: pnpm workspace build → runtime copies the built
  tree (incl. web `dist`) + PG16 client tools copied from `postgres:16-alpine`
  (dump format always matches server major; verified necessity in P3).
- Image is ~945MB (full workspace tree). Optimization path: `pnpm deploy`
  pruning for the api subset — deferred, documented in P3 reports.
- Entrypoint runs migrations only for `ROLE=api` (single migrator), with
  DB-availability retries; worker never migrates.

---

## P5 addendum

CI now builds the Docker image and validates compose/env on every run; deployment is a manual, environment-gated GitHub Actions workflow (`.github/workflows/deploy.yml`) pushing to GHCR with health-gated SSH deploys and automatic rollback to the previous tag. Production uses `docker-compose.prod.yml` (registry images, log rotation). Reverse-proxy samples: `deploy/Caddyfile.example`, `deploy/nginx.conf.example`. Rollback: `IMAGE_TAG=<previous> sh scripts/rollback.sh`.

---

## P6.1 addendum — staging stack

`docker-compose.staging.yml` adds MinIO (S3-compatible storage) and a Caddy
HTTPS proxy (`tls internal` for localhost; replace site address + public CA
for real staging domains) on top of the base stack. `NODE_ENV=staging` is
production-like (mandatory secrets, Secure cookies, HTTPS URLs, S3 required).
Environment templates: `deploy/staging.env.example`, `deploy/production.env.example`;
matrix in `P6_1_ENVIRONMENT_MATRIX.md`; step-by-step in `P6_1_STAGING_DEPLOYMENT_GUIDE.md`.
Live-verified in P6.1 against MinIO + Caddy on an isolated project (since cleaned up).

---

## P6.2 addendum — persistent staging

A persistent staging deployment (project `inthub-staging`) is established and left running: postgres + api + worker + MinIO + Caddy HTTPS proxy, deployed by the repeatable `scripts/deploy-staging.sh` pipeline (source → typecheck/lint/tests → build → docker build → config validation → migration → deploy → health → smoke → release record in `deploy/staging-release.json`). Releases are version-tagged images with previous-tag tracking; `scripts/rollback.sh` (staging-aware via `COMPOSE_FILES`/`PROJECT`/`ENV_FILE`) redeploys the previous tag after health verification — migrations are never auto-reversed. See `P6_2_STAGING_DEPLOYMENT_REPORT.md`, `P6_2_RELEASE_MANAGEMENT.md`, `P6_2_ROLLBACK_PROCEDURE.md`.

---

## P6.3 addendum — live integration verification

GitHub Actions are SHA-pinned with least-privilege permissions (CI: contents:read; deploy: manual + environment-gated). Live Resend/AWS verification remains blocked on credentials (connectivity + failure behavior verified instead: real Resend API 401 for invalid keys; MinIO-backed S3 failure modes). Staging continues on MinIO + mock email until credentials are provisioned — see `P6_3_*` reports.

---

## P6.4 addendum — activation status

Live external verification remains credential-blocked (Resend, AWS) and GitHub execution is push-blocked; everything executable was verified live against the persistent staging stack (E2E 29/29, MinIO S3 flows, security headers/cookies/CORS, rollback drill A↔B). Release checklist with PASS/BLOCKED classification: `P6_4_RELEASE_READINESS_REPORT.md`. Verdict: READY WITH LIMITATIONS.

---

## P6.5 addendum — observability & release engineering

In-process metrics (`/admin/metrics`, admin-only): request counts by status class, global + per-route p50/p95 latency, PG pool stats — no PII labels. Alert thresholds (from staging baselines) and incident playbooks: `P6_5_OBSERVABILITY_REPORT.md`, `P6_5_INCIDENT_RESPONSE_RUNBOOK.md`. Releases are version-tagged images recorded in `deploy/staging-release.json` with previous-tag tracking; `scripts/deploy-staging.sh` is the repeatable pipeline (14 stages) and `scripts/rollback.sh` the tested rollback (migrations never auto-reversed).

---

## P6.6 addendum — production activation status

No production deployment exists yet: no credentials (Resend/AWS), no domain/host, and no push authorization were available in P6.6. What was verified is the full production *configuration* (prodlocal stack: production-mode boot, verification-gated login, MinIO S3, Caddy HTTPS, backup/restore drill, A↔B rollback) — torn down after evidence capture. Persistent staging (P6.2) remains the running environment. Closing steps per integration: P6_4_RESEND_ACTIVATION_REPORT.md / P6_4_AWS_ACTIVATION_REPORT.md / P6_4_GITHUB_CI_REPORT.md checklists; verdict in P6_6_FINAL_PRODUCTION_READINESS.md (READY WITH LIMITATIONS).

---

## Hosting-topology adaptation (Vercel + Render + Supabase, 2026-12-11)

The compose/VPS topology above remains supported. Additionally prepared for
managed hosting — **configuration only; nothing deployed** (no accounts or
credentials exist yet, and no push was made):

- **Vercel** serves `apps/web` (existing root `vercel.json`: pnpm monorepo
  build, output `apps/web/dist`, SPA fallback). The client now reads
  `VITE_API_URL` (empty = same-origin local/Docker default) so the bundle can
  target the Render API. CSP allows the Render origin (tighten to the exact
  API custom domain after launch).
- **Render** via `render.yaml` Blueprint: Docker web service (`inthub-api`,
  health `/api/v1/health/ready`, migrations at boot via entrypoint) +
  background worker (`inthub-worker`, `ROLE=worker`, same image). Render's
  injected `PORT` now works because the Dockerfile no longer bakes
  `INTHUB_PORT` (local compose sets it explicitly, unchanged).
- **Supabase** Postgres (session-pooler `DATABASE_URL` with
  `?sslmode=require`; direct URI for migrations) and **Supabase Storage**
  through the existing S3 adapter (`S3_ENDPOINT=https://<ref>.supabase.co/storage/v1/s3`,
  path-style, private bucket) — no AWS account needed. Backend authorization
  still precedes every presigned download.
- **Auth/domain**: `WEB_ORIGIN` exact frontend origin; session cookie
  SameSite is now env-configurable (`SESSION_COOKIE_SAMESITE=lax|none`,
  default `lax` — correct for `app.`/`api.` subdomains; `none` only for
  cross-site provider domains); `trust proxy` was already set.

Operator docs: `HOSTING_ARCHITECTURE.md`, `VERCEL_DEPLOYMENT.md`,
`RENDER_DEPLOYMENT.md`, `SUPABASE_PRODUCTION_SETUP.md`,
`DOMAIN_AND_AUTH_CONFIGURATION.md`, `PRODUCTION_ENVIRONMENT_MATRIX.md`.
CI (`.github/workflows/ci.yml`) already covers typecheck/lint/PG tests/
Docker/build/migration-validation; pushes remain unauthorized, so no
provider integration is claimed as tested.
