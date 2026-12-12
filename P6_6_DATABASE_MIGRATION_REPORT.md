# P6.6 — Database Migration Report

## Fresh-database migration proof (prodlocal stack)

- Empty PostgreSQL 16 → entrypoint applied **0001_init, 0002_marketplace,
  0003_integrations, 0004_perf_indexes, 0005_tags_lower_idx** transactionally;
  ledger verified by SQL (`schema_migrations` max = 0005) and by the deploy
  pipeline's ledger-vs-tree check.
- Schema consistency is guarded by `migrations.test.ts` (clean-schema apply,
  idempotency, FK/CHECK enforcement) — green in final regression.

## Backup / restore drill (prodlocal, timed)

| Step | Evidence |
| --- | --- |
| Pre-drill backup (post-seed) | 373,109 B custom dump + SHA-256, 170 entries, exit 0 (<1s wall on this host) |
| Integrity verify | checksum_ok + verify_ok (PG16 tools) |
| Isolated restore | `--target inthub_prod_restored` → exit 0 in ~1s; users=3, jobs=315, mig=0005; JSON report persisted |
| Cleanup | Drill DB dropped (only the P6.6-created target); source/live DBs untouched |

RPO = last backup timestamp (none taken = fresh DB); RTO measured ~1s for the
373KB drill restore on this host (scales with DB size; production RTO must be
re-measured on the target host with production-volume data).

## Migration safety

Forward-only, additive migrations; migrator is transactional with a ledger
and proven rollback-on-failure (bad-migration test). No destructive migration
was applied anywhere in P6.6. Staging/prodlocal databases were only ever
migrated forward via the entrypoint; no existing database was reset,
recreated, or dropped at any point in P6.x.
