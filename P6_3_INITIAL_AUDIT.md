# P6.3 Initial Audit (verified 2026-12-11)

## Credential & access availability (presence-checked, values never printed)

| Integration | Credentials present? | Evidence |
| --- | --- | --- |
| Resend | ❌ No | `RESEND_API_KEY` unset in shell env and in `.env.staging`; no `.env` with a key |
| AWS S3 | ❌ No | `AWS_ACCESS_KEY_ID/SECRET/SESSION` unset; no `~/.aws/credentials` file |
| GitHub | ⚠️ Authenticated, push-prohibited | `gh auth status`: logged in as `sudeep-06` (scopes include `workflow`); execution rules forbid committing/pushing, and all P1–P6 work is uncommitted local state (HEAD = `b55a12c`), so remote workflows cannot be triggered without violating instructions |
| MinIO (local) | ✅ Staging stack credentials in gitignored `.env.staging` | staging stack running (api/worker/postgres/minio/proxy healthy) |

## Existing implementations (verified, not rebuilt)

- **Resend adapter** (`infra/email.ts`): fetch-based provider, Bearer auth,
  `Idempotency-Key` header, 15s timeout, throws on non-2xx/missing id.
  Selection: auto→Resend if key, mock in dev, unconfigured (honest throw) in
  production-like envs. Delivery ledger + worker handler from P4.
- **S3 abstraction** (`infra/storage.ts`): local FS + S3-compatible
  (SDK v3, presigned URLs, HeadBucket ping); factory by `S3_BUCKET`.
  Verified live vs S3Mock (P4) and MinIO staging (P6.1/P6.2).
- **GitHub workflows**: `ci.yml` (typecheck/lint/test-with-PG/docker/build)
  and `deploy.yml` (manual, environment-gated). Pinning today is by major
  version tag (`@v4`, `@v6`, `@v1`, `@v3`); `ci.yml` lacks an explicit
  top-level `permissions:` block (deploy.yml has contents:read+packages:write).
- **Staging**: persistent stack from P6.2 still running (verified healthy at
  audit time; readiness 200, jobs=315). P6.3 preserves it — all live tests
  use unique accounts/objects and isolated targets.

## Blockers (exact)

1. RESEND_API_KEY + verified sending domain: absent → live Resend BLOCKED.
2. AWS account/bucket/IAM credentials: absent → live AWS BLOCKED (MinIO path verified).
3. GitHub Actions execution: requires pushing the workflow files to the
   default branch (or an existing remote workflow) — prohibited by P6.3
   execution rules ("Do not commit or push without instruction") → BLOCKED
   for actual execution; local equivalence + remote state inspection instead.

## P6.3 execution plan

Failure-path verification that needs no credentials (invalid Resend key
against the real API → 401; provider timeout; S3 access-denied/wrong-secret,
bucket-unavailable, expired presign against MinIO; worker restart during
queued delivery on staging; duplicate-delivery prevention), GitHub remote
state inspection (read-only), action SHA-pinning + least-privilege
permissions hardening, full regression, and honest classification of every
live integration in the deliverables.
