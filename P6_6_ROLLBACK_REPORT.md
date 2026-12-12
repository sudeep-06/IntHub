# P6.6 — Rollback Report

## Procedure (as executed)

`scripts/rollback.sh` with `IMAGE_TAG=<previous>`,
`COMPOSE_FILES="-f docker-compose.yml -f docker-compose.staging.yml -f docker-compose.prodlocal.yml"`,
`PROJECT=inthub-prodlocal`, `ENV_FILE=/tmp/inthub-prodlocal.env`, `API_PORT=4430`:
pulls the tag (falls back to local image with a warning — the staging-local
flow), recreates **api+worker only**, health-polls `/health/ready` (24×5s).

## Drill result (prodlocal stack)

| Step | Evidence |
| --- | --- |
| Deploy B (`p6.6-b-test` retag of A) | healthy, readiness 200 |
| Counts before | users=3, jobs=315 |
| Rollback to A (`p6.6-b55a12c-202612110605`) | `rollback_complete`, exit 0; api image confirmed A |
| Data after | users=3, jobs=315 — identical; postgres/minio containers `Running` throughout (never recreated) |
| Redeploy B | healthy; stack left on B, then whole prodlocal project torn down as verification-only |

## Migration compatibility

Neither drill direction crossed a schema change (same artifact), and no
migration was reversed. Standing rule: rollback across a migration boundary
requires the additive-migration guarantee (all shipped migrations are
additive) or the P3 isolated-restore procedure with explicit
`CONFIRM_PROD_RESTORE=RESTORE` authorization — never automatic reversal.

## Failure handling demonstrated earlier

Pipeline stage failures abort before containers change (P6.2 first run);
health-gate exhaustion exits non-zero with the previous tag recorded;
deploy workflow auto-rolls-back via the same script on VM deploys.
