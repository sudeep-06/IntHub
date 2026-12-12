# P6.4 — AWS S3 Activation Report

**Status: BLOCKED for live AWS — no credentials/account available.**
**S3-compatible path live-verified against MinIO (staging) in P6.1–P6.4.**

## Availability evidence

- `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`/`AWS_SESSION_TOKEN`/`AWS_PROFILE`: all unset.
- No `~/.aws/credentials`. Staging storage is MinIO (`inthub-staging` bucket) via the same SDK path.

## Verified live (MinIO staging, this phase re-confirmed)

- Upload via API resume flow → object stored (presigned fetch returned exact bytes).
- Presigned URL issuance post-authorization; expired URL (1s TTL swept past) → 403.
- Anonymous object GET → 403 (private bucket).
- Wrong credentials → `InvalidAccessKeyId` 403; missing bucket → `NoSuchBucket`;
  dead endpoint → `ECONNREFUSED` — all surfaced as errors, no false success.
- Object deletion exercised (S3Mock live suite P4 + delete path); no staging
  objects were migrated or deleted in P6.4 (probes used `p63/probe.txt` keys).

## Exact provisioning checklist (closes the blocker)

1. AWS account + region selection; create **private** bucket
   (Block Public Access: all four settings ON), versioning optional,
   default encryption SSE-S3/KMS per policy.
2. Create least-privilege IAM principal (user or role) with only:
   `s3:ListBucket` on `arn:aws:s3:::inthub-staging` (HeadBucket health) and
   `s3:PutObject/GetObject/DeleteObject` on `arn:aws:s3:::inthub-staging/*`.
   No `s3:*`, no `iam:*`, no console/admin scopes.
3. Inject credentials via the standard AWS env chain on the host
   (`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` in the gitignored env file
   or instance role) — never in source or frontend.
4. Set `S3_BUCKET`, `S3_REGION`, unset `S3_ENDPOINT`; restart api/worker.
5. Evidence to capture: gated live suite pointed at AWS
   (`S3_TEST_*` = bucket/region/keys) green; one staging resume
   upload→presign→fetch→delete round-trip; unauthenticated GET denied;
   integrations health `storage.kind=s3, reachable=true`.

Local MinIO remains the default dev/test backend (`docker-compose.staging.yml`);
switching is env-only (`S3_BUCKET`/`S3_ENDPOINT`/credentials), no code change.
