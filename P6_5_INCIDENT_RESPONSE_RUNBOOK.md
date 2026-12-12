# P6.5 — Incident Response Runbook

## Triage (first 5 minutes)

1. `docker compose -p inthub-staging ps` — which services are unhealthy?
2. `curl -sk https://localhost:8443/api/v1/health` (liveness) vs `/health/ready` (readiness/DB).
3. Admin (when reachable): `/admin/integrations/health` (email/storage/queue/deliveries),
   `/admin/metrics` (latency p95, 5xx rate, pool), `/admin/background-jobs?status=failed`.
4. Logs: `docker compose ... logs api worker --tail=100` — look for
   `event=` lines / pino `msg` + `requestId` correlation; never paste secrets.

## Failure playbooks

### Database down / readiness 503
Postgres container down or unreachable. API stays alive (pool handler logs
idle-client errors; readiness honestly 503). Fix Postgres first
(`start postgres`), readiness recovers without API restart (verified).
If data suspected corrupt: stop api/worker → backup verification →
isolated restore drill → production restore only with
`CONFIRM_PROD_RESTORE=RESTORE` authorization (see P3 DR report steps).

### Email provider down / deliveries dead-lettering
Check integrations health `email.deliveriesByStatus.dead`. Deliveries retry
3× with backoff then dead-letter. Fix credentials/provider, then retry via
`/admin/background-jobs` (jobs) or re-enqueue from the domain flow;
never edit delivery rows to `sent` manually.

### Storage unavailable
Integrations health `storage.reachable=false`; uploads return honest 500.
Restore MinIO/S3 endpoint/credentials; no data loss risk to existing objects
(verify with a presigned fetch after recovery).

### Worker crashed / queue growing
Worker healthcheck (DB ping) + queue counts. Restart worker; stale
`processing` jobs reclaim automatically (5-min threshold). Dead-lettered
jobs: inspect `lastError`, fix root cause, `POST /admin/background-jobs/:id/retry`.

### Bad deploy
Pipeline health gate fails → rollback: `IMAGE_TAG=<previous> sh scripts/rollback.sh`
(staging: `COMPOSE_FILES="-f docker-compose.yml -f docker-compose.staging.yml" PROJECT=inthub-staging ENV_FILE=.env.staging`).
Migrations are NOT reversed; if the bad release migrated schema, assess
forward-fix vs P3 restore before rolling back code.

### Session/security incident
Suspend user (`PATCH /admin/users/:id status=disabled`) → sessions rejected
immediately. Suspected credential leak: rotate secret (AUTH_SECRET rotation
invalidates signed URLs only; DB/storage/email credentials rotate via env +
restart), revoke sessions via password reset flow, review audit logs.

## Post-incident

Record timeline + root cause in the change log; update thresholds in
`P6_5_OBSERVABILITY_REPORT.md` if the incident revealed a blind spot.
