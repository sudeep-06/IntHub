#!/bin/sh
# Container entrypoint (api + worker share this image).
#   1. Validate environment (scripts/validate-env.sh) — fail fast, exit 1.
#   2. ROLE=api only: run PostgreSQL migrations (idempotent, transactional).
#      Worker containers skip migrations (single migrator = the api service).
#   3. exec the CMD so signals (SIGTERM) reach the node process directly.
set -eu

ROLE="${ROLE:-api}"

log() {
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}

log info "entrypoint_start" "role=$ROLE"

sh /app/scripts/validate-env.sh || exit 1

if [ "$ROLE" = "api" ]; then
  log info "migrations_start" "role=$ROLE"
  # Migrations are transactional + ledgered; safe to run on every api start.
  # Retry while PostgreSQL is unavailable (restart-during-outage), then fail.
  attempt=1
  until (cd /app/apps/api && node --import tsx scripts/migrate.ts); do
    if [ "$attempt" -ge 12 ]; then
      log error "migrations_failed" "role=$ROLE attempts=$attempt"
      exit 1
    fi
    log warn "migrations_waiting_for_db" "role=$ROLE attempt=$attempt"
    attempt=$((attempt + 1))
    sleep 5
  done
  log info "migrations_complete" "role=$ROLE"
fi

log info "starting_process" "role=$ROLE cmd=$*"
exec "$@"
