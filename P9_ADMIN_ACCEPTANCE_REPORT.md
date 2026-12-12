# P9 — Admin Acceptance Report

Evidence: saved-admin, rbac-isolation, metrics suites + staging smoke RBAC
probes. Admin credentials were not printed or exercised from the shell in P9;
coverage is via suites that seed admin users directly in the test DB and via
live 403 probes against staging.

| Capability | Result | Evidence |
| --- | --- | --- |
| Admin authentication | PASS | auth suite (admin login, session); staging env-seeded admin only |
| No self-registered admins | PASS | registration ignores/escalates-refuses admin role (rbac suite); admin created only via seed/env |
| Company verification queue | PASS | company-recruiter + saved-admin suites (list pending, verify, reject) |
| Job moderation | PASS | admin moderation endpoints in suites (hide/remove) |
| User suspension/restoration | PASS | saved-admin/rbac suites; suspended user sessions denied |
| Audit logs | PASS | admin audit-log suite entries for sensitive operations |
| Metrics endpoint | PASS | `/admin/metrics` admin-only (401/403 for others, metrics suite) |
| Access boundaries | PASS | staging smoke: candidate → `/admin/integrations/health` = **403** live |

Boundary rule verified: non-admin tokens receive 403 (authenticated) / 401
(anonymous) on every `/admin/*` route exercised; no admin capability is
reachable from candidate or recruiter sessions. No defects found.
