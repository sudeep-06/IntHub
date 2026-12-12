# P5 — SaaS Operational Readiness Report

## Onboarding journeys (verified in code + tests)

**Candidate**: register → verification email (mock/unconfigured/live-Resend
pending credentials) → profile completion tracking → skills → education/
experience/certifications → photo → resume text+files → public job search
(FTS/filters/sort) → job detail → save → apply (idempotent, resume-selectable)
→ tracker with history → withdraw → notifications (in-app + email when live).
All steps exercised by API suites; frontend pages wired (P2/P4).

**Recruiter**: register (recruiter role) → company create (owner) → logo/HQ/
industry → verification request → admin decision → invitations (email +
token fallback) → membership roles → job draft→publish lifecycle →
applicant pipeline (stage moves, internal notes, resume downloads) →
notifications. **Admin**: user suspend/role, company verification queue,
job moderation, audit log, integrations health, failed-job retry.

**Notification preferences**: alerts toggle + match threshold + role/work-mode
preferences exist (`/settings`, AlertsPage wired to `updateSettings`).
Granular per-event email opt-outs are **not** implemented (gap noted below).

**Account lifecycle**: self-serve data export (JSON download), soft-delete
account with typed confirmation (PrivacyPage), session revocation on
delete/suspend/reset, disabled-account login rejection.

## Privacy / retention / consent review (launch-market notes)

- Data stored: account, profile, resumes (private storage), applications,
  notifications, audit logs. **No data-sale/analytics trackers**; CSP blocks
  third-party origins from the app.
- lawfulness basis (GDPR-style): account contract + consent for emails
  (verification/reset are transactional; marketing email does not exist).
- Rights implemented: access (export), erasure (soft-delete; hard purge is
  an ops procedure — recommend 30-day purge job for soft-deleted rows +
  storage objects, not yet implemented), portability (export JSON).
- Retention recommendations (not yet automated — documented gap):
  soft-deleted accounts purge ≤30d; notifications prunable at 12mo;
  audit logs retain ≥1y; backups retention via `RETENTION_DAYS` (30d default).
  A consent/cookie notice and DPA are legal artifacts outside codebase scope.
- Candidate contact details gated by application relationship (P2 privacy
  visibility) — recruiters cannot harvest profiles.

## Operational readiness gaps

1. Live email/SPF/DKIM/DMARC unverified (B1) — transactional mail
   (verification/reset) depends on it for real users.
2. No granular notification preferences (per-event email opt-out).
3. No automated soft-delete purge / retention jobs.
4. Multi-instance rate limiting needs Redis (seams ready since P1).
5. Verified-company badge depends on manual admin review (by design).
