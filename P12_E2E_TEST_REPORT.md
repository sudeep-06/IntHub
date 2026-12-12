# P12 E2E Test Report

Evidence classes are kept strictly separate: **local** (test DB suites),
**staging** (deployed stack over HTTPS/browser), **production** (does not
exist — nothing below is production evidence).

## Executed in P12

| Suite | Class | Result |
| --- | --- | --- |
| TypeScript (6 packages) | local | PASS |
| API tests (21 files) | local | **126 passed / 2 skipped** (live Resend/S3-gated — skipped, never counted as passed) |
| Web unit tests | local | 23/23 PASS |
| Matching-engine tests | local | 6/6 PASS |
| Browser E2E (Playwright desktop+mobile) | staging | **12/12 PASS**, zero console errors on jobs flows |
| Staging HTTP smoke (19 checks) | staging | **ALL PASS** |
| Backup → isolated restore drill | staging→isolated DB | PASS (~1s, counts match live: 754/41/13) |
| Security headers probe | staging | PASS (shell CSP `connect-src 'self'`, HSTS) |

## Marketplace lifecycle (carried P9 live evidence, re-green suites in P12)

applied→under_review→shortlisted→interview→offered→hired driven live on
staging in P9 (25/25), including invalid-transition 400s, candidate 403 on
recruiter stages, internal-notes privacy, duplicate-apply idempotence, and
worker notification delivery. P12 suites covering the same paths are green.

## Not executed (production class — BLOCKED)

Production smoke, production browser runs, Resend live delivery
(verify/reset/notification), AWS object lifecycle, GitHub Actions runs.
These require the five prerequisites; mock/MinIO/staging results are
labeled as such everywhere above and never upgraded to "production".
