# P2 — Security Report

## Isolation & authorization (all server-side, every handler)

- **Candidates**: profile/education/experience/certifications/photo/resumes/
  applications are owner-scoped. `GET /candidates/:userId` enforces
  visibility: private → 403 for everyone but owner/admin; public → summary
  without email/phone; companies_only → recruiters only, contact fields only
  when the candidate applied to that recruiter's company. Verified in
  `tests/candidate-domain.test.ts` + `tests/rbac-isolation.test.ts`.
- **Recruiters**: company data requires membership (management requires
  owner/admin membership role); job lifecycle publish/pause/close requires
  owner/admin/recruiter membership; applicants visible only for member
  companies; internal notes never serialized to candidates (tested).
- **Company verification**: members (including member-admins) cannot decide
  their own verification — `AdminService.setCompanyVerification` refuses
  any actor with a membership row (tested at role layer; membership guard
  unit-covered by code path + admin endpoint tests).
- **Admin**: companies/jobs/audit endpoints require platform admin;
  moderation + verification + user-access changes are audit-logged;
  last-admin/self-demotion/self-disable guards retained from P1.
- **Suspended users**: `attachUser` rejects disabled/deleted accounts on
  every request; login also rejects disabled (tested: existing session → 401).

## Files

- Resume binaries live in object storage only (local FS impl behind
  `ObjectStorage`), never PostgreSQL. Uploads: MIME allowlist
  (PDF/Word/txt), 5MB cap (multer + service check). Photos/logos: image
  MIME allowlists, 2MB/1MB caps.
- Downloads: owner/admin/related-recruiter session, **or** 5-minute
  HMAC-SHA256 signed token bound to the resume id (`AUTH_SECRET`, required
  ≥32 chars in production — fail-fast at startup). Token issuance is
  audit-logged. Responses carry `Cache-Control: private, no-store`.
- Storage keys are server-generated (`resumes/<userId>/<uuid>.<ext>`);
  user filenames never become paths (traversal-safe `safeKey`).

## Platform

Unchanged from P1 and re-verified: helmet, CORS-to-`WEB_ORIGIN`, mutation
Origin guard (CSRF defense-in-depth for cookie auth), auth/API rate limits,
256kb JSON cap, Zod validation on every route, parameterized Drizzle/SQL
(no string-interpolated queries; FTS/skill filters use bound parameters),
standardized error envelope without stack leakage, redacted structured logs,
`Secure` cookies in production. New `AUTH_SECRET` requirement is enforced
by `requireDatabaseUrl()` startup validation in production.

## Data exposure review

- `internal_notes` stripped for candidate viewers in `applicationToJson`.
- Candidate email/phone gated by relation/visibility in
  `getCandidateForActor`; photo endpoint reuses the same gate.
- Public job feed exposes only effectively-published jobs; drafts 404.
- No session tokens, password hashes, or admin-only fields in any payload
  (publicUser projection retained).
- Invitation tokens: hashed at rest; raw token returned only to the
  inviting owner at creation (documented until email delivery exists).

## Residual risks / notes

- Invite-token return-to-inviter is a transitional delivery mechanism;
  move to emailed links when the email provider lands (P3).
- In-memory rate limiting/cache remain single-instance (Redis seams ready).
- Signed download tokens are bearer-style for 5 minutes by design; keep
  `AUTH_SECRET` rotation in the ops runbook.
