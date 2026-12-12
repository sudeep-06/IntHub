# P6.5 — Database Reliability Report

## Verified in P6.5 (staging stack, isolated targets only)

- **Backup**: `backup.sh` against staging PG → 482,306 B custom-format dump,
  SHA-256 sidecar, 170 archive entries, exit 0. Retention pruning verified
  in P3 (`RETENTION_DAYS`, default 30 in staging/production templates).
- **Integrity**: checksum + `pg_restore --list` verification in both backup
  and restore paths; corrupted archive rejected (P3).
- **Isolated restore drill**: restored to `inthub_staging_p65_restored` →
  users=15, jobs=398, latest migration `0005_tags_lower_idx.sql`,
  `migrationCompatible: true`, JSON report persisted; drill DB dropped
  afterwards (only the P6.5-created target). Live staging DB untouched.
- **Migration safety**: transactional migrator with ledger; broken-migration
  rollback now unit-proven (partial DDL rolled back, no ledger row);
  entrypoint retries then fails non-zero when DB unreachable.
- **Connection pooling**: pg Pool max=10/process; pool stats exposed via
  `/admin/metrics`; idle-client error handler prevents outage crashes
  (P3 fix re-verified: readiness 503 during DB stop, same-process recovery).
- **Query/index health**: 0004 salary-sort index (13.9ms→0.05ms @20k) and
  0005 tags_lower GIN (skills p50 128→81ms @20k) remain in effect; FTS path
  planner-optimal at measured selectivity.
- **Transaction integrity**: application creation (application+history),
  job upserts, and migrations are transactional; duplicate-application and
  idempotency constraints enforced by partial/unique indexes.

## Automation status

Scheduling is via host cron/systemd examples in `DEPLOYMENT_ARCHITECTURE.md`
(nightly `docker compose exec api backup.sh`); no in-cluster cron daemon is
run by the app itself (deliberate — host-level scheduling survives app
outages). Retention is declarative (`RETENTION_DAYS`); backup failure exits
non-zero for cron alerting. PITR/WAL archiving remains out of scope
(documented since P3).
