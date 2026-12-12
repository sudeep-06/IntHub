# P5 — Reliability Report

## Validated failure scenarios (executed)

| Scenario | Expected | Observed |
| --- | --- | --- |
| PostgreSQL unavailable | readiness 503, liveness 200, no crash | ✅ (reliability suite + P3 container drill; pool idle-error handler prevents the crash found in P3) |
| Email provider unavailable | deliveries retry → dead-letter, never `sent` | ✅ Unconfigured provider test: queued→failed→dead, `providerMessageId` empty |
| Object storage unavailable | upload fails honestly, no partial DB state | ✅ Failing-storage test: 500 envelope, zero resume rows persisted |
| Worker crash mid-job | job reclaimed & re-run idempotently | ✅ `reclaimStale` test (processing→pending after 5-min threshold, attempts++) |
| Duplicate job execution | no duplicate emails/notifications | ✅ skip-if-sent delivery test + dedupe-key suites (exactly one provider send) |
| Invalid/expired sessions | rejected, revocation enforced | ✅ reset/suspend/logout revocation suites |
| Postgres restart (container) | data survives, readiness recovers | ✅ P3 drill (counts intact) |
| Backup verification | corruption detected | ✅ checksum mismatch exit 1 (P3) |

## Observability coverage

- Structured JSON logs (pino) app-wide; shell scripts emit
  `ts level=… event=… key=value` lines; secrets/tokens/bodies never logged.
- Correlation: `x-request-id` → `background_jobs.request_id` →
  `email_deliveries.request_id` → worker child logs.
- Health surface: `/health` (liveness), `/health/ready` (DB ping → 503),
  worker DB-ping healthcheck, admin `/admin/integrations/health`
  (provider/storage/queue/delivery counts), failed-job listing + retry,
  audit log for sensitive ops.
- Recovery procedures: `DEPLOYMENT_ARCHITECTURE.md` + P3 disaster-recovery
  report (isolated-first restore, production authorization step).

## Known reliability gaps (documented, not hidden)

Single-instance in-memory rate limiting/cache; no PITR (backup-granularity
restore only); worker/task duplication safety relies on idempotency keys
(handlers verified idempotent); host-port/env misconfiguration is caught
pre-flight by `validate-env.sh` but runtime secret rotation is manual.
