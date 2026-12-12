#!/bin/sh
# Validate infrastructure/application environment configuration.
# Usage:
#   scripts/validate-env.sh              # validate current environment
#   scripts/validate-env.sh --host-ports # also verify API_PORT/POSTGRES_PORT are free on this host
# Exit: 0 valid; 1 one or more errors (all are listed); 2 usage error.
# Never prints secret values.
set -eu

log() {
  printf '%s level=%s event=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"
}

HOST_PORTS=0
for arg in "$@"; do
  case "$arg" in
    --host-ports) HOST_PORTS=1 ;;
    *) log error "validate_usage" "unknown_arg=$arg"; exit 2 ;;
  esac
done

ERRORS=0
err() { ERRORS=$((ERRORS + 1)); log error "env_invalid" "field=$1 reason=$2"; }

check_port() {
  name="$1"; value="$2"
  [ -n "$value" ] || return 0
  case "$value" in
    *[!0-9]*) err "$name" "not_numeric value=$value"; return ;;
  esac
  if [ "$value" -lt 1 ] || [ "$value" -gt 65535 ]; then
    err "$name" "out_of_range value=$value"
  fi
}

# DATABASE_URL: required, postgres scheme, has db name, no whitespace.
# Compose assembles DATABASE_URL from POSTGRES_* — accept that trio on host.
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -n "${POSTGRES_USER:-}" ] && [ -n "${POSTGRES_PASSWORD:-}" ] && [ -n "${POSTGRES_DB:-}" ]; then
    DATABASE_URL="postgres://${POSTGRES_USER}:***@postgres:5432/${POSTGRES_DB}"
    log info "env_validation_info" "field=DATABASE_URL reason=assembled_from_POSTGRES_vars_by_compose"
  else
    err "DATABASE_URL" "missing"
  fi
fi
if [ -n "${DATABASE_URL:-}" ]; then
  case "$DATABASE_URL" in
    postgres://*|postgresql://*) : ;;
    *) err "DATABASE_URL" "must_start_with_postgres://_or_postgresql://" ;;
  esac
  DB_NAME=$(printf '%s' "$DATABASE_URL" | sed -E 's|\?.*||; s|.*/||')
  [ -n "$DB_NAME" ] || err "DATABASE_URL" "missing_database_name"
  case "$DATABASE_URL" in *' '*) err "DATABASE_URL" "contains_whitespace" ;; esac
fi

# Ports (only validated when set; defaults live in compose/.env.example).
check_port "API_PORT" "${API_PORT:-}"
check_port "POSTGRES_PORT" "${POSTGRES_PORT:-}"
check_port "PORT" "${PORT:-}"
check_port "INTHUB_PORT" "${INTHUB_PORT:-}"

# NODE_ENV sanity (staging added in P6.1 — production-like security rules).
case "${NODE_ENV:-development}" in
  development|test|staging|production) : ;;
  *) err "NODE_ENV" "unknown_value" ;;
esac

# Production-like environments (staging + production): fail fast, no dev fallbacks.
if [ "${NODE_ENV:-}" = "production" ] || [ "${NODE_ENV:-}" = "staging" ]; then
  if [ -z "${AUTH_SECRET:-}" ]; then
    err "AUTH_SECRET" "required_in_${NODE_ENV}"
  elif [ "${#AUTH_SECRET}" -lt 32 ]; then
    err "AUTH_SECRET" "must_be_at_least_32_chars"
  fi
  case "${APP_BASE_URL:-}" in
    https://*) : ;;
    *) err "APP_BASE_URL" "must_be_https_in_${NODE_ENV}" ;;
  esac
  if [ -n "${WEB_ORIGIN:-}" ]; then
    case "$WEB_ORIGIN" in
      https://*) : ;;
      *) err "WEB_ORIGIN" "must_be_https_in_${NODE_ENV}" ;;
    esac
  fi
  if [ -z "${S3_BUCKET:-}" ]; then
    err "S3_BUCKET" "required_in_${NODE_ENV} (local filesystem storage is dev/test only)"
  fi
  if [ "${NODE_ENV:-}" = "production" ] && [ "${EMAIL_PROVIDER:-auto}" = "mock" ]; then
    err "EMAIL_PROVIDER" "mock_forbidden_in_production"
  fi
  if [ "${NODE_ENV:-}" = "staging" ] && [ "${EMAIL_PROVIDER:-auto}" = "mock" ]; then
    log warn "env_validation_warn" "field=EMAIL_PROVIDER reason=mock_in_staging_messages_will_not_be_really_delivered"
  fi
fi

# Postgres credentials pair (compose enforces presence with :? syntax too).
if [ -n "${POSTGRES_USER:-}" ] && [ -z "${POSTGRES_PASSWORD:-}" ]; then
  err "POSTGRES_PASSWORD" "required_when_POSTGRES_USER_set"
fi

# Backup settings.
if [ -n "${RETENTION_DAYS:-}" ]; then
  case "$RETENTION_DAYS" in
    *[!0-9]*) err "RETENTION_DAYS" "must_be_non_negative_integer" ;;
  esac
fi

# Host port conflicts (only meaningful on the host, before `compose up`).
if [ "$HOST_PORTS" = "1" ]; then
  command -v node >/dev/null 2>&1 || err "node" "required_for_host_port_check"
  if command -v node >/dev/null 2>&1; then
    for spec in "API_PORT=${API_PORT:-4000}" "POSTGRES_PORT=${POSTGRES_PORT:-5432}"; do
      name=$(printf '%s' "$spec" | cut -d= -f1)
      port=$(printf '%s' "$spec" | cut -d= -f2)
      # Connect probe (reliable behind Docker/Colima port forwarding, where a
      # bind test can false-report free): reachable => in use.
      if node -e "
        const net = require('net');
        const s = net.connect(Number(process.argv[1]), '127.0.0.1');
        s.once('connect', () => { s.end(); process.exit(1); });
        s.once('error', () => process.exit(0));
        s.setTimeout(800, () => { s.destroy(); process.exit(0); });
      " "$port" 2>/dev/null; then
        log info "env_port_free" "field=$name port=$port"
      else
        err "$name" "port_in_use_on_host port=$port"
      fi
    done
  fi
fi

if [ "$ERRORS" -gt 0 ]; then
  log error "env_validation_failed" "errors=$ERRORS"
  exit 1
fi
log info "env_validation_ok" "node_env=${NODE_ENV:-development}"
exit 0
