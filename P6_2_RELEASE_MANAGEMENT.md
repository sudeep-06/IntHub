# P6.2 — Release Management

## Versioning & metadata

- **Image tags**: `p6.2-<git-short-sha>-<UTC timestamp>` for pipeline deploys
  (e.g. `p6.2-b55a12c-202612102144`); rollback drill tag `p6.2-b-test` is the
  same artifact retagged (documented, not a code change).
- **Release record**: `deploy/staging-release.json` (secret-free): imageTag,
  gitSha, deployedAt, previousTag, latestMigration, project, smoke result,
  jsdom classification, rollback-test fields. Updated by the pipeline
  (stage 14) and by the rollback drill.
- **Previous-release tracking**: pipeline reads the prior record's
  `imageTag` into `previousTag` before overwriting; the on-host
  `.previous-image-tag` convention from the GitHub deploy workflow mirrors
  this for VM deploys. Old images are **not pruned** during rollback testing
  (retention = operator decision).
- **Migration compatibility**: migrations are forward-only and additive
  (0001–0005); entrypoint applies pending migrations idempotently on api
  start. Compatibility gate: pipeline verifies ledger `max(name)` equals the
  newest migration file in the tree after deploy (stage 12); rollback of the
  *image* does not reverse migrations — old code must tolerate new schema
  (additive changes only; see rollback report).

## Deployment (repeatable)

```bash
TEST_DATABASE_URL=postgres://inthub@127.0.0.1:5433/inthub_test \
  sh scripts/deploy-staging.sh        # local staging host
# CI/GitHub path: manual deploy.yml workflow (environment-gated, GHCR tags)
```

Any stage failure aborts the pipeline (set -e, stage-tagged logs); the only
classified non-pass is the documented jsdom DOM blocker in the web-test
stage (loudly labeled, never counted as passing). API tests refuse to skip
silently (`TEST_DATABASE_URL` required unless explicit
`ALLOW_SKIP_API_TESTS=1`).

## Failure handling

Docker build/config/health failures abort before traffic shifts (health
loop in stage 12; smoke in 13). On failure the previously running containers
keep serving (new tag is built and staged before `up`). Rollback procedure:
`P6_2_ROLLBACK_PROCEDURE.md`.
