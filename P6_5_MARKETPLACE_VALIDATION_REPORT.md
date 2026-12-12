# P6.5 — Marketplace Operational Validation

Executed live against the persistent staging stack (unique accounts per run).

## Candidate lifecycle ✅ (29-check E2E + lifecycle extension)

Register → verification email queued (mock) → token verified
(`emailVerified=true`) → profile completion (40% after headline/summary/phone)
→ resume upload to MinIO S3 → public discovery with FTS+workplace+salary
filters → job detail → save → apply with resume → duplicate suppressed →
pipeline applied→under_review→shortlisted→interview→offered→hired →
candidate notifications for every move (5) → timeline length 6 →
saved-jobs list. Terminal-state guard verified (hired→applied rejected 400).

## Recruiter lifecycle ✅

Register (role enforced server-side) → company create → verification
requested (`pending`) → job draft → publish → applicant inbox filtered by
stage → shortlist/interview scheduling stage + internal notes (hidden from
candidate) → presigned applicant-resume download issued → candidate
withdrawal fan-out (P4 suite).

## Admin lifecycle ✅

`ADMIN_EMAILS` promotion → company verification decision (`verified`) →
user suspension → suspended session rejected (401) + login rejected (401) →
audit log contains `company.verification_verified` → integrations health
sane (`storage.kind=s3, reachable=true`).

## Tenant isolation spot-checks ✅

Candidate↔candidate profile/resume IDOR 403s, unrelated-recruiter resume
403 vs related-recruiter 200, candidate internal-notes write 403,
non-member logo upload 403, admin endpoints 401/403 — all in the automated
security/RBAC suites (green in final regression) plus live E2E assertions.

## Gaps

Browser UI interaction not driven (no browser harness; jsdom suite blocked);
email channel is mock-labeled on staging (live Resend blocked — see
external integrations report); interview *scheduling* is stage+notes only
(no calendar/invite generation — documented P2 scope).
