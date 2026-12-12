# P8 — Reliability Report

## Race defect found & fixed (P8)

Concurrent stage transitions could both validate against a stale read and
both succeed, corrupting timeline semantics (two transitions from the same
predecessor, final stage from the last writer). Fix: the transition
transaction now locks the application row (`SELECT … FOR UPDATE`) and
re-validates the expected predecessor stage inside the transaction
(optimistic concurrency → 409 for the loser). Timeline ordering was also
nondeterministic on timestamp ties → migration 0007 adds a monotonic
identity `seq`; history is ordered by it. Concurrency suite passes 3×
consecutively with chain-consistency assertions.

## Re-validated guarantees (suites green)

- Duplicate application prevention (unique partial index + idempotency keys,
  parallel-apply test), transaction boundaries (create+history atomic),
  referential integrity (FK suite in migrations test).
- Worker retry/backoff/dead-letter + stale reclaim (P4/P6 suites); duplicate
  job execution is idempotent at every handler (upserts, dedupe keys,
  skip-if-sent).
- DB outage: readiness 503 honestly, same-process recovery (P3/P6.1 drills);
  storage outage: honest 500s, no partial rows (reliability suite);
  email outage: deliveries fail/dead-letter, never fake-sent (suites).
- Backup/restore drills current (P6.2 staging, P6.6 prodlocal); migrations
  forward-only with rollback-on-failure proven (P6.1 test).

## Remaining risks

Score-path window is bounded at 500 SQL-ordered candidates (documented;
exact scoring inside window); FTS relevance sorts the match set (fine to
~200k by extrapolation, materialized rank is the next lever); single-instance
rate limiting (Redis seam ready).
