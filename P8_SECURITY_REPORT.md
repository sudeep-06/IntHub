# P8 — Security Regression Report

No authz/model changes were made in P8 except additive search surfaces.
Re-validation results (full suites green in final regression):

- **Candidate isolation**: profile visibility gates, resume download-token
  authorization (owner/admin/related recruiter), signed-token expiry/tamper
  rejection, internal-notes stripping — all green (security + candidate-domain suites).
- **Recruiter isolation**: company membership required for job/applicant
  access; verification self-approval refused; presigned resume download only
  for own applicants (live-verified P6.4/P6.6).
- **New P8 surfaces**: suggestions expose only published company names/tags
  (no PII); saved searches are owner-scoped with sanitized params (cross-user
  delete → 404, tested); relevance boost treats query text as bound data with
  LIKE escaping (injection probes pass); matching context reads only the
  caller's own profile.
- **Concurrency hardening**: optimistic-concurrency 409 on racing stage
  transitions prevents lost-update integrity issues (no authz change).
- **Carried posture**: CSRF origin guard, CORS allowlist, Secure cookies in
  staging/production, rate limiting, audit logging, dependency audit clean,
  secrets never logged (metrics labels are route patterns only).

No regulatory-compliance claim is made. Residual: jsdom DOM coverage gap
(test risk only, tracked since P5).
