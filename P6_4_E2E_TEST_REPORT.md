# P6.4 — End-to-End SaaS Validation Report

Executed against the **running persistent staging stack** (`inthub-staging`,
direct API :4000; HTTPS proxy verified separately) with unique per-run
accounts. Script: `/tmp` staging smoke extended (`p64-e2e.mjs`, retained
logic in this report). **29/29 checks PASS** on final run (first run exposed
a script bug — skipped the `under_review` step — which the API correctly
rejected; sequence fixed and re-run green, demonstrating transition enforcement).

## Candidate journey ✅
Register → starts unverified → queued verification email issued (mock) →
token extracted from queued job payload → `verify-email` → `emailVerified=true`
→ profile update (completion 40%) → resume upload to MinIO S3 → saved jobs →
apply with resume → timeline (4 entries) → notifications.

## Recruiter journey ✅
Register (recruiter role enforced) → company create → verification requested
(`pending`) → job draft → publish → public discovery with FTS+workplace+salary
filters → applicant pipeline filter → under_review → shortlisted → interview
(+ internal note stored) → presigned resume download issued for applicant resume.

## Admin journey ✅
Register via `ADMIN_EMAILS` → role=admin → company verification decided
(`verified`) → user suspension → suspended session rejected (401) and login
rejected (401) → audit log contains `company.verification_verified` →
integrations health sane (`s3`, reachable, mock email).

## Permission/isolation spot checks within E2E ✅
Candidate view excludes internal notes; candidate cannot be verified admin
without ADMIN_EMAILS; suspended candidate fully locked out; recruiter only
sees own-company applicants (pipeline filter by membership).

## Not covered by this E2E (honest)

Browser UI interaction (no browser harness; DOM suite remains jsdom-blocked),
live Resend/AWS (blocked), GitHub CI execution (blocked on push authorization).
API-level flows above are the same endpoints the UI calls.
