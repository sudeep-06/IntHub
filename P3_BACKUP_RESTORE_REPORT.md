# P3 — Backup & Restore Report

## Backup implementation (`scripts/backup.sh`, POSIX sh)

- `pg_dump --format=custom --no-owner --no-privileges` → temp file → publish.
- Timestamped names `inthub-<UTC YYYYMMDDTHHMMSSZ>-<db>.dump` in `BACKUP_DIR`
  (default `./backups`; container: `/backups` bind mount).
- SHA-256 sidecar (`<file>.sha256`, filename-only format).
- Post-dump verification: non-empty + `pg_restore --list` entry count > 0.
- Retention: files older than `RETENTION_DAYS` (default 30) pruned after a
  verified backup (sidecars removed too).
- Structured logs (`event=backup_started|backup_complete|backup_pruned|backup_failed`),
  **non-zero exit on every failure path**, no credentials in script or logs
  (connection only via `DATABASE_URL` env).

## Restore implementation (`scripts/restore.sh`)

Safety-first workflow:
1. Argument/target validation (target required; refuses invalid names).
2. **Production-restore refusal**: target == source DB requires
   `CONFIRM_PROD_RESTORE=RESTORE` (documented authorization step).
3. Integrity verification of the backup before touching anything
   (`verify-backup.sh`: checksum + `pg_restore --list`).
4. Existing target refused unless `--drop-existing-target`.
5. Create target → `pg_restore --exit-on-error` → on failure, drop the
   failed isolated target (never the source).
6. Post-restore verification: critical counts (users/jobs/applications),
   latest migration vs. repo expectation, JSON report in
   `<BACKUP_DIR>/restore-reports/` (secret-free).

Run modes: in-container (`docker compose exec api sh /app/scripts/restore.sh …`,
PG16 tools) and host-native (needs `pg_restore` ≥ server major on PATH).

## Verified results (executed, not simulated)

| Scenario | Result |
| --- | --- |
| Container backup (isolated stack `inthubp3`) | ✅ `inthub-20261210T192214Z-inthub.dump`, 60,722 bytes, sha256 `930ef6e6…`, 153 archive entries, exit 0 |
| Integrity verify (in-container, PG16) | ✅ checksum_ok + verify_ok, exit 0 |
| Integrity verify (host PG15 client on PG16 dump) | ✅ correctly **fails** (`empty_archive`) — documented client-major requirement; checksum still verified OK |
| Corrupted backup (appended garbage) | ✅ rejected: `checksum_mismatch`, exit 1 |
| Isolated restore → `inthub_p3_restored` | ✅ exit 0; users=2, jobs=1, companies=1, latest migration `0002_marketplace.sql`; JSON report written |
| Production-target restore without authorization | ✅ refused (`production_target_requires_authorization`), exit 1, source untouched |
| Retention pruning | ✅ synthetic 2020-dated dump pruned on next backup (`backup_pruned` logged) |
| Native host backup (dev cluster, PG15) | ✅ 675,594 bytes, verify exit 0 |
| Native host restore → `inthub_p3_native` | ✅ users=4, jobs=577, applications=3, migration 0002; report written; test DB dropped afterwards (only the P3-created DB) |

## Defects found & fixed during verification

1. **PG client/server major mismatch**: Alpine's `postgresql17-client`
   produced dumps unreadable by PG15/16 `pg_restore`. Fixed by copying
   PG16 client binaries from the `postgres:16-alpine` image into the runtime
   image (+ shared libs `libzstd/lz4/krb5/ldap/libedit`).
2. **`createdb <uri>` mis-parsing**: switched create/drop to `psql`
   `CREATE/DROP DATABASE … WITH (FORCE)` via the admin connection.
3. **Bind-mount permissions**: non-root container user needs a writable
   `BACKUP_HOST_DIR` (documented; Colima `/tmp` virtiofs quirk noted).

## Scheduling

Cron example in `DEPLOYMENT_ARCHITECTURE.md` (nightly `docker compose exec`
backup). Retention is declarative (`RETENTION_DAYS`); failure exit codes make
cron/alerting integration trivial. No backup was fabricated — every artifact
above was produced by executing the scripts against real databases.
