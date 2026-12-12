# P6.2 — Staging Smoke Test Report

Executed by `scripts/deploy-staging.sh` stage 13 (`scripts/staging-smoke.mjs`,
unique accounts per run) against the persistent staging stack, plus pipeline
presigned-fetch check. **19/19 PASS + presign fetch PASS.**

| Check | Result |
| --- | --- |
| Readiness (`/health/ready` DB up) | ✅ |
| Candidate registration | ✅ |
| Candidate profile management (PUT /candidates/me) | ✅ headline persisted |
| Resume upload to MinIO S3 | ✅ 201, object stored |
| Download token / presigned URL issued | ✅ URL contains bucket + expiry |
| Presigned fetch (in-container network) | ✅ body `%PDF-1.4 smoke-cv` |
| Recruiter registration (role=recruiter) | ✅ |
| Company creation | ✅ |
| Job draft creation | ✅ status=draft |
| Job publishing | ✅ |
| Public job discovery (FTS by title) | ✅ found published job |
| Save job + saved list | ✅ |
| Apply for job (with resumeId) | ✅ 201 |
| Duplicate application prevented | ✅ same id, created=false |
| Recruiter advances stage | ✅ under_review |
| Application timeline recorded | ✅ 2 entries |
| Worker processing (status notification) | ✅ delivered in-app |
| RBAC: candidate → admin endpoint | ✅ 403 |
| Session revocation (logout → me=null) | ✅ |

Notes: smoke ran against the direct API port (127.0.0.1:4000); the same
readiness endpoint was separately verified through the Caddy HTTPS proxy
(200, HSTS). Ingestion note: first feed access triggered a real provider
refresh (314 additional live jobs ingested into staging — expected server-side
behavior, staging-only data).
