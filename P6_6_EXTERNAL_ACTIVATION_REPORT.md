# P6.6 — External Activation Report

## Resend — BLOCKED (no credentials/domain)

- Presence checks: `RESEND_API_KEY` unset everywhere; no verified domain.
- Verified instead: real-API 401 for invalid keys (P6.3 probe, nothing sent);
  adapter/ledger/retry/idempotency fully tested via mock + stubbed fetch;
  staging runs explicit mock (labeled `provider='mock'`), production posture
  (validator: mock forbidden, unconfigured provider dead-letters honestly).
- Activation steps (exact): Resend account → domain DNS (SPF
  `v=spf1 include:amazonses.com ~all`, 3× DKIM CNAMEs `resend._domainkey`,
  MX `feedback-smtp.<region>.amazonses.com`, DMARC TXT starting `p=none`) →
  verify domain in dashboard → set `RESEND_API_KEY`/`EMAIL_FROM`/`EMAIL_PROVIDER=resend`/
  `APP_BASE_URL=https://<domain>` → gated live test → register→verify and
  forgot→reset round-trips with `sent` ledger rows + inbox receipts.

## AWS S3 — BLOCKED (no account/credentials)

- Presence checks: no `AWS_*` env, no `~/.aws/credentials`, no bucket selected.
- Verified instead: identical SDK path live against MinIO (staging + prodlocal):
  upload, presigned fetch (200, exact bytes), anonymous denial (403),
  expired-presign denial (403), wrong-credential/missing-bucket/dead-endpoint
  error surfacing. **No AWS verification is claimed.**
- Activation steps: private bucket (Block Public Access ON, SSE on) +
  least-privilege IAM (`ListBucket` on bucket; `Put/Get/DeleteObject` on
  `bucket/*` only) → env-chain credentials → gated live suite pointed at AWS →
  staging resume round-trip + unauthenticated-denial check.

## GitHub Actions — BLOCKED (push not authorized)

- `gh` authenticated, but execution rules forbid unauthorized push; HEAD is
  still `b55a12c` with all work uncommitted. Remote legacy CI (old commit) is
  green (verified P6.4); current SHA-pinned workflows are ready.
- Activation step: explicit instruction to push a verification branch/PR →
  watch CI (typecheck/lint/PG tests/docker/build) → merge decision.
  No production deploy is triggered by CI (deploy workflow is manual).
