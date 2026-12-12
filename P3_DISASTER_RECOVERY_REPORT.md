# P3 — Disaster Recovery Report

## Recovery scenarios executed (isolated stack `inthubp3`, ports 4410/55443)

### 1. Fresh isolated environment startup ✅
`docker compose -p inthubp3 up -d` → postgres healthy-gated api start →
entrypoint validated env, applied migrations `0001+0002`, API+worker healthy.
No manual steps. (Commands/output in `P3_TEST_REPORT.md`.)

### 2. Container restart (api + worker) ✅
`docker compose restart api worker` → both healthy; readiness 200; user count unchanged (2).

### 3. PostgreSQL outage honesty + recovery ✅ (defect found & fixed)
- With Postgres **stopped** and the API already running: `/health/ready` → **503 `{ok:false,db:"down"}`**, `/health` → 200. Worker logged loop errors and stayed alive.
- With Postgres **started**: readiness → 200 with **zero API restarts** (same container `StartedAt`, `RestartCount=0`).
- Defect found during first attempt: unhandled pg-pool idle-client error crashed the API process on DB drop. **Fixed** in `apps/api/src/infra/db/client.ts` (pool `error` listener, wired in app+worker) and entrypoint migration retry (12×5s). Re-verified after fix.

### 4. PostgreSQL container restart (data persistence) ✅
`docker compose restart postgres` → readiness 200; counts intact
(users=3 incl. post-restart applicant, jobs=1, applications=1). Named volume
`inthubp3_pgdata` is the persistence boundary; containers are disposable.

### 5. API container recreation (uploads volume) ✅
Uploaded a resume file via API → `--force-recreate api` → signed download
token still issued and file served from the `inthubp3_uploads` named volume.

### 6. Worker restart + job processing (no silent duplication) ✅
Worker restarted → new application submitted → worker delivered exactly one
`application.submitted` notification (dedupe keys + idempotent queue claims);
recruiter inbox showed the applicant once. Email jobs dead-lettered honestly
(`email_provider_not_configured`) with backoff — never claimed delivered.

### 7. Backup → isolated restore (full DR drill) ✅
Container backup → integrity verification → corruption rejection →
restore into isolated `inthub_p3_restored` with counts + migration checks
(users=2, jobs=1, companies=1, mig=0002) → JSON report. Source DB untouched.
Repeated natively against the preserved dev cluster (users=4, jobs=577).

## Production disaster recovery procedure (step by step)

1. **Declare & freeze**: announce maintenance; stop writes
   (`docker compose stop api worker` — postgres stays up if healthy).
2. **Assess**: `docker compose ps`; `curl /api/v1/health/ready` (503 = DB down,
   200 = app-layer issue only). Check logs for the failure window.
3. **Choose recovery tier**:
   - *App-only failure*: fix/recreate containers (`up -d`), volumes untouched.
   - *DB corruption/outage*: restore drill below.
4. **Verify backup**: `sh scripts/verify-backup.sh <file>` (in-container for
   PG16 dumps: `docker compose exec api sh /app/scripts/verify-backup.sh …`).
5. **Isolated restore rehearsal** (mandatory): restore to a scratch DB name,
   confirm counts + report JSON, **then** decide on production restore.
6. **Production restore authorization**: record approval (ticket/change #);
   set `CONFIRM_PROD_RESTORE=RESTORE` for the single restore command only.
7. **Execute**:
   ```bash
   docker compose stop api worker
   CONFIRM_PROD_RESTORE=RESTORE docker compose exec api \
     sh /app/scripts/restore.sh /backups/<file>.dump --target <live_db> --drop-existing-target
   ```
8. **Verify**: report JSON (`migrationCompatible: true`, sane counts),
   `docker compose up -d`, `/health/ready` 200, login + jobs smoke, worker logs clean.
9. **Unfreeze** and note the incident + backup used in the change record.

## What is NOT covered (honest)

- Host/VM loss: backups must live off-host (copy `BACKUP_HOST_DIR` contents
  to object storage/another machine on a schedule — procedure documented,
  automation is ops-side, not in this repo).
- Point-in-time recovery (WAL archiving) — not implemented; restore granularity = backup timestamp.
- Multi-node/PITR/failover — out of scope for the modular monolith.
- `pg_dump` consistency is transactional (single `--format=custom` snapshot);
  long restores block writes via maintenance window above.
