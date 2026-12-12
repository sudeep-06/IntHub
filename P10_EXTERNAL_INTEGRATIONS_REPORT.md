# P10 — External Integrations Report

No credentials or deployment authorization are available in this environment.
Presence was checked without reading/printing values: `RESEND_API_KEY`, AWS
keys and `S3_BUCKET` are absent from the shell env and from `.env.staging`.
Every item below is therefore **BLOCKED** — nothing is reported as delivered
or verified live without provider confirmation.

## Resend — BLOCKED

- Config/code complete (adapter, delivery ledger, retry/backoff, honest
  mock/unconfigured modes — P4/P6.3). Staging runs explicit `mock`.
- Missing: Resend API key; verified sending domain with SPF/DKIM/DMARC;
  `EMAIL_FROM`/`EMAIL_PROVIDER=resend` in production env.
- To unblock: supply credentials + verified domain, then execute the P6.3
  probe matrix (real send, verify/reset round-trip, ledger status transitions
  to provider-confirmed `sent`, failure → retry/dead-letter).

## AWS S3 — BLOCKED

- S3-compatible implementation verified live against MinIO (P6.3 probe
  matrix + P9/P10 smoke uploads, presigned download, expiry 403).
- Missing: AWS account, private bucket, least-privilege IAM user
  (PutObject/GetObject/DeleteObject on the bucket prefix only).
- To unblock: provision the above, set `S3_*` env (endpoint empty for AWS),
  repeat upload/download/delete/presign-expiry/denial probes against AWS.

## GitHub Actions — BLOCKED

- Remote `origin` = github.com/sudeep-06/IntHub; current tree (incl.
  workflows, P8–P10) is **uncommitted** (HEAD `b55a12c`); no push has ever
  been authorized in P1–P10. Remote legacy CI on the old commit is green.
- Missing: explicit authorization to commit + push.
- To unblock: authorize push → confirm CI (typecheck/lint/tests incl.
  PostgreSQL service + Docker build) and manual deploy workflow execute;
  exercise rollback workflow on staging.

No external integration is claimed beyond stub/MinIO verification.
