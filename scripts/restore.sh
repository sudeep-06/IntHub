#!/bin/sh
# Restore a verified backup into an ISOLATED target database.
#
# Safety model:
#   * --target <dbname> is required; there is no default.
#   * Restoring over the DATABASE_URL database (production restore) is
#     refused unless CONFIRM_PROD_RESTORE=RESTORE is set in the environment
#     (the separately documented authorization step — see
#     DEPLOYMENT_ARCHITECTURE.md "Production restore authorization").
#   * An existing target database is refused unless --drop-existing-target
#     is passed explicitly.
#   * The backup is integrity-verified before anything is created.
#   * After restore, schema/migration state and critical table counts are
#     verified and a JSON report is written (no credentials).
#
# Usage:
#   scripts/restore.sh <backup-file> --target <dbname> [--drop-existing-target]
# Env: DATABASE_URL (required, source/admin connection), BACKUP_DIR (report dir)
# Exit: 0 success; 1 failure/refusal; 2 usage error.
set -eu

log() {
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}
fail() { log error "$1" "${2:-}"; exit 1; }

FILE=""
TARGET=""
DROP_EXISTING=0
while [ $# -gt 0 ]; do
  case "$1" in
    --target) TARGET="${2:-}"; shift 2 ;;
    --drop-existing-target) DROP_EXISTING=1; shift ;;
    --*) log error "restore_usage" "unknown_flag=$1"; exit 2 ;;
    *) [ -z "$FILE" ] && FILE="$1" || { log error "restore_usage" "unexpected_arg=$1"; exit 2; }; shift ;;
  esac
done
[ -n "$FILE" ] && [ -n "$TARGET" ] || { log error "restore_usage" "usage=restore.sh-<backup>-–target-<dbname>"; exit 2; }
case "$TARGET" in
  *[!A-Za-z0-9_]*) fail "restore_refused" "reason=target_name_invalid target=$TARGET" ;;
esac
[ -n "${DATABASE_URL:-}" ] || fail "restore_failed" "reason=DATABASE_URL_missing"
for tool in pg_restore psql; do command -v "$tool" >/dev/null 2>&1 || fail "restore_failed" "reason=${tool}_not_found"; done

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
sh "$SCRIPT_DIR/verify-backup.sh" "$FILE" || fail "restore_refused" "reason=backup_integrity_failed file=$FILE"

SOURCE_DB=$(printf '%s' "$DATABASE_URL" | sed -E 's|\?.*||; s|.*/||')
# Build target connection URL by replacing the db path segment.
BASE_URL=$(printf '%s' "$DATABASE_URL" | sed -E 's|\?.*||')
QUERY=$(printf '%s' "$DATABASE_URL" | sed -nE 's|^[^\?]*\?||p')
TARGET_URL=$(printf '%s' "$BASE_URL" | sed -E "s|/[^/]+$|/$TARGET|")
if [ -n "$QUERY" ]; then TARGET_URL="$TARGET_URL?$QUERY"; fi

if [ "$TARGET" = "$SOURCE_DB" ]; then
  if [ "${CONFIRM_PROD_RESTORE:-}" != "RESTORE" ]; then
    fail "restore_refused" "reason=production_target_requires_authorization target=$TARGET hint=set_CONFIRM_PROD_RESTORE=RESTORE_only_with_documented_approval"
  fi
  log warn "production_restore_authorized" "target=$TARGET"
fi

EXISTS=$(psql "$DATABASE_URL" -tAc "SELECT 1 FROM pg_database WHERE datname = '$TARGET'" 2>/dev/null || printf '')
if [ "$EXISTS" = "1" ]; then
  if [ "$DROP_EXISTING" != "1" ]; then
    fail "restore_refused" "reason=target_database_exists target=$TARGET hint=pass_--drop-existing-target_to_replace_it_deliberately"
  fi
  log warn "target_will_be_dropped" "target=$TARGET"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$TARGET\" WITH (FORCE)" >/dev/null \
    || fail "restore_failed" "reason=drop_target_failed target=$TARGET"
fi

