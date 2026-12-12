# P3 — Test Report (executed scenarios, real outputs)

Isolated stack: compose project `inthubp3`, env `/tmp/inthub-p3.env`
(API_PORT=4410, POSTGRES_PORT=55443, own named volumes), plus native
dev-cluster tests on the preserved P1/P2 cluster (port 5433). Pre-existing
`agentic-*` Docker project was inventory-checked before/after and untouched.

## Infrastructure tests

| # | Scenario | Command (essence) | Result |
| --- | --- | --- | --- |
| 1 | Fresh isolated startup | `docker compose -p inthubp3 up -d` | ✅ postgres healthy → api migrations applied → all healthy |
| 2 | Backup creation | `exec api sh /app/scripts/backup.sh` | ✅ exit 0, 60,722 B dump + sha256 sidecar, 153 entries |
| 3 | Integrity verification | `verify-backup.sh` (in-container) | ✅ checksum_ok + verify_ok, exit 0 |
| 3b | Corruption negative test | appended garbage → verify | ✅ `checksum_mismatch`, exit 1 |
| 3c | Client-major mismatch | host PG15 `pg_restore` on PG16 dump | ✅ correctly fails `empty_archive` (documented; canonical verify = same-major tools) |
| 4 | Isolated restoration | `restore.sh … --target inthub_p3_restored` | ✅ exit 0, counts users=2/jobs=1/companies=1, mig=0002, JSON report |
| 4b | Production-restore refusal | `--target inthub` (source DB) | ✅ refused exit 1 (`production_target_requires_authorization`), source intact |
| 5 | Restored-DB integrity | psql counts on restored DB | ✅ matches source profile (see #4) |
| 6 | API restart | `compose restart api` | ✅ healthy, readiness 200, data intact |
| 7 | PostgreSQL restart | `compose restart postgres` | ✅ healthy, users=3/jobs=1/apps=1 preserved |
| 8 | Worker restart + processing | restart worker → apply → notification | ✅ exactly one `application.submitted`, no duplicates |
| 9 | DB-down honesty + recovery | stop postgres → curl ready/liveness → start | ✅ ready=503, liveness=200, same API process (restarts=0) recovers to 200 |
| 10 | Uploads persistence | upload resume → `--force-recreate api` → download token | ✅ file served from named volume post-recreate |
| 11 | Configurable ports | API_PORT=4410 / POSTGRES_PORT=55443 stack | ✅ served on alternate ports; images/volumes project-prefixed |
| 11b | Port conflict (docker) | second bind on 4410 | ✅ exit 125 `port is already allocated` |
| 11c | Port conflict (validate) | `validate-env.sh --host-ports` (4410 in use / 4499 free) | ✅ in-use exit 1 both ports; free exit 0 |
| 12 | Env validation | missing DATABASE_URL / API_PORT=abc / prod short AUTH_SECRET / valid | ✅ exits 1/1/1/0 with structured field errors |
| 13 | Retention pruning | backdated dump → backup run | ✅ pruned (`backup_pruned`), fresh dumps kept |
| 14 | Native host backup+restore | dev cluster PG15, backup → verify → restore `inthub_p3_native` | ✅ 675,594 B; users=4/jobs=577/apps=3 mig=0002 (test DB dropped after) |

## Defects found by testing (fixed & re-verified)

1. Alpine PG client major mismatch (17-client dump unreadable by 15) → PG16
   tools copied from `postgres:16-alpine` (+ `zstd/lz4/krb5/ldap/libedit` libs).
2. `createdb <uri>` mis-parse → create/drop via `psql` admin connection.
3. **pg-pool idle-client crash on DB outage** → pool `error` listener in
   `infra/db/client.ts` (+ entrypoint migrate retries). Post-fix: honest 503s,
   zero-restart recovery (verified in #9).
4. Host-port probe false-free behind Docker proxy → connect-probe semantics.
5. Colima `/tmp` bind-mount permission quirk → documented $HOME path guidance.

## Application regression (post-P3 changes)

- `pnpm -r typecheck` ✅ 6/6 · `pnpm -r lint` ✅ · API tests ✅ 67/67 ·
  web ✅ 23/23 · matching-engine ✅ 3/3 · production build ✅
- jsdom DOM suite remains **blocked** (unchanged from P1/P2, explicitly not passing).

## Cleanup & preservation

- `docker compose -p inthubp3 down` (no `-v`) → removed only
  `inthubp3_pgdata`, `inthubp3_uploads`, `inthubp3-api/worker` images
  (all created this session). Host backups retained at
  `~/inthub-p3-backups/` and `~/inthub-p3-native-backups/`.
- Verified after cleanup: pre-existing `agentic-*` containers/volumes/networks
  intact; local dev cluster data untouched (read-only backup + separate
  restore target, dropped afterwards); SQLite legacy file untouched.
