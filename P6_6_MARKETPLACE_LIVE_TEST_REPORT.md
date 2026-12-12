# P6.6 — Marketplace Live Test Report (prod-configuration stack)

Environment: `inthub-prodlocal` (NODE_ENV=production semantics,
REQUIRE_EMAIL_VERIFICATION=true, MinIO S3, unconfigured email honesty) —
a production-configuration verification stack on local Docker, **not** a
public production deployment. 22/22 checks PASS.

## Candidate journey
Register → unverified → **login blocked 403** (verification gate) →
verification token extracted from queued job → verified → login OK →
Secure cookie asserted → profile update → resume upload to MinIO →
public discovery → save → apply with resume → stages
applied→under_review→shortlisted→interview (internal note set by recruiter,
hidden from candidate)→offered→hired → timeline length 6 → notifications.

## Recruiter journey
Register → company create → verification requested → job draft → publish →
applicant pipeline filter → stage progression → presigned applicant-resume
download issued (fetched 200 in-container, exact bytes) → withdrawal fan-out
covered by suites.

## Admin journey
Bootstrap via `ADMIN_EMAILS` → company verification decided (`verified`) →
audit log contains `company.verification_verified` → suspension flow covered
by suites + P6.4 live drill (session+login rejection).

## Notes

- Email on this stack is honestly unconfigured: verification delivery row
  recorded `failed/unconfigured` (never fake-sent); the token still traveled
  via the queued job payload for the test harness — in real production this
  step requires Resend (BLOCKED, see activation report).
- All data isolated to prodlocal volumes; stack torn down after evidence
  capture. Persistent staging (P6.2) untouched and still running.
