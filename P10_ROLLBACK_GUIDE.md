# P10 — Rollback Guide

## Principle

Rollback = redeploy the previous tagged image. Migrations 0007–0009 are
additive/backward-compatible, so a previous image runs safely against the
current schema. Data is never rewritten during rollback.

## Staging (proven P6.2 A↔B drill)

```bash
# release state lives in deploy/staging-release.json (imageTag / previousTag)
sh scripts/rollback.sh <previousTag>   # repoints compose IMAGE_TAG + recreates api/worker
curl -sk https://localhost:8443/api/v1/health/ready
SMOKE_BASE_URL=http://127.0.0.1:4000 node scripts/staging-smoke.mjs
```

P10 release state: current `p6.2-b55a12c-202612111524` (CSP fix),
previous `p6.2-b55a12c-202612110722`. Both images retained locally
(`docker images inthub-staging-api`).

## Production (prepared, not executed)

```bash
IMAGE_TAG=<previousTag> docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d api worker
# verify health + smoke (Deployment Guide step 7), then update the release record
```

## Database rollback caveat

There are no down-migrations by design. If a future migration were
destructive, rollback would require restoring the pre-deploy backup
(isolated restore first — see `P10_DATABASE_RECOVERY_REPORT.md`) instead of
an image-only rollback. Verify `schema_migrations` max(name) after any
rollback to confirm which code/schema pair is live.

## Decision triggers

Rollback on: readiness failing after deploy, smoke failures, browser-console
errors on the shell (CSP-class regressions), or worker queue errors spiking
in `/admin/metrics`. Rollback is safe to run repeatedly; it does not delete
jobs/applications created after deploy (they remain readable by the previous
build for all read paths shipped to date).
