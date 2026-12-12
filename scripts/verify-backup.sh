#!/bin/sh
# Verify a backup produced by scripts/backup.sh:
#   1. file exists and is non-empty
#   2. SHA-256 sidecar (<file>.sha256) matches recomputed checksum
#      (set SKIP_CHECKSUM=1 only for legacy dumps without a sidecar)
#   3. pg_restore --list parses the archive and reports entries
# Usage: scripts/verify-backup.sh <backup-file>
# Exit: 0 verified; 1 verification failed; 2 usage error.
set -eu

log() {
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1;
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1;
  else return 1; fi
}

FILE="${1:-}"
if [ -z "$FILE" ]; then
  log error "verify_usage" "usage=verify-backup.sh-<backup-file>"
  exit 2
fi
command -v pg_restore >/dev/null 2>&1 || { log error "verify_failed" "reason=pg_restore_not_found"; exit 1; }

[ -f "$FILE" ] || { log error "verify_failed" "reason=file_missing file=$FILE"; exit 1; }
SIZE=$(wc -c < "$FILE" | tr -d ' ')
[ "$SIZE" -gt 0 ] || { log error "verify_failed" "reason=empty_file file=$FILE"; exit 1; }

# Checksum verification
if [ "${SKIP_CHECKSUM:-0}" != "1" ]; then
  [ -f "$FILE.sha256" ] || { log error "verify_failed" "reason=checksum_sidecar_missing file=$FILE"; exit 1; }
  EXPECTED=$(cut -d' ' -f1 "$FILE.sha256")
  ACTUAL=$(sha256_of "$FILE") || { log error "verify_failed" "reason=no_sha256_tool"; exit 1; }
  [ "$EXPECTED" = "$ACTUAL" ] || { log error "verify_failed" "reason=checksum_mismatch file=$FILE"; exit 1; }
  log info "verify_checksum_ok" "file=$FILE sha256=$ACTUAL"
else
  log warn "verify_checksum_skipped" "file=$FILE"
fi

ENTRIES=$(pg_restore --list "$FILE" 2>/dev/null | wc -l | tr -d ' ') || { log error "verify_failed" "reason=pg_restore_list_failed file=$FILE"; exit 1; }
[ "$ENTRIES" -gt 0 ] || { log error "verify_failed" "reason=empty_archive file=$FILE"; exit 1; }

log info "verify_ok" "file=$FILE bytes=$SIZE entries=$ENTRIES"
exit 0
