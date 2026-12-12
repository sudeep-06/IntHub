# P5 — Deployment Report

## Pipeline (GitHub Actions)

Existing CI jobs (typecheck, lint+banned-phrases+audit, test, build+size)
plus P5 additions:

- **Test job now provisions PostgreSQL 16** (`services.postgres` +
  `DATABASE_URL`) — previously integration suites silently skipped in CI.
  *(YAML validated locally; first GitHub run still pending — no runner here.)*
- **New `docker` job**: shell-syntax checks for all infra scripts, image
  build (`docker build`), `docker compose config` validation for base +
  production override, `validate-env.sh` production smoke.
- **`deploy.yml` (manual `workflow_dispatch` only)**: operator picks
  staging/production + optional tag → builds & pushes
  `ghcr.io/sudeep-06/inthub-api:<tag>` → SSH to VM → pull → up →
  health-gated curl loop → automatic rollback to previous tag on failure
  (previous tag persisted on host). GitHub Environment protection can
  require approval per environment. Runs **only** on manual dispatch;
  defaults never trigger on push.

## Environments

- **Staging vs production**: same compose stack/override, distinguished by
  GitHub Environment + per-env `.env` on the VM (ports, WEB_ORIGIN,
  secrets, BACKUP_HOST_DIR). `docker-compose.prod.yml` swaps builds for
  registry images (`IMAGE_TAG` required) and adds log rotation.
- Builds verified locally in P5: fresh `docker compose build` + up +
  health + register + email delivery (mock) on the isolated stack.

## Configuration & validation

- `scripts/validate-env.sh` in CI and in the container entrypoint (fail-fast):
  DATABASE_URL shape, port ranges, prod AUTH_SECRET ≥32, credential pairing;
  `--host-ports` connect-probe catches host port conflicts pre-deploy.
- Required secrets have no defaults in compose (`${VAR:?}`); `.env.example`
  is the contract (no committed secrets; scan clean).

## HTTPS / reverse proxy

App itself is HTTP behind a proxy (`trust proxy` set). Two drop-in,
syntax-reviewed samples provided: `deploy/Caddyfile.example` (automatic
TLS) and `deploy/nginx.conf.example` (TLS termination + HSTS + body-size
limits). TLS termination is operator-managed; cookies get `Secure` in
production mode. *Not executed against a real domain (no credentials).*

## Rollback

`scripts/rollback.sh` (IMAGE_TAG required): pull previous tag → up api/worker
→ health loop → exit codes; Postgres and volumes untouched. Deploy workflow
auto-invokes it on health failure using the on-host `.previous-image-tag`.
Database rollback = restore procedure (P3), never `down -v`.

## Migration validation in pipeline

Entrypoint runs transactional migrations on api start (idempotent ledger);
CI test job exercises full migration chain from empty DB on every run
(`migrations.test.ts` drops schema → applies 0001–0005).
