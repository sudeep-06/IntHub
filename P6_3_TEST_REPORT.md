# P6.3 — Test Report

## Automated regression (executed)

| Suite | Result |
| --- | --- |
| TypeScript (6 projects) | ✅ |
| ESLint (api+web) | ✅ |
| API tests | ✅ **104 passed, 2 skipped** (live Resend/S3 gated) — incl. new provider-timeout test |
| Web tests (node env) | ✅ 23/23 |
| matching-engine | ✅ 3/3 |
| Production build | ✅ |
| Dependency audit | ✅ No known vulnerabilities |

## Live failure-path executions (real endpoints, no credentials needed)

| Scenario | Evidence | Result |
| --- | --- | --- |
| Resend invalid key vs real API | `POST api.resend.com/emails` fake key → **401** `API key is invalid` | ✅ connectivity + auth enforcement proven; nothing sent |
| Resend provider timeout (stub) | fetch rejects TimeoutError → `send` throws | ✅ new unit test |
| S3 wrong credentials (MinIO live) | `InvalidAccessKeyId` 403 surfaced | ✅ |
| S3 missing bucket (MinIO live) | `NoSuchBucket` 404 surfaced | ✅ |
| S3 expired presigned URL (MinIO live) | fetch after expiry → **403** | ✅ |
| S3 endpoint unavailable | `ECONNREFUSED` surfaced as error | ✅ |
| Worker restart during delivery (staging) | register while worker stopped → delivery `queued`; worker start → `sent` attempts=1, once | ✅ live on staging stack |
| Duplicate delivery attempt | skip-if-sent (suite) | ✅ exactly one provider send |
| DB unavailable (staging) | readiness 503, recovery 200, same API process | ✅ (P6.1/P6.2 drills intact) |

## Classified separately (mock vs live)

- **Mock/fake-verified**: Resend contract (stubbed fetch), S3 client logic
  (fake client), email ledger lifecycle, queue retries/dead-letter.
- **Live-verified**: MinIO S3 round-trips + failure modes (above), real
  Resend API rejection behavior (401), staging stack flows.
- **UNVERIFIED/BLOCKED**: live Resend delivery (no credentials/domain),
  AWS S3 (no account), GitHub Actions execution of current workflows
  (push prohibited; remote legacy CI green on old code — see GH report).

## Staging preservation

Persistent staging stack (P6.2) remained running and healthy throughout;
P6.3 tests used unique accounts/objects and an isolated `p63/probe.txt` key.
Nothing was deleted except the P6.1-era test artifacts already cleaned then.

## Final verdict

**READY WITH LIMITATIONS** — every integration that can be verified without
credentials was verified live (MinIO failure modes, real Resend API
rejection, worker-restart delivery, staging preservation); Resend delivery,
AWS S3, and GitHub Actions execution are explicitly BLOCKED on credentials/
push authorization with exact closing evidence documented per report.
