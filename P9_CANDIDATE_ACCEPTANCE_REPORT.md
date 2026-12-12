# P9 — Candidate Acceptance Report

Evidence: API suites (candidate-domain, auth, email-auth, saved-admin, security)
125 passed / 2 live-gated skipped, plus live staging E2E this phase.

| Journey step | Result | Evidence |
| --- | --- | --- |
| Registration & auth | PASS | staging E2E register 201; auth suite (login/logout/session revocation) |
| Profile create/edit | PASS | staging smoke + E2E `PUT /candidates/me` 200 persisted |
| Resume upload/replace/delete | PASS | smoke upload 201 to MinIO S3, download-token issued; storage suite |
| Skills/education/experience | PASS | candidate-domain suite; E2E skill add 201 |
| Job discovery & filtering | PASS | FTS + filters suites (search-p7, job-lifecycle-search); E2E FTS hit |
| Job details | PASS | public detail route + context links (P7 suite) |
| Saved jobs | PASS | smoke save/list; concurrency parallel-save test |
| Saved searches | PASS | E2E create 201; cross-user delete 404 (suite) |
| Applications | PASS | E2E apply 201, duplicate returns same id |
| Application tracking | PASS | timeline endpoint, chain length 6 after full lifecycle |
| Notifications | PASS | worker-delivered `application.status_changed` polled live on staging |
| Privacy & deletion | PASS | candidate-domain + security suites (visibility gates, account deletion) |

No candidate-journey defects found in P9. Email verification/reset flows are
verified against mock/stub adapters (live Resend BLOCKED — see readiness report).
