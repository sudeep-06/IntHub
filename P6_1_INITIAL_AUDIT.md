# P6.1 Initial Audit (verified against source, 2026-12-11)

## Inspected

P5 reports (all nine), `DEPLOYMENT_ARCHITECTURE.md`, `docs/SECURITY.md`,
`docs/API_CONTRACTS.md`, `.env.example`, `Dockerfile`, `docker-compose.yml`
+ `docker-compose.prod.yml`, `scripts/{backup,verify-backup,restore,validate-env,rollback}.sh`,
`docker/entrypoint.sh`, `apps/api/src/config/env.ts`,
`infra/{queue,storage,email,worker}.ts`, auth module, admin observability
endpoints, CI workflows. Docker (Colima) is running; the preserved local
PostgreSQL cluster (P1–P5 dev/test data) is intact and stopped.

## Completed work that must not be duplicated

Container stack (health-gated postgres/api/worker, entrypoint migrations,
named volumes), backup/verify/restore scripts proven in P3, email adapter +
delivery ledger + templates (P4), S3 storage implementation (P4, verified vs
S3Mock), queue hardening incl. stale reclaim (P4), integrations-health admin
endpoint (P4), CI with PostgreSQL test service + docker job (P5), manual
deploy workflow + prod override + rollback (P5).

## Gaps found (P6.1 scope)

| # | Gap | Evidence |
| --- | --- | --- |
| G1 | **No `staging` environment semantics.** `isProduction` is only `NODE_ENV=production`; staging would silently get dev `AUTH_SECRET` fallback, non-Secure cookies, and mock email. `validate-env.sh` rejects `staging` outright. | `config/env.ts:52`, `validate-env.sh` case list |
| G2 | **No staging compose/stack definition** — no MinIO service, no reverse proxy service, no localhost-bound ports, no env-separated examples (single `.env.example` only). | repo has only base+prod overrides |
| G3 | **No live storage reachability probe** — integrations health reports storage `kind` only; a down S3 endpoint is invisible until an upload fails. | `AdminService.integrationsHealth` |
| G4 | **No migration-failure rollback test** — migrator transactionality is code-rich but unproven against a failing migration file. | tests/migrations only covers happy path |
| G5 | **Email invalid-credential handling untested end-to-end** — Resend 401 path unit-tested at provider level only; delivery-level behavior (never `sent`) not asserted. | P4 tests |
| G6 | **No HTTPS/reverse-proxy validation** — proxy samples exist (P5) but were never executed; forwarded headers/CORS through a real proxy unverified. | deploy/*.example untouched by tests |
| G7 | Port validation absent in app env loader (`Number('abc')` → NaN port surfaces late). | `config/env.ts` rawPort |

## P6.1 implementation plan (no architecture change)

1. `staging` as production-like env in app + validator (secure cookies,
   secret requirements, https APP_BASE_URL/WEB_ORIGIN, S3_BUCKET required,
   mock email forbidden in production, warned in staging); port validation in `loadEnv`.
2. `ObjectStorage.ping()` (S3 HeadBucket / local dir check) surfaced in
   integrations health as `storage.reachable`.
3. `docker-compose.staging.yml`: MinIO (S3-compatible) + Caddy HTTPS proxy
   (`tls internal`, localhost), api bound to 127.0.0.1, env-driven secrets.
4. `deploy/staging.env.example`, `deploy/production.env.example`, Caddyfile staging.
5. Tests: staging env semantics, migration-failure rollback, storage ping
   (fake S3), invalid-credential email delivery honesty.
6. Live staging verification (`inthubp61` isolated project): startup,
   S3 upload/presign via MinIO, storage-down honesty, DB-down/recovery,
   worker restart processing, backup→isolated restore, HTTPS proxy checks.
7. Regression + deliverables.
