# P11 — Integration Test Report

Principle enforced: **mock/stub results are never reported as live provider
success.** "Live" below means a real deployed staging stack over HTTP or a
real browser; provider-live (Resend/AWS/GitHub) tests did not run — no
credentials exist.

## Executed in P11 (all actual runs)

| Area | Result | Evidence |
| --- | --- | --- |
| Full local regression | PASS | typecheck 6/6; API 126 passed/2 skipped (live-gated); web 23/23; matching 6/6 |
| Browser E2E (desktop+mobile) | PASS 12/12 | Playwright vs staging HTTPS; zero console errors on jobs flows |
| Staging smoke | PASS 19/19 | `staging-smoke.mjs`: register→profile→resume→publish→apply→notify→403→logout |
| Candidate registration/verification | PASS (mock email) | ledger-backed mock delivery; **live Resend = BLOCKED** |
| Recruiter registration/company | PASS | suites + smoke/company E2E (P9) |
| Job publication & discovery | PASS | staging smoke publish + FTS; lifecycle suites |
| Search/filter/matching | PASS | search-p7 + matching suites; 20k-row benchmarks (P8) |
| Application + tracking + transitions | PASS | P9 live lifecycle to HIRED (25/25); suites re-green |
| Resume upload/private download | PASS (MinIO) | smoke upload 201 + presigned URL; **AWS = BLOCKED** |
| Email notifications | PASS (in-app + mock ledger) | worker-delivered notifications observed live on staging |
| Admin verification/moderation | PASS (suites) | rbac/saved-admin suites; live 403 probes |
| Session revocation | PASS | smoke logout + Playwright cookie-clear expiry |
| Database recovery | PASS | P10 isolated restore; P11 fresh backup catalog-verified (27 TABLE DATA) |

## NOT executed (blocked, explicitly)

- Resend live send/verify/reset/notification delivery — no key/domain.
- AWS S3 upload/download/delete/presign against real AWS — no account.
- GitHub Actions CI/deploy/rollback execution — no push authorization.
- Production smoke tests — no production deployment exists.

Skipped live-gated API tests (2) remain counted as **skipped**, never passed.
