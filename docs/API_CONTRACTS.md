# IntHub — API Contracts (P1)

Version 2.0 · REST/JSON · Base: `/api/v1` (legacy alias: `/api`)

> Provider ingestion contracts (Remotive/Arbeitnow field mapping) are
> unchanged in substance and now execute **server-side** in
> `apps/api/src/modules/jobs/providers.ts`. The browser no longer calls
> providers directly (CSP `connect-src 'self'`).

## 1. Conventions

- **Auth**: session cookie `inthub_session` (HttpOnly). Mutations with an
  `Origin` header must originate from `WEB_ORIGIN` (CSRF defense-in-depth;
  `SameSite=Lax` is primary).
- **Success (single)**: resource object under its legacy key, e.g.
  `{ user }`, `{ job }`, `{ application }`, `{ company }`.
- **Success (list)**: `{ <resource>: [...], meta: { page, limit, total, totalPages } }`.
  Pagination query: `page` (≥1, default 1), `limit` (1–100, default 20;
  jobs feed default handled per-endpoint).
- **Errors**: `{ error: { code, message, details? }, requestId }`.
  Codes: `VALIDATION_FAILED` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403),
  `NOT_FOUND` (404), `CONFLICT` (409), `RATE_LIMITED` (429),
  `UPSTREAM` (502), `INTERNAL` (500).
- **Validation**: Zod schemas per route; unknown query values are rejected
  with `VALIDATION_FAILED` + flattened field details.
- **Rate limiting**: auth endpoints 20/15min per IP (configurable,
  successful requests exempt); API-wide default 300/min.
- **Health**: `GET /health` liveness `{ ok: true }`;
  `GET /health/ready` readiness `{ ok, db, jobs }` (503 when DB is down).

## 2. Endpoints

### Auth
| Method & path | Auth | Body / notes | Success |
| --- | --- | --- | --- |
| `POST /auth/register` | public (rate-limited) | `{ name, email, password ≥8, role? candidate\|recruiter }` — admin never self-registrable; `ADMIN_EMAILS` honored | 201 `{ user }` + cookie |
| `POST /auth/login` | public (rate-limited) | `{ email, password }`; generic failure message | `{ user }` + cookie |
| `POST /auth/logout` | any | revokes current session server-side | `{ ok }` |
| `GET /auth/me` | optional | — | `{ user \| null }` |
| `POST /auth/demo` | public (rate-limited) | only when `ENABLE_DEMO_ACCOUNT=true` + env `DEMO_PASSWORD` | `{ user }` + cookie |
| `DELETE /auth/me` | candidate/recruiter/admin (self) | soft-deletes account, revokes all sessions | `{ ok }` |

`user`: `{ id, email, name, role, headline, location, github, linkedin, website, matchThreshold, roleTypes[], workModes[], alertsEnabled, createdAt }` (legacy shape + `role`).

### Users / settings / export
- `GET /users/me`, `PUT /users/me { name }`
- `PUT /users/me/password { currentPassword, newPassword }` — revokes other sessions
- `PUT /users/me/settings { matchThreshold?, alertsEnabled?, roleTypes?, workModes? }` (legacy: `PUT /settings`)
- `GET /users/me/export` · legacy `GET /export` — own data only

### Candidates & skills
- `GET|PUT /candidates/me` (candidate/admin); legacy `PUT /profile`
- `GET /candidates/:userId` — owner, admin, or related recruiter only (403 otherwise)
- `GET /skills`, `POST /skills { name }`, `DELETE /skills/:id` (owner-scoped; aliases under `/candidates/me/skills`)
- `GET /dashboard`, `GET /analytics` (candidate/admin)

### Companies & recruiters
- `POST /companies` (recruiter/admin), `GET /companies` (mine), `GET /companies/:id` (authenticated), `PATCH /companies/:id` (company owner/admin)
- `POST /companies/:id/members { userId, role }` (company owner/admin)
- `GET|PUT /recruiters/me` (recruiter/admin)
- `GET /recruiters/applications` — applications to my companies
- `GET /recruiters/candidates/:userId` — related applicants only

### Jobs
- `GET /jobs?q&remote=1&employmentType&location&source&companyId&status&minScore&sort(score\|postedAt\|title)&page&limit`
  → `{ jobs, meta, total, skillsUsed }`; scores computed server-side from the caller's skills
