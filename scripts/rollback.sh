#!/bin/sh
# Roll back api/worker to a previous image tag. Postgres is never restarted
# or modified; database migrations are NEVER auto-reversed (forward-only —
# see P6_2_ROLLBACK_PROCEDURE.md for the migration-compatibility check).
#
# Usage:
#   IMAGE_TAG=<previous-tag> sh scripts/rollback.sh
#   # staging (local images): COMPOSE_FILES="-f docker-compose.yml -f docker-compose.staging.yml" \
#   #   PROJECT=inthub-staging ENV_FILE=.env.staging IMAGE_TAG=<tag> sh scripts/rollback.sh
# Env: COMPOSE_FILES (default prod pair), PROJECT (default inthub), ENV_FILE.
# Exit: 0 healthy after rollback; 1 failure.
set -eu

log() {
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}

[ -n "${IMAGE_TAG:-}" ] || { log error "rollback_failed" "reason=IMAGE_TAG_missing"; exit 1; }
export IMAGE_TAG
PROJECT="${PROJECT:-inthub}"
ENV_FILE="${ENV_FILE:-.env}"
COMPOSE_FILES="${COMPOSE_FILES:--f docker-compose.yml -f docker-compose.prod.yml}"

# shellcheck disable=SC2086
COMPOSE="docker compose -p $PROJECT --env-file $ENV_FILE $COMPOSE_FILES"

log info "rollback_started" "image_tag=$IMAGE_TAG project=$PROJECT"
# Pull from registry when available; fall back to a locally built image
# (staging-local flow) — `up` will still fail honestly if neither exists.
if ! $COMPOSE pull api worker 2>/dev/null; then
  log warn "rollback_pull_skipped" "reason=registry_unavailable_or_local_images image_tag=$IMAGE_TAG"
fi
# shellcheck disable=SC2086
$COMPOSE up -d api worker || { log error "rollback_failed" "reason=up_failed image_tag=$IMAGE_TAG"; exit 1; }

PORT="${API_PORT:-4000}"
attempt=0
until curl -fsS "http://127.0.0.1:${PORT}/api/v1/health/ready" >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 24 ]; then
    log error "rollback_failed" "reason=health_never_ready image_tag=$IMAGE_TAG attempts=$attempt"
    exit 1
  fi
  sleep 5
done

log info "rollback_complete" "image_tag=$IMAGE_TAG"
exit 0
