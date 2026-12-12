# P6.1 — Backup & Restore Report (staging re-verification)

Scripts unchanged from P3 (`scripts/backup.sh`, `verify-backup.sh`,
`restore.sh`); P6.1 re-executed them against the staging stack.

## Executed on staging stack (`inthubp61`)

| Step | Result |
| --- | --- |
| Backup | `exec api backup.sh` → exit 0; `inthub-20261210T211116Z-inthub.dump` 68,685 B, sha256 sidecar, 170 entries |
| Integrity verify | checksum_ok + verify_ok (in-container PG16 tools) |
| Isolated restore | `--target inthub_staging_restored` → exit 0; report JSON written |
| Post-restore verification | users=3, resumes=1, latest migration `0005_tags_lower_idx.sql`, `migrationCompatible: true` |
| Production-target protection | retained from P3 (refusal without `CONFIRM_PROD_RESTORE=RESTORE`); staging restore never targeted the live DB |
| Retention | `RETENTION_DAYS` pruning verified in P3; staging env sets 30 |

## Compatibility notes

- Dumps must be verified/restored with `pg_restore` ≥ server major
  (PG16 in containers; documented since P3 — host PG15 correctly rejects
  PG16 archives at the `pg_restore --list` step while checksums still pass).
- Restore verifies migration compatibility against the newest migration in
  the codebase tree (container path `/app/apps/api/...` included).
- Backups from this staging run are retained on the host at
  `~/inthub-p3-backups/` (container) dumps; the isolated restored database
  was dropped with the staging project cleanup (only P6.1-created resources).
- Recovery procedure (production authorization step) steps 1–9 in
  `P3_DISASTER_RECOVERY_REPORT.md` remain authoritative; staging follows the
  same isolated-first flow demonstrated here.
