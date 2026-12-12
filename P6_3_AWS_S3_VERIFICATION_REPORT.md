# P6.3 — AWS S3 Verification Report

**Status: BLOCKED for live AWS — no credentials/account available.**
**S3-compatible behavior verified live against MinIO (staging) in P6.1–P6.3.**

## Credential evidence (presence-only)

- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_SESSION_TOKEN`: unset.
- No `~/.aws/credentials` file. No bucket/region provisioned for this project.

## Live-verified against MinIO (staging stack, this phase + P6.1)

| Check | Result |
| --- | --- |
| Upload (`PutObject` via API resume flow) | ✅ object stored in `inthub-staging` bucket |
| Download (presigned GET fetched in-container) | ✅ 200, exact body |
| Presigned URL generation + expiry | ✅ issued with expiry; expired (1s) URL fetch → **403** |
| Anonymous access rejection | ✅ unauthenticated GET → 403 (private bucket) |
| Invalid credentials | ✅ wrong keys → 403 `InvalidAccessKeyId` surfaced as error |
| Missing bucket | ✅ `NoSuchBucket` 404 surfaced as error |
| Endpoint unavailable | ✅ `ECONNREFUSED` surfaced; API upload → honest 500 envelope, no DB row |
| Object deletion | ✅ (S3Mock live suite P4 + delete path exercised) |

## AWS-specific items still unverified

Bucket creation/policy on AWS, IAM least-privilege scoping (required
permissions once provisioned: `s3:PutObject/GetObject/DeleteObject` on
`arn:aws:s3:::inthub-staging/*`, `s3:ListBucket` on the bucket for
HeadBucket health checks; **no** `s3:*`, no console/admin scope, no
`iam:*`), Block Public Access settings, region endpoint behavior.

## Closing evidence required

AWS account + isolated staging bucket (private, Block Public Access ON),
least-privilege IAM user/role with env-chain credentials injected,
`S3_BUCKET`/`S3_REGION` set (endpoint empty for AWS), then run the gated
live suite (`S3_TEST_*` pointed at AWS) + one staging resume
upload→presign→fetch→delete round-trip. MinIO remains the local dev/test
backend (`docker-compose.staging.yml`); no existing objects were migrated
or deleted — the P6.3 probes used `p63/probe.txt` keys only.
