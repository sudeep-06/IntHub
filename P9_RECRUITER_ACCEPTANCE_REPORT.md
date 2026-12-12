# P9 — Recruiter Acceptance Report

Evidence: company-recruiter, rbac-isolation, marketplace-flow suites + live
staging E2E this phase (clearly-identified `P9 Acceptance Co` test resource).

| Step | Result | Evidence |
| --- | --- | --- |
| Recruiter registration | PASS | staging E2E role=recruiter 201 |
| Company creation | PASS | E2E company 201; membership created for owner |
| Company verification | PASS | admin queue suite (verify/reject); self-approval refused (rbac suite) |
| Team invitations & membership | PASS | company-recruiter suite (invite/accept/member roles) |
| Recruiter permissions | PASS | cross-company isolation tests green; candidate stage-set attempt → 403 |
| Job create/edit | PASS | draft create 201; edit covered in lifecycle suite |
| Publish / pause / close | PASS | publish 200 E2E; close 200 E2E and job exits public search |
| Applicant management | PASS | applications list/detail suites; presigned resume download for own applicants (P6.4/P6.6 live) |
| Status transitions | PASS | full chain driven live (see lifecycle report) |
| Interview & offer workflow | PASS | `interview` → `offered` → `hired` transitions accepted live |
| Recruiter notifications | PASS | worker/notification suites; staging smoke delivery checks |

Company ownership: job/applicant access requires company membership; a
recruiter of company A cannot read or mutate company B resources (suite-proven).
No recruiter-journey defects found. The E2E test job was closed after use and
no longer appears in public search.
