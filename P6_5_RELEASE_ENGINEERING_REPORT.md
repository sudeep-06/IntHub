# P6.5 — Release Engineering Report

## Versioning & artifacts

- Image tags: `p6.2-<git-short-sha>-<UTC timestamp>` for pipeline deploys
  (P6.5 redeploy: `p6.2-b55a12c-202612102319` — prefix is the pipeline's
  stable scheme; git SHA component identifies the source commit).
- Release record: `deploy/staging-release.json` (tag, gitSha, deployedAt,
  previousTag, latestMigration, project, smoke, jsdom classification),
  written by `deploy-staging.sh` stage 14 and updated by rollback drills.
- Previous-release tracking: pipeline carries `previousTag` forward;
  deploy workflow persists `.previous-image-tag` on the VM host. Old images
  are retained locally until rollback is verified (no pruning in automation).

## Pipeline (executed end-to-end in P6.5, exit 0)

`scripts/deploy-staging.sh` stages 1–14: source validation → typecheck →
lint → API tests (PG-backed, fail-fast, no silent skips) → web tests
(jsdom loudly classified blocked) → matching tests → production build →
docker build → compose/env validation → migration (entrypoint + ledger
check vs tree) → deploy → health verification → smoke (19/19 + presign
fetch) → release record. Two real defects were caught by execution and fixed
(env leakage into tests; host validator vs compose-assembled DATABASE_URL).

## Migration gates

Entrypoint migrates transactionally on api start with DB-wait retries;
pipeline verifies `schema_migrations` max == newest file in tree before
declaring health. Migrations are forward-only/additive (0001–0005);
rollback never reverses them (documented in `P6_2_ROLLBACK_PROCEDURE.md`).

## Automatic rollback criteria

Deploy workflow + `rollback.sh`: health loop (24×5s) on `/health/ready`;
failure → restore previous tag automatically in CI flow / one command
locally. A failed *build/test* stage aborts before any container is touched,
so a bad release cannot silently replace a healthy one (verified: pipeline
aborted at stage 4 on first P6.2 run with stack untouched).

## Environments & config validation

Matrix in `P6_1_ENVIRONMENT_MATRIX.md`; staging/production fail-fast on
missing secrets, non-HTTPS URLs (staging+), mock email (production).
Staging (MinIO+mock email, internal-CA HTTPS) is intentionally distinct
from production posture (Resend+AWS+public CA) — switching is env-only.
