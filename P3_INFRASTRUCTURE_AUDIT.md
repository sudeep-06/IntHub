# P3 Infrastructure Audit (pre-change state, 2026-12-11)

Read-only inspection before any modification. Docker daemon: Colima
(started for P3 tests; client 29.10.1 / server 29.5.2). A pre-existing,
unrelated Docker project (`agentic-restore-test16-*`, exited postgres:16
container + volumes/networks) exists on this host — **P3 must not touch it**;
all P3 testing uses the isolated Compose project `inthubp3`.

## Findings

| Area | Finding | Severity |
| --- | --- | --- |
| Dockerfile(s) | **None exist.** No container build for api/worker/web. Deployment paths today: Vercel (static web only, `vercel.json`) and bare-metal `tsx` (`pnpm start`). | 🔴 Critical |
| docker-compose.yml | **Absent.** No service orchestration, no named volumes, no startup ordering/health-gated depends_on. | 🔴 Critical |
| Persistent volumes | PostgreSQL data (local dev clusters), `apps/api/data/` (SQLite legacy + uploads under `STORAGE_DIR` default `apps/api/data/uploads`). No declared volume strategy; uploads would be lost on container recreation without a named volume. | 🔴 Critical |
| Backup/restore | **No scripts, no pg_dump usage, no retention, no integrity checks anywhere in the repo.** `scripts/` contains only migrate/seed TS scripts. | 🔴 Critical |
| Startup ordering | API does **not** run migrations on boot. Fresh DB → API fails at query time (tables missing) until an operator manually runs `db:migrate`. No `depends_on` equivalent. | 🔴 High |
| Health checks | App-level endpoints exist and are honest: `GET /health` (liveness), `GET /health/ready` (DB ping → 503 when down). Worker has **no health signal** (no HTTP, no DB ping). No container HEALTHCHECK anywhere. | 🟠 High |
| Env validation | `config/env.ts` fail-fast covers missing `DATABASE_URL` and production `AUTH_SECRET`, but ports are unvalidated (`Number('abc')` → NaN port), no DATABASE_URL shape check outside production, `.env.example` omits `AUTH_SECRET`, `SMTP_URL`, all infra/port/backup variables. | 🟠 High |
| Configurable ports | API port env-driven (`INTHUB_PORT`/`PORT`, default 4000) ✅; Postgres/web-dev ports only in Vite config (dev proxy hardcoded 4000/5173 for local dev — acceptable, but no infra-level port config). | 🟡 Medium |
| Worker config | `src/worker.ts` polls PG queue, SIGTERM/SIGINT handlers ✅; no container command/healthcheck; worker must be started separately (`pnpm worker`) — easy to forget in deployment (notifications/expiry silently stop). | 🟠 High |
| Graceful shutdown | API: SIGTERM → server.close + pool.end ✅. Worker: signal → stop flag + pool.end ✅. | ✅ OK |
| Migrations | Transactional SQL migrator with ledger, idempotent ✅ (`db:migrate`). Not wired into any startup path. | 🟠 High (wiring) |
| Secrets | No credentials in source ✅ (demo/admin via env). `.gitignore` covers `.env*` except `.env.example` ✅. No `.dockerignore` (build context would include `node_modules`, `.git`, local DBs). | 🟡 Medium |
| CI | `.github/workflows/ci.yml`: typecheck/lint/test/build jobs. Test job has **no PostgreSQL service** → API integration suites skip in CI (DATABASE_URL unset). | 🟠 High |
| Recovery | No documented or scripted restore procedure; no restore verification (schema/counts/report). A pg_dump file's existence would prove nothing about restorability. | 🔴 Critical |

## Existing assets to preserve (verified present)

- Pre-existing Docker project `agentic-restore-test16-*` (untouched by P3).
- Local PostgreSQL clusters (P1/P2 dev/test data in the opencode temp PGDATA).
- Legacy SQLite file `apps/api/data/inthub.db` (untouched since P1 migration).
- All P1/P2 application functionality, migrations 0001+0002, worker handlers.

## P3 implementation plan (sequential, isolated testing)

1. `Dockerfile` (multi-stage, non-root, HEALTHCHECK) + `docker/entrypoint.sh`
   (env validation → migrate for api role → exec) + `.dockerignore`.
2. `docker-compose.yml`: postgres (health-gated), api, worker; named volumes
   `pgdata`/`uploads`; bind-mounted backups; configurable ports
   (`API_PORT`, `POSTGRES_PORT`); `--no-dev` safe restart policies.
3. POSIX-sh `scripts/backup.sh`, `scripts/verify-backup.sh`,
   `scripts/restore.sh` (isolated-target-first, explicit production-restore
   authorization), `scripts/validate-env.sh` (+host port-conflict check).
   Structured logs, checksum + `pg_restore --list` verification, retention
   pruning, non-zero exits. No embedded credentials (env-only).
4. Worker/API healthcheck scripts; CI PostgreSQL service for the test job.
5. Real isolated tests (project `inthubp3`, alternate ports/volumes):
   fresh startup, backup, integrity (incl. corruption negative test),
   isolated restore + count/entity verification, restarts of api/worker/
   postgres, DB-down honesty (readiness 503 → recovery), volume persistence,
   port configurability + conflict, env-validation failures. Record commands
   and exit codes in `P3_TEST_REPORT.md`. Cleanup removes only `inthubp3_*`
   resources created by P3.
