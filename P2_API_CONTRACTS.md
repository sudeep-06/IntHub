# P2 — API Contracts (delta over P1)

Base `/api/v1` (legacy `/api` alias retained). Conventions unchanged from
`docs/API_CONTRACTS.md` (envelopes, `meta` pagination, error codes).
This file records P2 additions/changes; the P1 document remains the base.

## Candidates

- `GET /candidates/me` → `{ user }` incl. P2 fields + `profileCompletion`.
- `PUT /candidates/me` accepts additionally: `phone`, `designation`, `summary`, `expectedSalary`, `noticePeriod`, `experienceYears`, `profileVisibility` (public|companies_only|private). Legacy `PUT /profile` still accepted (subset).
- `POST /candidates/me/photo` (multipart `file`, JPEG/PNG/WebP ≤2MB) → `{ user }`.
- `GET /candidates/:userId/photo` → image bytes, authorized exactly like the profile (owner/admin/related recruiter/visibility rules).
- `GET|POST /candidates/me/education`, `PATCH|DELETE /candidates/me/education/:id`
- `GET|POST /candidates/me/experience`, `PATCH|DELETE /candidates/me/experience/:id`
- `GET|POST /candidates/me/certifications`, `DELETE /candidates/me/certifications/:id`
- `GET /candidates/:userId` now also returns `designation`, `expectedSalary`/`noticePeriod`/`phone` (contact-gated), `hasPhoto`, `education[]`, `experience[]`, `certifications[]`. Visibility enforced server-side (private → 403; public → summary without contact).

## Companies & recruiters

- Company JSON adds `headquarters`, `verificationStatus`, `hasLogo`.
- `POST /companies/:id/logo` (multipart, ≤1MB image) · `GET /companies/:id/logo` (authenticated image bytes)
- `POST /companies/:id/verification-request` (owner/admin member) → status `pending`
- `GET /companies/:id/members` (members only)
- `POST /companies/:id/invitations {email, role}` → `{ invitation, inviteToken }` (token returned to inviter until email delivery exists; 7-day expiry, hashed at rest)
- `GET /companies/:id/invitations`, `DELETE /companies/:id/invitations/:invitationId`
- `POST /companies/invitations/accept {token}` (authenticated; email must match invitation)

## Jobs

- Job JSON adds: `workplaceType`, `department`, `salaryMin/Max/Currency`, `experienceMin/MaxYears`, `responsibilities`, `qualifications`, `benefits`, `educationRequirement`, `applicationDeadline`, `vacancyCount`, `status`.
- `GET /jobs` params added: `workplace=remote|hybrid|onsite`, `employmentType`, `industry`, `salaryMin`, `salaryMax`, `experienceMin`, `experienceMax`, `postedDays`, `skills` (comma list, case-insensitive tag match), `sort=relevant|newest|salary_asc|salary_desc`, `page`, `limit`. Public feed = effectively-published only (status + deadline/expiry). Ordering is deterministic (tie-break posted_at, id); relevance = FTS ts_rank with query, skill-score ordering over a bounded SQL-filtered set without query.
- `GET /jobs/:id` — published visible to all; drafts/paused/etc. only to company members/admins (others 404).
- `POST /jobs` → **draft** (recruiter/admin member of company). `PATCH /jobs/:id` edit (member).
- Lifecycle: `POST /jobs/:id/publish|pause|reopen|close|archive` (publish/pause/reopen/close require owner/admin/recruiter membership; invalid edges → 409; publish validates title+description+URL and future deadline). Ingested jobs (no company) are admin-managed only.
- `GET /jobs/mine?companyId=&status=` (member list incl. drafts)
- `GET /saved?page&limit` → `{jobs, meta}` (closed jobs retained with status). Save/unsave unchanged (idempotent).

## Applications

- Stages: `applied → under_review → shortlisted → interview → offered → hired`, plus `rejected`, `withdrawn`. Invalid transitions → 400; candidate stage changes → 403 (withdraw is the candidate action).
- `POST /applications {jobId, resumeId?, coverNote?, idempotencyKey?}` or `Idempotency-Key` header. Requires effectively-published job (404 otherwise) and no active duplicate (existing returned, `created:false`); withdrawn prior application → 409. Creation is transactional (application + history seed) and enqueues notifications.
- `POST /applications/:id/withdraw` (candidate owner; from applied/under_review/shortlisted/interview).
- `PATCH /applications/:id` accepts `stage`, `notes`, `coverNote`, `resumeId`, `internalNotes` (recruiter/admin only; stripped from candidate payloads), `note` (history note).
- `GET /applications/:id/timeline` → recorded transitions.
- `GET /recruiters/applications?stage&q&sort=newest|oldest` (+candidate name/email).
- Notifications on submit/stage-change are created by the worker from queued `application.notification` jobs (dedupe-keyed), with parallel `email.send` jobs (pending/unavailable until a provider is configured).

## Resumes

- `POST /resumes/file` (multipart; canonical upload) — legacy `POST /resumes/:id/file` retained.
- `POST /resumes/:id/download-token` (owner/admin/related recruiter) → `{url, expiresAt, token}` (5-min HMAC-signed).
- `GET /resumes/:id/file` — session-authorized (owner/admin/related recruiter) **or** valid `?token=` signed link. Binaries never stored in PostgreSQL.

## Admin

- `GET /admin/companies?verificationStatus=` · `PATCH /admin/companies/:id/verification {status, note}` — company members are refused even if platform admins (no self-approval).
- `GET /admin/jobs?status&q` · `PATCH /admin/jobs/:id/moderate {action: archive|close|publish|pause}`
- `GET /admin/audit-logs?page&limit`
- All admin mutations + verification decisions + job lifecycle events + download-token issuance write `audit_logs` rows.

## Background jobs (worker types)

`jobs.ingest` · `jobs.expire` (sweep + expiring/expired notifications) ·
`resume.process` · `application.notification` (types: application.submitted,
application.status_changed, job.published, job.expiring_soon, job.expired) ·
`email.send` (honest `email_provider_not_configured` failure until SMTP exists).
