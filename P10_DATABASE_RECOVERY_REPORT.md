# P10 — Database & Disaster Recovery Report

## Actual isolated restoration test executed in P10

1. `pg_dump -Fc` of the live staging database (722KB dump).
2. Restored into a **separate disposable database** (`inthub_restore_p10`)
   using the PG16 container's `pg_restore` (dump-version correct; the local
   PG15 client honestly cannot read PG16 archives — noted, not worked around
   silently).
3. Verified: jobs=635, users=29, applications=11, companies=11,
   latest migration `0009_dedupe_partial.sql`; staging untouched throughout.
4. Restore wall time ≈ **1s** at this scale (722KB). Disposable DB dropped,
   dump file deleted afterwards.

## RPO / RTO (measured basis)

- **RTO**: ~1s restore for current staging volume; dominated by dump size —
  extrapolate linearly; re-measure at production volume before launch.
- **RPO**: last successful backup. Scripts exist (`scripts/backup.sh`,
  `verify-backup.sh`, retention via `RETENTION_DAYS` in env template) —
  backups are **on-demand/manual in this environment**; automating a schedule
  (cron/systemd timer on the production host) is part of deployment prep.
- **Resume storage recovery**: MinIO/S3 objects are versioned by key; DB
  restore alone does not restore objects — backup must pair pg_dump with the
  storage volume/bucket snapshot (documented in deployment guide).

## Migration safety

Forward-only SQL migrations with a ledger table (`schema_migrations`),
applied idempotently at API entrypoint; failure aborts startup (proven P6.1).
Rollback = previous image tag + ledger-compatible schema (additive migrations
0007–0009 are backward-compatible; destructive changes would need a down
migration — none exist by design).

## Rollback strategy

Tagged images per release; `deploy/staging-release.json` tracks
`previousTag`; `scripts/rollback.sh` repoints compose to the previous tag
(P6.2 A↔B drill passed with data intact). Production rollback = same
procedure with `docker-compose.prod.yml`.

No production data was overwritten at any point; the only writes were to a
disposable database created and dropped for this test.
