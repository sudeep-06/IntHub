# P12 Backup & Restore Report

## Fresh drill executed in P12 (actual, isolated)

1. `pg_dump -Fc` of live staging → catalog verified with `pg_restore -l`:
   **27 TABLE DATA entries**.
2. Restored into disposable database `inthub_restore_p12` (in the staging
   PG16 instance; separate DB, never the live `inthub` database):
   **restore ≈ 1s**.
3. Counts verified against live: jobs=754, users=41, applications=13 —
   identical to the source at drill time; migration ledger `0009`.
4. Disposable DB dropped; dump files deleted from host and container.

Note: the first attempt failed because the active Docker context had been
switched to an empty `colima-gha-docker` profile ("service postgres is not
running"); after `docker context use colima` the drill passed. Staging data
was never at risk — readiness stayed `{"db":"up","jobs":754}` throughout.

## Objectives (measured basis)

- **RTO**: ~1s at current volume (754 jobs); scales with dump size —
  re-measure at production volume during activation.
- **RPO**: last verified backup. Current cadence is on-demand
  (`scripts/backup.sh`); production must schedule it (cron/systemd) and pair
  the pg_dump with the uploads volume/bucket snapshot.
- **Rollback**: previous image tag retained (`...202612110722`);
  `scripts/rollback.sh` procedure proven P6.2; migrations 0007–0009 are
  additive/backward-compatible.

## Migration integrity

Ledger in restored DBs confirms `0009_dedupe_partial.sql` as head across
P10/P11/P12 drills. Forward-only idempotent apply at entrypoint; a failed
migration aborts startup (P6.1-proven). No destructive operations performed.
