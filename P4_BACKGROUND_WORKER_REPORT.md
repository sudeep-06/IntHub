# P4 — Background Worker Report

## Queue hardening implemented (on the P1/P2 PostgreSQL queue)

| Capability | Implementation | Evidence |
| --- | --- | --- |
| Retry + exponential backoff | `PgQueue.fail`: 1s·2^attempts capped 60s, `maxAttempts` per job (default 3, email 3) | worker tests (memory + PG) |
| Idempotency | `idempotency_key` UNIQUE + `onConflictDoNothing` re-enqueue returns existing job; email deliveries additionally dedupe at the provider boundary (skip-if-sent + Resend header) | dedupe tests (notification + email) |
| Job locking | `FOR UPDATE SKIP LOCKED` claim; safe multi-replica workers | P1 design retained |
| **Recovery after worker crash** | `reclaimStale()`: `processing` rows older than 5 min (by `updated_at`) return to `pending`; runs on every claim and is logged | reclaim test: stranded job reclaimed, attempts increment |
| Dead-letter handling | Exhausted jobs → `status=failed` with `last_error`; email deliveries → `status=dead` | observability + worker tests |
| Failed-job visibility | `GET /admin/background-jobs?status=failed` (payloads excluded — may contain tokens), `GET /admin/integrations/health` queue counts | admin endpoint tests |
| Manual retry | `POST /admin/background-jobs/:id/retry` (admin only, failed-only, resets attempts, audit-logged) | retry test: failed → pending(0) |
| Structured execution logs | pino child logger per job: jobId, type, requestId, attempt, durationMs, dead flag | worker logs in container smoke |
| Correlation IDs | `background_jobs.request_id` (migration 0003) propagated enqueue→claim→logs→email deliveries | schema + tests |

## Worker handlers (current)

`jobs.ingest` (provider fetch+upsert) · `jobs.expire` (deadline sweep +
notifications) · `resume.process` (storage-verified) ·
`application.notification` (in-app creation) · `email.send`
(`EmailService.deliver`, provider-confirmed only).

## Operational notes

- Worker remains a separate process/container (`pnpm worker` / compose
  `worker` service with DB-ping healthcheck from P3).
- Stale threshold (5 min) assumes handlers finish within it; long ingests
  (provider fetch ≤15s timeouts) are well under. Jobs exceeding it get
  reclaimed and re-run idempotently — handlers are idempotent by design
  (upserts, dedupe keys, skip-if-sent).
- Duplicate-email guarantee: re-running a completed `email.send` job is a
  no-op (delivery status check before provider call), verified by test.
