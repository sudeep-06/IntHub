# Render Deployment — API Web Service + Background Worker

`render.yaml` (repo root) is the Blueprint: two Docker services from the
same `./Dockerfile` image/release. Nothing was deployed in this phase —
this is the exact apply procedure.

## Blueprint (dashboard steps)

1. Render → **New → Blueprint** → select this repo → Render reads
   `render.yaml` → **Apply**.
2. It creates `inthub-api` (Web Service) and `inthub-worker` (Background
   Worker). For every `sync: false` env var, Render prompts in the
   dashboard — paste values there (stored encrypted; never in Git).
3. Pick the region **closest to your Supabase project region** (latency +
   pooler behaviour). Plan: start with the smallest paid instance that fits
   the Docker image (it runs the full monorepo image, ~1.1GB unpacked);
   scale later from `$PORT`/metrics evidence.

## Web service (`inthub-api`)

- Runtime: Docker, `dockerfilePath: ./Dockerfile`, context `.`.
- Start: image `CMD` (`node --import tsx src/server.ts`) via the repo
  entrypoint: env validation → **migrations** (`ROLE=api` only) → server.
- **Port**: Render injects `PORT`. The Dockerfile no longer bakes
  `INTHUB_PORT` (removed in this phase), and `env.ts` falls back to `PORT`
  in production. Bind host `0.0.0.0` via `HOST` env (also image default).
- **Health check**: `/api/v1/health/ready` (real DB-backed readiness).
- Graceful shutdown: entrypoint `exec`s node (SIGTERM reaches the process);
  `server.ts` closes HTTP + pool on SIGTERM/SIGINT.

## Worker (`inthub-worker`)

- Same image; `startCommand: node --import tsx src/worker.ts`;
  `ROLE=worker` (entrypoint validates env, skips migrations).
- Restart behaviour: Render restarts crashed workers; the PG queue
  (SKIP LOCKED + stale reclaim + backoff + dead-letter) makes restarts
  lossless. No persistent disk needed — uploads live in Supabase Storage,
  queue state in Postgres.

## Migrations strategy

Single migrator = web service entrypoint on boot (idempotent, ledgered
0001–0009, transactional). Keep **1 web instance during the first deploy**
to avoid concurrent migration races; the scripts are nevertheless safe to
re-run (ledger skip). Worker never migrates.

## Custom domain

Settings → Custom Domains → add `api.<domain>` → copy the CNAME target
Render shows (points at your `*.onrender.com` service) into DNS.
TLS is automatic once DNS resolves. Then set frontend `VITE_API_URL` and
API `WEB_ORIGIN`/`APP_BASE_URL` to the real origins and redeploy both.

## Auto-deploy

Blueprint services auto-deploy on push to the connected branch by default.
For gated releases, disable auto-deploy in service settings and use
**Manual Deploy**, or keep main-branch-only deploys and rely on
`ci.yml` (typecheck/lint/PG tests/Docker build) as the required checks.
