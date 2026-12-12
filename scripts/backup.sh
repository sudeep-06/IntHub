#!/bin/sh
# PostgreSQL backup via pg_dump (custom format) + SHA-256 sidecar + integrity
# verification (pg_restore --list). No credentials in this script: connection
# details come from DATABASE_URL in the environment.
#
# Env:
#   DATABASE_URL     (required) postgres://user:pass@host:port/dbname
#   BACKUP_DIR       (default ./backups)
#   RETENTION_DAYS   (default 30; files older than this are pruned after a
#                     successful backup; set 0 to disable pruning)
# Exit codes: 0 success; 1 failure (missing prerequisite, pg_dump error,
#             integrity verification failed, invalid configuration).
set -eu

log() {
  # Structured log line: ts level event key=value ... (never logs credentials)
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}

fail() {
  log error "$1" "${2:-}"
  exit 1
}

command -v pg_dump >/dev/null 2>&1 || fail "backup_failed" "reason=pg_dump_not_found"
command -v pg_restore >/dev/null 2>&1 || fail "backup_failed" "reason=pg_restore_not_found"
[ -n "${DATABASE_URL:-}" ] || fail "backup_failed" "reason=DATABASE_URL_missing"

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
case "$RETENTION_DAYS" in
  ''|*[!0-9]*) fail "backup_failed" "reason=RETENTION_DAYS_invalid value=$RETENTION_DAYS" ;;
esac
mkdir -p "$BACKUP_DIR"

# Database name from DATABASE_URL (path segment before any query string).
DB_NAME=$(printf '%s' "$DATABASE_URL" | sed -E 's|\?.*||; s|.*/||')
[ -n "$DB_NAME" ] || fail "backup_failed" "reason=cannot_parse_db_name"
case "$DB_NAME" in *[!A-Za-z0-9_-]*) DB_NAME=$(printf '%s' "$DB_NAME" | tr -cd 'A-Za-z0-9_-') ;; esac

TS=$(date -u +%Y%m%dT%H%M%SZ)
FILE="$BACKUP_DIR/inthub-$TS-$DB_NAME.dump"
# Avoid clobbering a same-second backup.
if [ -e "$FILE" ]; then FILE="$BACKUP_DIR/inthub-$TS-$$-$DB_NAME.dump"; fi
TMP_FILE="$FILE.tmp"

log info "backup_started" "db=$DB_NAME file=$FILE"

# write to temp file first; only publish on success
if ! pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$TMP_FILE" 2>/tmp/inthub-pg-dump.err; then
  log error "backup_failed" "reason=pg_dump_error"
  sed 's/^/pg_dump: /' /tmp/inthub-pg-dump.err >&2 || true
  rm -f "$TMP_FILE" /tmp/inthub-pg-dump.err
  exit 1
fi
rm -f /tmp/inthub-pg-dump.err
mv "$TMP_FILE" "$FILE"

# SHA-256 sidecar (filename only, so `sha256sum -c` works in the directory)
if command -v sha256sum >/dev/null 2>&1; then
  (cd "$(dirname "$FILE")" && sha256sum "$(basename "$FILE")" > "$(basename "$FILE").sha256")
  SHA=$(cut -d' ' -f1 "$FILE.sha256")
elif command -v shasum >/dev/null 2>&1; then
  (cd "$(dirname "$FILE")" && shasum -a 256 "$(basename "$FILE")" > "$(basename "$FILE").sha256")
  SHA=$(cut -d' ' -f1 "$FILE.sha256")
else
  fail "backup_failed" "reason=no_sha256_tool_found file=$FILE"
fi

SIZE=$(wc -c < "$FILE" | tr -d ' ')
[ "$SIZE" -gt 0 ] || fail "backup_failed" "reason=empty_backup file=$FILE"

# Integrity verification: the dump must be listable by pg_restore.
ENTRIES=$(pg_restore --list "$FILE" 2>/dev/null | wc -l | tr -d ' ') || fail "backup_failed" "reason=pg_restore_list_failed file=$FILE"
[ "$ENTRIES" -gt 0 ] || fail "backup_failed" "reason=empty_archive file=$FILE"

log info "backup_complete" "db=$DB_NAME file=$FILE bytes=$SIZE sha256=$SHA entries=$ENTRIES"

# Retention pruning (only after a verified backup).
if [ "$RETENTION_DAYS" -gt 0 ]; then
  find "$BACKUP_DIR" -maxdepth 1 -name 'inthub-*.dump' -type f -mtime +"$RETENTION_DAYS" -print -delete | while IFS= read -r f; do
    rm -f "$f.sha256"
    log info "backup_pruned" "file=$f retention_days=$RETENTION_DAYS"
  done
fi

printf '%s\n' "$FILE"
exit 0