- `GET /jobs/:id` → `{ job, saved }`
- `POST /jobs` (recruiter/admin, member of company) — employer-posted job
- `POST /jobs/refresh` (**admin only** — breaking change from P0's open endpoint; ingestion normally runs via worker/`ensureFresh`)
- `POST|DELETE /jobs/:id/save`, `GET /saved`

### Applications
- `GET /applications` (own), `POST /applications { jobId, stage?, resumeId? }` (idempotent per candidate+job), `GET /applications/:id` (owner/related recruiter/admin), `PATCH /applications/:id { stage?, notes?, resumeId? }`, `DELETE /applications/:id` (owner/admin; soft-delete)
- Stages: `saved | applied | interviewing | offer | rejected`

### Resumes & notifications
- `GET|PUT /resume` (legacy text resume), `GET /resumes`, `POST /resumes/:id/file` (multipart `file`, PDF/Word/txt ≤5MB → storage + `resume.process` job), `GET /resumes/:id/file` (owner/admin), `DELETE /resumes/:id`
- `GET /notifications?unread=true`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`

### Admin
- `GET /admin/users?page&limit&role&q`, `PATCH /admin/users/:id { role?, status? }` (last-admin protections), `GET /admin/stats`

## 3. Provider contracts (server-side ingestion)

Unchanged from M0 §2–4: Remotive (no pagination, 24h-delayed feed, salary free-text) and Arbeitnow (paginated 300/page, no salary field, entity-escaped HTML) are fetched by `modules/jobs/providers.ts`, normalized (HTML stripped to text, tags capped), upserted transactionally by stable id (`remotive:<id>` / `arbeitnow:<slug>`), and ledgered in `ingestion_runs`. Attribution links (`url`) are preserved on every job.

---

## P2 addendum (2026-12-11)

Canonical delta: `P2_API_CONTRACTS.md`. Highlights: candidate education/
experience/certifications + photo + privacy visibility; company verification
+ invitations + logo; job lifecycle (draft/published/paused/closed/expired/
archived) with FTS search and salary/experience/workplace/skill filters;
application lifecycle with history, withdraw, internal notes, idempotency;
saved-jobs pagination; signed resume downloads; admin company verification,
job moderation, audit logs.

---

## P4 addendum (2026-12-11)

Canonical delta: `P4_EMAIL_IMPLEMENTATION_REPORT.md`, `P4_NOTIFICATION_REPORT.md`, `P4_BACKGROUND_WORKER_REPORT.md`, `P4_STORAGE_REPORT.md`, `P4_SECURITY_REPORT.md`. Highlights: email verification + password reset tokens; transactional email via provider adapter with delivery tracking; expanded notification events (in-app + email); queue stale-job reclaim + admin failed-job/retry endpoints; S3-compatible storage with presigned downloads; admin integrations health. Migration `0003_integrations.sql`.

---

## P5 addendum (2026-12-11)

Security/performance hardening is contract-neutral except: registration and password-reset now require ≥10-char passwords with a letter and a digit (login unchanged for legacy passwords); oversize uploads return 413; migrations 0004 (salary-sort index) + 0005 (trigger-maintained `tags_lower` + GIN) are additive. See `P5_SECURITY_REPORT.md`, `P5_PERFORMANCE_REPORT.md`, `P5_FINAL_PRODUCTION_READINESS.md`.

---

## P7 addendum (2026-12-11)

Matching v2: deterministic multi-component scores (skills 60 / experience 15 / role 10 / location 10 / salary 5, renormalized over available data) with per-component breakdown (`components`) and employer-declared `requiredSkills`/`preferredSkills` on jobs. Relevance sort = FTS rank + title-phrase boost + small recency term. Feed dedupes cross-source duplicates by ingestion fingerprint. New: `GET /jobs/suggestions`, saved searches (`GET/POST/DELETE /searches`, candidate-owned, params sanitized to filter allowlist). See `P7_SEARCH_IMPLEMENTATION_REPORT.md` / `P7_MATCHING_ENGINE_REPORT.md`.

---

## P8 addendum (2026-12-11)

Contract changes are additive only: job payloads already carry `components`/`fingerprint`/`requiredSkills`/`preferredSkills` (P7); feed `meta.total` now counts deduped results on SQL sorts; racing application stage PATCHes may return **409 Conflict** ("updated concurrently") instead of silently overwriting — clients should refresh and retry. Saved searches and suggestions (P7) unchanged. See `P8_FINAL_REPORT.md`.

---

## P9 addendum (2026-12-11)

No contract changes. Acceptance re-verified every major contract against live
staging (auth, candidates, resumes, jobs, applications incl. lifecycle
transitions/internal-notes privacy, notifications, admin RBAC). Invalid stage
transitions return 400; candidate stage mutation returns 403; duplicate apply
returns 200 with the existing application id. See P9_FINAL_REPORT.md.

---

## P10 addendum (2026-12-11)

No API contract changes. Serving-layer note: HTML shell responses now carry a
browser-viable CSP (`connect-src 'self'`) while /api responses keep
`default-src 'none'`; clients unaffected. Browser acceptance 12/12 against
staging HTTPS. See P10_FINAL_RELEASE_REPORT.md.
