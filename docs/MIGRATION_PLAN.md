# IntHub — Migration Plan (P1)

## 1. SQLite (P0) → PostgreSQL (P1) — executed and verified

Tool: `apps/api/scripts/migrate-sqlite.ts`
(`pnpm --filter @inthub/api db:migrate:sqlite`).

| Aspect | Behavior |
| --- | --- |
| Source | Legacy `apps/api/data/inthub.db`, opened **read-only**; never modified or deleted |
| Target guard | Refuses non-empty target users unless `--force` |
| Atomicity | Single transaction; any error rolls back everything |
| Users | IDs, emails (lowercased), names, scrypt password hashes preserved; role `candidate`; profile fields → `candidate_profiles`; preferences → `user_settings` with validated JSON arrays |
| Demo user | `demo@inthub.app` migrated but `status=disabled` unless `ENABLE_DEMO_ACCOUNT=true` (old published password must stop working) |
| Skills | Taxonomy rows created by canonical (lowercased) name; `candidate_skills` incl. `verified` flags |
| Jobs | IDs preserved (`remotive:<id>` etc.); tags JSON → `text[]`; naive provider timestamps interpreted as UTC |
| Saved jobs / applications / resumes | Imported when user+job exist; others counted as skipped |
| Sessions | **Not migrated** — all users sign in again (deliberate) |

Verification (local, 2026-12-10, against the real P0 database):
`users=2, candidate_skills=7, jobs=313, saved_jobs=2, applications=2,
resumes=0, sessions=0, disabled_users=1` — exact match with source counts,
zero skipped rows. Re-running against a populated target without `--force`
fails fast by design.

Production cutover checklist:
1. Provision PostgreSQL; set `DATABASE_URL`.
2. `pnpm --filter @inthub/api db:migrate` (clean schema).
3. Stop P0 API; take a final SQLite backup copy.
4. `SQLITE_DB_PATH=<backup> pnpm --filter @inthub/api db:migrate:sqlite`.
5. Verify counts (target vs. source SELECTs), smoke login/health/jobs.
6. (Optional) `ENABLE_DEMO_ACCOUNT=true` + `db:seed-demo` with a fresh env password.
7. Keep the SQLite file archived until P1 is accepted; delete only by explicit operator decision.

## 2. Schema evolution (going forward)

- Forward-only SQL migrations in `apps/api/src/infra/db/migrations/NNNN_<name>.sql`,
  one transaction each, recorded in `schema_migrations` via
  `infra/db/migrate.ts`. Expand → migrate data → contract in separate files.
- Never edit an applied migration; never drop columns/tables with live data
  without an export + documented decision.
- Rollback strategy: point-in-time recovery / restore from backup (no down
  migrations). Test restores before production reliance.

## 3. Downgrade path (P1 → P0)

Not supported in-place. Recovery = restore pre-cutover SQLite + P0 build.
PostgreSQL remains the source of truth once P1 accepts writes.
