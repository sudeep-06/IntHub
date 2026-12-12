# P6.4 Initial Audit (verified 2026-12-11)

## Credential availability (presence-only checks — no values printed)

| Integration | Available? | Evidence |
| --- | --- | --- |
| Resend | ❌ No | `RESEND_API_KEY`/`RESEND_TEST_TO` unset in shell and `.env.staging` (0 matches); no account/domain provisioned on this host |
| AWS S3 | ❌ No | `AWS_ACCESS_KEY_ID/SECRET/PROFILE` unset; no `~/.aws/credentials`; `S3_BUCKET` only set inside staging compose (MinIO) |
| GitHub | ⚠️ Authenticated, push not authorized | `gh` logged in as `sudeep-06` (repo+workflow scopes exist technically), BUT P6.4 constraints state "Do not commit or push unless authorized" and Phase 4 is conditional ("**If** authorized push access exists"). No explicit push authorization was given in this phase's instructions; all P1–P6.3 work remains uncommitted (HEAD `b55a12c`). Decision: **do not push**; document exact requirement. |
| MinIO (local staging) | ✅ | staging stack from P6.2 still running and healthy (api/worker/postgres/minio/proxy up; readiness 200, jobs=315) |

## Baseline (from P6.3, re-verified where exercised in P6.4)

- Adapters complete: Resend (fetch, idempotency header, honest failure),
  S3-compatible storage (presigned, private), delivery ledger, queue hardening.
- Staging: persistent stack healthy at audit time; mock email explicitly configured in `.env.staging` (validator-warned for staging, not silent).
- Tests: API 104 pass / 2 gated skips, web 23, matching 3 (P6.3 run; re-run in P6.4 regression).

## P6.4 execution plan

1. Resend/AWS: exact provisioning checklists + every executable probe
   (real-API 401 already proven P6.3; adapter paths re-verified in regression).
2. GitHub: remote-state inspection (read-only), exact authorization requirement documented.
3. Full E2E SaaS validation against the running staging stack (candidate,
   recruiter, admin journeys incl. company verification, interview stage,
   suspension, audit logs, resume presign fetch via container).
4. Performance measurements on staging (realistic scale) + 20k-row EXPLAIN
   regression on the local cluster.
5. Regression suites + docker health; release checklist with PASS/FAIL/
   BLOCKED/NOT TESTED per item; verdict READY WITH LIMITATIONS unless
   blockers above resolve (they have not).
