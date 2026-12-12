# P10 Initial Audit (read-only, 2026-12-11)

Inspected: P1–P9 final reports, repo state (HEAD `b55a12c`, tree uncommitted),
staging stack + release record, Docker/compose config (`docker-compose.yml`,
`.staging`, `.prodlocal`, `.prod`), env templates, migrations 0001–0009,
backup/rollback scripts, GitHub workflows, Caddy configs, security headers
live on staging HTTPS, browser tooling availability.

## External credentials (presence checked, values never read/printed)

- `RESEND_API_KEY`: **absent** (shell env and `.env.staging`). ⇒ Resend live
  delivery BLOCKED (P6.3/P9 classification stands).
- AWS keys / `S3_BUCKET`: **absent**. ⇒ AWS S3 live BLOCKED; MinIO verified.
- Git remote `origin` exists (github.com/sudeep-06/IntHub) but **no push
  authorization** has ever been granted; workflows uncommitted. ⇒ GitHub
  Actions execution BLOCKED.

## Executable preparation found ready

- **Playwright already installed**: `@playwright/test@1.65.2` is an existing
  devDependency of `apps/web`; browser binaries cached
  (`chromium-1255`, firefox, webkit). No new dependency required for Phase 3.
- Vite dev/preview proxy `/api → 127.0.0.1:4000` (staging API) — browser E2E
  can run against the real staging backend with first-party cookies.
- Security headers live-verified on staging HTTPS: CSP, HSTS
  (31536000, includeSubDomains), COOP, Referrer-Policy no-referrer,
  rate-limit headers present.
- Images: `inthub-staging-api:*` = **1.06GB** (slimming is Phase 4 evaluation,
  non-blocking).
- Backup/restore scripts + isolated-restore procedure proven P6.2/P6.6;
  rollback via tagged images (`scripts/rollback.sh`, pipeline tracks
  previousTag).
- Production compose override (`docker-compose.prod.yml`) and
  `deploy/Caddyfile.example` exist; `.env.example` template present.

## Staging baseline

Healthy (api/worker/postgres/minio/proxy), migration `0009_dedupe_partial.sql`,
jobs≈629 via legitimate scheduled ingestion. P9 acceptance green
(125 API tests, smoke 19/19, lifecycle E2E 25/25).

## P10 plan

1. Phase 2: record BLOCKED with exact evidence (above); re-probe Resend
   adapter honesty only if credentials appear (they do not).
2. Phase 3: Playwright desktop+mobile acceptance vs built web → staging API.
3. Phase 4: image/health/pool/headers/worker/logging evaluation from live
   staging + metrics endpoint; no new infrastructure without measured need.
4. Phase 5: **actual isolated restore** of a fresh staging backup into a
   disposable local database; measure RTO; verify counts; drop it.
5. Phase 6: production env template + deployment/rollback/incident guides.
6. Phase 7: not executable without credentials/authorization — report blockers.
