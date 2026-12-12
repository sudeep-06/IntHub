# P9 — Application Lifecycle Report

Live staging E2E (isolated p9-* accounts, test job closed afterwards):
**25/25 checks PASS.**

- Happy path driven end-to-end: applied → under_review → shortlisted →
  interview → offered → hired (each PATCH 200, stage echoed).
- Invalid transitions rejected: `applied → hired` direct jump → **400**;
  withdraw after `hired` → **400**; terminal states have no outgoing edges.
- Duplicate applications prevented: second POST returns 200 with the **same
  application id** (unique partial index + idempotent create); 8-way parallel
  applies collapse to one row (P8 concurrency suite).
- History preserved: candidate timeline has exactly 6 chained entries
  (creation + 5 transitions), ordered by monotonic `seq` (migration 0007).
- Internal notes privacy: `internalNotes` set on the interview transition is
  **absent** from both candidate timeline and candidate application-detail
  payloads (string-absence verified live); suite coverage confirms recruiter
  visibility of own notes.
- Authorization: candidate attempting a recruiter stage → **403**.
- Concurrent transitions: row-lock + optimistic concurrency 409 (P8 fix);
  chain-consistency invariant asserted under racing writes (3 consecutive
  green runs in P8, re-run green in P9 regression).
- Notifications: worker delivered `application.status_changed` for the
  candidate within seconds on staging (polled live).

Lifecycle state machine (enforced in `applications/service.ts`):
applied→{under_review,rejected}; under_review→{shortlisted,interview,rejected};
shortlisted→{interview,rejected}; interview→{offered,rejected};
offered→{hired,rejected}; hired/rejected/withdrawn terminal. Candidates may
withdraw from applied/under_review/shortlisted/interview only.
