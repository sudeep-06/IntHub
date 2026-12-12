# P4 — Storage Report

## Architecture (unchanged abstraction, new implementation)

`ObjectStorage` (`infra/storage.ts`) now has two implementations selected by
`S3_BUCKET` (env):

- `LocalFsStorage` (default dev): filesystem under `STORAGE_DIR`; downloads
  via API-mediated HMAC signed tokens (P2 mechanism, unchanged).
- `S3Storage` (production): AWS SDK v3 against any S3-compatible endpoint
  (AWS S3, MinIO via `S3_ENDPOINT` + path-style). Private buckets only;
  downloads via **presigned GET URLs** (default 5 min) issued only after
  the same ownership/relation authorization as before. Credentials resolve
  from the standard AWS env chain — never from source.

Interface additions: `kind` discriminator + `presignedGetUrl(key, ttl)`.
Resume download-token issuance branches on kind (S3 → presigned URL,
local → HMAC API URL); photos/logos stream through the API for both backends
(buffered via `get()`), preserving existing authorization routes.

## Security properties

- Private-by-default objects (no ACL/public grants called anywhere).
- Server-generated keys (`resumes/<userId>/<uuid>.<ext>`, `photos/<userId>.<ext>`,
  `company-logos/<id>.<ext>`); user filenames never become paths.
- Upload validation retained: MIME allowlists + size caps (resumes PDF/Word/txt
  ≤5MB; photos JPEG/PNG/WebP ≤2MB; logos ≤1MB incl. SVG).
- Ownership checks before put/download unchanged (P2 tests still pass);
  download-token issuance is audit-logged; response carries `no-store` for
  API-mediated downloads; presigned URLs expire in 5 minutes.

## Verification

- Fake-client unit tests: put/get/head/delete/presign semantics, factory
  selection (local vs S3 by `S3_BUCKET`) ✅
- **Live S3-compatible test ✅**: against a real Adobe S3Mock endpoint
  (MinIO upstream images were not pullable in this environment —
  `minio/minio`/`quay.io` access denied, bitnami legacy failed backend init;
  S3Mock was used and is labeled as such): bucket create, put, get, head,
  presigned GET fetched over HTTP, delete — all passed. The same test is
  gated by `S3_TEST_*` env vars in CI-less environments (skipped otherwise,
  clearly labeled unverified).
- AWS S3 itself: **UNVERIFIED** (no AWS credentials/account here); the SDK
  path is identical for S3/MinIO/S3Mock.
- Regression: local-storage flows (resume upload/download, photo, logo)
  covered by candidate-domain/company suites ✅.
