# P5 — External Integration Verification Report

## Resend — **BLOCKED (unverified live)**

- No `RESEND_API_KEY`, sending domain, or test inbox credentials exist in
  this environment (verified: env files contain placeholders only).
- Verified instead: provider contract via stubbed fetch (URL, Bearer auth,
  `Idempotency-Key`, message-id propagation, non-2xx/missing-id → throw),
  delivery ledger lifecycle via mock provider, honest dead-lettering with
  the unconfigured provider.
- Gated live test present: `tests/email-auth.test.ts`
  (`RESEND_API_KEY` + `RESEND_TEST_TO` → real send assertion). Currently skipped.
- **To verify (evidence required to close)**: create Resend account, add
  domain, publish DNS records Resend provides (3 DKIM CNAMEs — typically
  `resend._domainkey`, SPF TXT on the sending subdomain, MX/DMARC per
  Resend dashboard), set `RESEND_API_KEY`/`EMAIL_FROM` (domain-aligned
  sender), `APP_BASE_URL=https://<domain>`, run the gated test + a manual
  verification/reset round-trip, capture delivery `sent` + message id +
  inbox receipt. Bounce handling: Resend webhooks not yet consumed —
  deliveries currently record acceptance, not bounce/complaint state.

## AWS S3 — **PARTIAL (S3-compatible verified, AWS unverified)**

- Verified live against Adobe S3Mock (real HTTP endpoint): put/get/head/
  presign-fetch/delete all pass (`tests/storage-s3.test.ts` live suite).
- MinIO upstream images unavailable here (`minio/minio` + quay.io pull
  denied; bitnamilegacy failed backend init) — S3Mock used, labeled.
- AWS account/bucket unverified: needed evidence = bucket with Block
  Public Access, IAM credentials via env chain, `S3_BUCKET`+`S3_REGION`,
  run the same gated live suite pointed at AWS, confirm presigned URL
  works and unauthenticated GET is denied.
- Signed-URL generation itself is SDK-side and endpoint-agnostic; the
  S3Mock run exercised the identical code path including presign fetch.

## Job providers (Remotive / Arbeitnow)

Server-side ingestion verified live repeatedly since P1 (real fetches,
upserts, ingestion_runs ledger). Attribution + rate-limit policies from
`docs/API_CONTRACTS.md` apply. No credentials exist or are needed.

## Summary

| Integration | Mock/fake verified | Live verified |
| --- | --- | --- |
| Resend email | ✅ (contract + ledger) | ❌ BLOCKED — no credentials |
| AWS S3 | ✅ S3Mock live endpoint | ❌ BLOCKED — no AWS account |
| MinIO | ⚠️ image unpullable here | ❌ (S3Mock substituted) |
| Remotive/Arbeitnow | ✅ real network | ✅ |
