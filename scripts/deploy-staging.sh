#!/bin/sh
# Controlled staging deployment pipeline (P6.2). Run from repo root:
#   TEST_DATABASE_URL=postgres://inthub@127.0.0.1:5433/inthub_test sh scripts/deploy-staging.sh
# Stages: source validation -> typecheck -> lint -> API tests -> web tests ->
# matching tests -> production build -> docker build -> config validation ->
# migration (entrypoint + verify) -> deploy -> health verification ->
# smoke tests -> deployment report. Failing stages abort (set -e); the only
# classified non-pass is the known jsdom DOM blocker (web stage reports it).
# Env overrides: ENV_FILE (default .env.staging), IMAGE_TAG, PROJECT (default inthub-staging),
# ALLOW_SKIP_API_TESTS=1 (loudly skips API tests if TEST_DATABASE_URL unset — not for CI).
set -eu

log() { printf '%s level=%s stage=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "${3:-}"; }
stage() { log info "$1" "${2:-}"; }
fail() { log error "$1" "${2:-}"; exit 1; }

ENV_FILE="${ENV_FILE:-.env.staging}"
PROJECT="${PROJECT:-inthub-staging}"
COMPOSE="docker compose -p $PROJECT --env-file $ENV_FILE -f docker-compose.yml -f docker-compose.staging.yml"
[ -f "$ENV_FILE" ] || fail "preflight_failed" "reason=missing_env_file file=$ENV_FILE (copy deploy/staging.env.example)"
# NOTE: deliberately do NOT source $ENV_FILE globally — staging secrets must
# never leak into the test stages (they change provider/storage selection).
read_env() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"'; }
export IMAGE_TAG="${IMAGE_TAG:-}"
SHORT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
if [ -z "$IMAGE_TAG" ]; then
  IMAGE_TAG="p6.2-${SHORT_SHA}-$(date -u +%Y%m%d%H%M)"
fi
export IMAGE_TAG
echo "image_tag=$IMAGE_TAG project=$PROJECT env_file=$ENV_FILE"

stage "1_source_validation" "git_sha=$SHORT_SHA dirty_files=$(git status --short 2>/dev/null | wc -l | tr -d ' ')"
[ -f Dockerfile ] && [ -f docker-compose.yml ] && [ -f docker-compose.staging.yml ] || fail "source_validation_failed" "reason=missing_deploy_files"

stage "2_typecheck"
pnpm -r typecheck

stage "3_lint"
pnpm -r lint

stage "4_api_tests"
if [ -n "${TEST_DATABASE_URL:-}" ]; then
  DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @inthub/api test
elif [ "${ALLOW_SKIP_API_TESTS:-0}" = "1" ]; then
  log warn "4_api_tests" "SKIPPED via ALLOW_SKIP_API_TESTS=1 (TEST_DATABASE_URL unset) — NOT a pass"
else
  fail "4_api_tests" "reason=TEST_DATABASE_URL_unset (set it or ALLOW_SKIP_API_TESTS=1)"
fi

stage "5_web_tests" "note=jsdom DOM suite remains classified BLOCKED (see P5 reports); node-env suites must pass"
pnpm --filter @inthub/web test

stage "6_matching_engine_tests"
pnpm --filter @inthub/matching-engine test

stage "7_production_build"
pnpm --filter @inthub/web build

stage "8_docker_build" "image_tag=$IMAGE_TAG"
$COMPOSE build api worker

stage "9_config_validation"
$COMPOSE config --quiet
(set -a; . "./$ENV_FILE"; set +a; sh scripts/validate-env.sh)

stage "10_migration" "via api entrypoint on start; verify ledger afterwards"
PGUSER=$(read_env POSTGRES_USER); [ -n "$PGUSER" ] || PGUSER=inthub
PGDB=$(read_env POSTGRES_DB); [ -n "$PGDB" ] || PGDB=inthub
$COMPOSE up -d postgres minio
attempt=0
until $COMPOSE exec -T postgres pg_isready -U "$PGUSER" -d "$PGDB" >/dev/null 2>&1; do
  attempt=$((attempt + 1)); [ "$attempt" -ge 30 ] && fail "10_migration" "reason=postgres_never_ready"
  sleep 2
done
(set -a; . "./$ENV_FILE"; set +a; \
  S3_ENDPOINT="http://127.0.0.1:${MINIO_PORT:-59000}" \
  AWS_ACCESS_KEY_ID="${MINIO_ROOT_USER:-}" AWS_SECRET_ACCESS_KEY="${MINIO_ROOT_PASSWORD:-}" \
  pnpm --filter @inthub/api exec node scripts/ensure-bucket.mjs)

stage "11_deploy"
$COMPOSE up -d

stage "12_health_verification"
API_PORT=$(read_env API_PORT); [ -n "$API_PORT" ] || API_PORT=4000
attempt=0
until curl -fsS "http://127.0.0.1:${API_PORT}/api/v1/health/ready" >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  [ "$attempt" -ge 30 ] && fail "12_health_verification" "reason=api_never_ready"
  sleep 2
done
LATEST_MIGRATION=$($COMPOSE exec -T postgres psql -U "$PGUSER" -d "$PGDB" -tAc "SELECT max(name) FROM schema_migrations" | tr -d ' \r\n')
EXPECTED_MIGRATION=$(ls apps/api/src/infra/db/migrations/*.sql | tail -1 | xargs basename)
[ "$LATEST_MIGRATION" = "$EXPECTED_MIGRATION" ] || fail "10_migration" "reason=latest_migration_mismatch latest=$LATEST_MIGRATION expected=$EXPECTED_MIGRATION"
log info "12_health_verification" "latest_migration=$LATEST_MIGRATION"

stage "13_smoke_tests"
SMOKE_BASE_URL="http://127.0.0.1:${API_PORT}" node scripts/staging-smoke.mjs
# Presigned URL fetch inside the container network (MinIO hostname is internal):
if [ -f smoke-presigned.txt ]; then
  PRESIGNED=$(cat smoke-presigned.txt)
  $COMPOSE exec -T api node -e "fetch(process.argv[1]).then(async r=>{ if(!r.ok){console.error('presign fetch HTTP '+r.status); process.exit(1)}; console.log('presigned fetch ok:', (await r.text()).slice(0,30)) }).catch(e=>{console.error('presign fetch failed', e.message); process.exit(1)})" "$PRESIGNED"
fi

stage "14_deployment_report"
mkdir -p deploy
PREVIOUS_TAG=""
if [ -f deploy/staging-release.json ]; then
  PREVIOUS_TAG=$(node -e "try{console.log(JSON.parse(require('fs').readFileSync('deploy/staging-release.json','utf8')).imageTag)}catch{console.log('')}")
fi
node -e "
const fs=require('fs');
fs.writeFileSync('deploy/staging-release.json', JSON.stringify({
  imageTag: process.env.IMAGE_TAG,
  gitSha: '$SHORT_SHA',
  deployedAt: new Date().toISOString(),
  previousTag: '$PREVIOUS_TAG' || null,
  latestMigration: '$LATEST_MIGRATION',
  project: '$PROJECT',
  smoke: 'pass',
  jsdomSuite: 'blocked (documented)',
}, null, 2));
console.log('release record written: deploy/staging-release.json');
"
log info "deployment_complete" "image_tag=$IMAGE_TAG previous_tag=${PREVIOUS_TAG:-none}"
