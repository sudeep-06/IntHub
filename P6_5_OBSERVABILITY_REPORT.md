# P6.5 — Observability Report

## Implemented in P6.5

**Metrics registry** (`infra/metrics.ts` + `middleware/metrics.ts`): in-process,
bounded-memory aggregation — total requests, status-class counts, global
p50/p95/max latency, per-route-pattern count/errors/p50/p95 (route patterns
only; no user data, emails, or IDs as labels; 1000 global / 200 per-route
samples, 200-route cardinality cap).

**Endpoint**: `GET /admin/metrics` (admin-only) returns the snapshot plus
PostgreSQL pool stats (`totalCount/idleCount/waitingCount`). Live-verified on
staging: after traffic, `totalRequests=279`, `2xx=277/4xx=2`,
`latency p50=37.4ms p95=137.8ms`, per-route breakdown present, pool stats
present, zero PII/secret strings in payload (test-asserted).

**Correlation**: `x-request-id` (inbound-propagated or generated) →
`background_jobs.request_id` → `email_deliveries.request_id` → worker child
logs (`jobId/type/requestId/attempt/durationMs`). Live-verified in worker logs.

**Existing surfaces re-validated**: structured JSON logs with redaction
(passwords/tokens/cookies/body-adjacent fields), `/health` + `/health/ready`
(503 on DB-down, verified), worker DB-ping healthcheck, integrations health
(email/storage/queue/deliveries incl. live `storage.reachable` probe),
failed-job listing + retry, audit log.

## Alert thresholds (based on measured staging baselines)

| Signal | Warn | Critical | Source |
| --- | --- | --- | --- |
| API p95 latency (5-min window) | >1,000ms | >2,000ms sustained 10m | staging p95 ≈138ms idle-warm |
| 5xx ratio | >2% | >5% | metrics byStatusClass |
| Pool waiting > 0 / total at max | any sustained | — | pool stats |
| Queue failed (dead-letter) > 0 | any | growing 3 polls | integrations health |
| Email deliveries dead > 0 | any | — | integrations health |
| Storage reachable = false | immediate | — | integrations health |
| Readiness 503 | >30s | — | health endpoint |

External alerting (PagerDuty/Slack/etc.) is not wired — no credentials;
`/admin/metrics` + health endpoints are the scrape targets. Thresholds are
documented here as the agreed starting values from measured baselines,
to be tuned after first production week.
