# P6.2 — Rollback Procedure

## Principles

- Rollback redeploys the **previous image tag** for api+worker only.
- PostgreSQL and MinIO are **never** restarted, dropped, or restored during
  an image rollback; volumes are untouched.
- Database migrations are **never auto-reversed**. All shipped migrations
  (0001–0005) are additive/expand-style, so previous-tag code runs against
  the newer schema. If a future migration is destructive, rollback must be
  paired with the P3 restore procedure instead — check the target release's
  migration notes before rolling back across a schema change.

## Procedure

```bash
# Staging (local/VM):
IMAGE_TAG=<previous-tag> PROJECT=inthub-staging ENV_FILE=.env.staging \
COMPOSE_FILES="-f docker-compose.yml -f docker-compose.staging.yml" \
  sh scripts/rollback.sh

# Production (registry images):
IMAGE_TAG=<previous-tag> sh scripts/rollback.sh   # default prod compose files
```

`rollback.sh`: pulls the tag (falls back to a locally present image with a
warning — staging-local flow), recreates api/worker, then polls
`/health/ready` (24 × 5s). Exit 0 only when healthy; previous tag is left
in shell history/logs and in `deploy/staging-release.json` for forensics.

## Tested drill (executed in P6.2)

1. Pipeline deployed tag A (`p6.2-b55a12c-202612102144`); counts recorded: users=2, jobs=315, resumes=1.
2. Same artifact retagged B deployed (`docker compose up` with `IMAGE_TAG=p6.2-b-test`); healthy.
3. `rollback.sh` to A → `rollback_complete`, api image confirmed A, readiness 200, counts **identical** (users=2, jobs=315, resumes=1); postgres/minio containers were `Running` throughout (not recreated).
4. B redeployed; stack left running on B with A retained locally for instant re-rollback.

## Failure handling

If rollback health polling exhausts: script exits 1 leaving containers up on
the restored tag for inspection (`docker compose logs api`). Manual next
step is the P3 backup-restore procedure (isolated verification first,
production restore only with `CONFIRM_PROD_RESTORE=RESTORE`).
