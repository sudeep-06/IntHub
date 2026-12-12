# P6.5 — External Integrations Report

Re-assessed P6.4 blockers against live credential availability (presence-only
checks; no values printed). **No new credentials appeared in P6.5.**

| Integration | Classification | Evidence |
| --- | --- | --- |
| Resend | **BLOCKED** | `RESEND_API_KEY` unset (shell + staging env). Real-API 401 probe (P6.3) proves connectivity/auth enforcement; adapter + ledger + retry/idempotency fully tested via mock/stubs. Live delivery, domain SPF/DKIM/DMARC verification: not executed. |
| AWS S3 | **BLOCKED** | No AWS credentials/account. Identical SDK path live-verified against MinIO staging (upload/presign/403s/expired-presign) in P6.1–P6.4. |
| GitHub Actions (current workflows) | **BLOCKED** | `gh` authenticated, but push remains unauthorized (standing rule); HEAD is still `b55a12c`, current workflows uncommitted. Remote legacy CI on old commit is green (verified P6.4). SHA-pinned + least-privilege ready to run on first authorized push. |
| jsdom DOM suite | **BLOCKED** | P5 root-cause stands (duplicate-React under Vitest 2/3 with jsdom 31; css-color load failure on 25/26). Node-env web suites pass (23/23). Next step: happy-dom or Vitest browser mode. |
| MinIO (local S3-compatible) | **VERIFIED LIVE** | Staging bucket round-trips + failure modes (P6.1–P6.5). |
| Remotive/Arbeitnow ingestion | **VERIFIED LIVE** | Server-side fetch/upsert repeatedly executed (314 jobs ingested during P6.2 smoke; staging at 398 jobs). |

## Exact activation steps (unchanged from P6.3/P6.4 checklists)

1. Resend: account → domain DNS (SPF/DKIM/DMARC per dashboard) →
   `RESEND_API_KEY`/`EMAIL_FROM`/`EMAIL_PROVIDER=resend` → gated live test →
   register/verify + reset round-trips with `provider='resend'`, `sent` rows.
2. AWS: private bucket (Block Public Access) + least-privilege IAM
   (Put/Get/Delete on bucket prefix, ListBucket) → env credentials →
   gated live S3 suite against AWS → staging storage switch (env-only).
3. GitHub: explicit push authorization → push verification branch/PR →
   watch CI (typecheck/lint/test-PG/docker/build) green → merge decision.
4. jsdom: happy-dom swap or browser-mode experiment; unskip suite only when green.