log info "restore_started" "target=$TARGET file=$FILE"
START_TS=$(date -u +%Y%m%dT%H%M%SZ)
# Create via the admin (source) connection: `createdb <uri>` mis-parses URIs
# on some builds, while CREATE DATABASE through psql is unambiguous.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$TARGET\"" >/dev/null \
  || fail "restore_failed" "reason=createdb_failed target=$TARGET"

# pg_restore into the isolated target; --exit-on-error stops at first failure.
if ! pg_restore --exit-on-error --no-owner --no-privileges --dbname="$TARGET_URL" "$FILE" 2>/tmp/inthub-restore.err; then
  log error "restore_failed" "reason=pg_restore_error target=$TARGET"
  sed 's/^/pg_restore: /' /tmp/inthub-restore.err >&2 || true
  rm -f /tmp/inthub-restore.err
  # Best-effort cleanup of the failed isolated target (only if it is not the source db).
  if [ "$TARGET" != "$SOURCE_DB" ]; then psql "$DATABASE_URL" -c "DROP DATABASE IF EXISTS \"$TARGET\" WITH (FORCE)" >/dev/null 2>&1 || true; fi
  exit 1
fi
rm -f /tmp/inthub-restore.err

# --- Post-restore verification ---------------------------------------------
query_count() {
  psql "$TARGET_URL" -tAc "$1" 2>/dev/null || printf 'ERROR'
}
USERS=$(query_count "SELECT count(*) FROM users")
JOBS=$(query_count "SELECT count(*) FROM jobs")
APPS=$(query_count "SELECT count(*) FROM applications")
LATEST_MIGRATION=$(query_count "SELECT max(name) FROM schema_migrations")
if [ "$USERS" = "ERROR" ] || [ "$JOBS" = "ERROR" ] || [ "$APPS" = "ERROR" ] || [ "$LATEST_MIGRATION" = "ERROR" ]; then
  fail "restore_verify_failed" "reason=critical_tables_unreadable target=$TARGET"
fi

EXPECTED_MIGRATION=""
for f in "$SCRIPT_DIR"/../apps/api/src/infra/db/migrations/*.sql; do
  [ -e "$f" ] && EXPECTED_MIGRATION=$(basename "$f")
done
# In-container layout differs (/app/apps/api/...); derive from either tree.
if [ -z "$EXPECTED_MIGRATION" ]; then
  for f in /app/apps/api/src/infra/db/migrations/*.sql; do
    [ -e "$f" ] && EXPECTED_MIGRATION=$(basename "$f")
  done
fi
MIGRATION_OK=1
if [ -n "$EXPECTED_MIGRATION" ] && [ "$LATEST_MIGRATION" != "$EXPECTED_MIGRATION" ]; then
  MIGRATION_OK=0
fi

REPORT_DIR="${BACKUP_DIR:-./backups}/restore-reports"
mkdir -p "$REPORT_DIR"
REPORT="$REPORT_DIR/restore-$START_TS-$TARGET.json"
SHA=$(cut -d' ' -f1 "$FILE.sha256" 2>/dev/null || printf 'unknown')
cat > "$REPORT" <<EOF
{
  "restoredAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "targetDatabase": "$TARGET",
  "sourceDatabase": "$SOURCE_DB",
  "backupFile": "$FILE",
  "backupSha256": "$SHA",
  "counts": { "users": $USERS, "jobs": $JOBS, "applications": $APPS },
  "latestMigration": "$LATEST_MIGRATION",
  "expectedLatestMigration": "$EXPECTED_MIGRATION",
  "migrationCompatible": $([ "$MIGRATION_OK" = "1" ] && printf 'true' || printf 'false'),
  "productionRestoreAuthorized": $([ "$TARGET" = "$SOURCE_DB" ] && printf 'true' || printf 'false')
}
EOF

if [ "$MIGRATION_OK" != "1" ]; then
  log error "restore_verify_failed" "reason=migration_mismatch target=$TARGET latest=$LATEST_MIGRATION expected=$EXPECTED_MIGRATION report=$REPORT"
  exit 1
fi

log info "restore_complete" "target=$TARGET users=$USERS jobs=$JOBS applications=$APPS latest_migration=$LATEST_MIGRATION report=$REPORT"
printf '%s\n' "$REPORT"
exit 0
