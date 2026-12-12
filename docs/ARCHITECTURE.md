# IntHub — System Architecture (P1, server-first)

Version 2.0 · Status: implemented (P1)

> **Supersedes** the M0 local-first architecture. The original document is
> preserved verbatim as `ARCHITECTURE.local-first-v1.md`. The decision and
> rationale are recorded in `architecture/ADR-001-server-first-saas.md` and
> `architecture/ADR-002-foundation-choices.md`.

## 1. Shape

IntHub is a **server-first SaaS modular monolith**:

- **PostgreSQL is the authoritative source of truth** for all user-owned data.
- The **Express/TypeScript API owns business logic, authorization, and data
  integrity**. The React frontend is a presentation + caching layer; its
  state is never authoritative.
- **Dexie/IndexedDB is an optional read cache only** (`apps/web/src/lib/offline-cache.ts`):
  job-feed payloads cached on success, served only when the network request
  itself fails, cleared on every mutation, sign-out, and session expiry.
- Job ingestion runs **server-side** (Remotive + Arbeitnow adapters),
  independent of user sessions, through a PostgreSQL-backed background queue.
- One process can serve API + built web app (`apps/api/src/server.ts`);
  in production the API tier is stateless and horizontally scalable.

## 2. Backend modules (`apps/api/src/modules/`)

Each module owns its routes, service (business logic), repository (data
access), and validation schemas. Cross-module access goes through exported
**services**, never another module's repository or raw tables.

| Module | Responsibility | Key routes (under `/api/v1`) |
| --- | --- | --- |
| `auth` | Registration, login, logout, sessions, demo login (env-gated) | `POST /auth/register|login|logout|demo`, `GET /auth/me` |
| `users` | Account view, settings, password change, deletion, export | `/users/me`, `/settings` (legacy), `/export` (legacy) |
| `candidates` | Candidate profile, dashboard, analytics, candidate reads with isolation checks | `/candidates/me`, `/candidates/:userId`, `/dashboard`, `/analytics`, `/profile` (legacy) |
| `skills` | Canonical skill taxonomy + candidate skills | `/skills`, `/candidates/me/skills` |
| `companies` | Companies + memberships (owner/recruiter authorization) | `/companies`, `/companies/:id/members` |
| `recruiters` | Recruiter profile, company application inbox, applicant view | `/recruiters/me`, `/recruiters/applications`, `/recruiters/candidates/:userId` |
| `jobs` | Ingestion providers, employer-posted jobs, feed with server-side scoring, saved jobs | `/jobs`, `/jobs/:id`, `/jobs/:id/save`, `/saved`, `POST /jobs/refresh` (admin) |
| `applications` | Candidate pipeline with snapshot + ownership/recruiter authorization, notifications | `/applications`, `/applications/:id` |
| `resumes` | Text resume (legacy) + file upload via storage abstraction, background processing | `/resume`, `/resumes`, `/resumes/:id/file` |
| `notifications` | In-app notifications (create is internal/service-driven) | `/notifications`, `/notifications/:id/read`, `/notifications/read-all` |
| `admin` | Platform administration: user list, role/status management, stats | `/admin/users`, `/admin/stats` |
| `health` | Liveness + readiness | `/health`, `/health/ready` |

Shared layers: `infra/` (db client/schema/migrator, queue, cache, storage,
logger, worker handlers), `middleware/` (authn/authz, security headers/CORS/
origin guard, rate limiting, request context), `shared/` (error envelope,
HTTP/pagination helpers), `config/env.ts` (env-based configuration).

Matching (`src/matching.ts`) is a pure, database-free scorer used by the jobs
service; `packages/matching-engine` holds the richer explainable engine for
the assessment/verification roadmap. No duplicated scoring logic is
introduced in P1 beyond reusing the existing deterministic scorer.

## 3. Authentication & authorization

- **Session-cookie authentication**: opaque random token, SHA-256 hash stored
  in `sessions`, `HttpOnly; SameSite=Lax` cookie (`Secure` in production),
  30-day lifetime, server-side revocation (logout, password change, account
  deletion).
- Passwords: scrypt (`salt:hash`, Node stdlib) — identical format to the P0
  SQLite store so migrated hashes verify without reset. Constant-time compare.
- **Roles**: `candidate`, `recruiter`, `admin`. Admin is never
  self-registrable — granted via `ADMIN_EMAILS` at registration or by an
  existing admin. Every handler re-checks authorization server-side;
  frontend role checks (route guards, nav) are UX only.
- **Data isolation**: candidates only access their own profile/skills/
  applications/resumes; recruiters only access applicants who applied to
  their member companies; company management requires owner/admin membership.
  Verified by `tests/rbac-isolation.test.ts`.

## 4. API conventions

- Base paths: `/api/v1/...` (current) with `/api/...` kept as a deprecated
  legacy alias for one release (ADR-002).
- Success lists: `{ <resource>: [...], meta: { page, limit, total, totalPages } }`
  (resource key preserves legacy field names for existing callers).
- Errors: `{ error: { code, message, details? }, requestId }` with stable
  codes (`VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
  `CONFLICT`, `RATE_LIMITED`, `INTERNAL`, `UPSTREAM`). See `API_CONTRACTS.md`.
- Zod validation on every route; pagination/filtering/sorting allowlisted;
  rate limiting on auth + API; centralized error handling.

## 5. Background processing

PostgreSQL-backed queue (`background_jobs`, `FOR UPDATE SKIP LOCKED` claim)
with idempotency keys, attempts, exponential backoff, and dead-lettering.
`src/worker.ts` runs the handlers: `jobs.ingest`, `resume.process`,
`application.notification`, `email.send` (fails loudly until an email
provider is configured — never faked). The API also refreshes inline when
the job cache is stale so single-process development keeps working.

## 6. Caching & offline behavior

- Server: cache abstraction (`infra/cache.ts`, in-memory now, Redis-ready
  via `REDIS_URL`, ADR-002).
- Client: TanStack Query for server state; Dexie read-through cache for the
  job feed only (see §1). Offline = degraded read experience; writes require
  the server and the UI surfaces errors.

## 7. Failure & recovery

- Migrations are transactional and forward-only (expand/contract); rollback
  is restore-from-backup (see `MIGRATION_PLAN.md`).
- Readiness endpoint reports DB health (`503` when down); liveness never
  depends on the DB.
- Sessions expire/revoke server-side; expired-session 401s clear client auth
  state and cache automatically.

## 8. Frontend integration

React/Vite preserved. Centralized API client (`lib/api.ts`) targets
`/api/v1`, parses the standardized error envelope, loads the session-expiry
handler, and exposes role-aware typing (`User.role`). Role-aware navigation:
Company tab (recruiter/admin) and Admin tab (admin) with `RequireRole` route
guards. Existing candidate pages unchanged in behavior.

## 9. Related documents

`DATABASE_SCHEMA.md` · `API_CONTRACTS.md` · `SECURITY.md` · `DOMAIN_MODEL.md`
(P1 reconciliation) · `MIGRATION_PLAN.md` · `architecture/ADR-001…002`

---

## P2 addendum (2026-12-11)

Marketplace domains completed on the P1 foundation: candidate records
(education/experience/certifications, photo, privacy), company verification
+ invitations, job lifecycle + PostgreSQL full-text search (trigger-maintained
tsvector), application lifecycle with append-only history and idempotent
submission, signed resume downloads, admin moderation + audit log.
Details: `P2_IMPLEMENTATION_REPORT.md`, `P2_DATABASE_CHANGES.md`,
`P2_API_CONTRACTS.md`, `P2_SECURITY_REPORT.md`. Migration `0002_marketplace.sql`.

---

## P4 addendum (2026-12-11)

Production integrations on the unchanged modular monolith: Resend email adapter (mock/unconfigured honest modes) with delivery ledger, email verification + password-reset token lifecycle, hardened PG queue (stale reclaim, correlation IDs, dead-letter ops), S3-compatible object storage (presigned downloads), admin observability (integrations health, deliveries, failed jobs). Live Resend/AWS remain unverified without credentials. See `P4_IMPLEMENTATION_REPORT.md`.

---

## P5 addendum (2026-12-11)

Production-readiness pass on the unchanged architecture: dependency vulnerabilities eliminated (zod v4, react-router v7), password policy strengthened, measured indexes (0004/0005), route-level code splitting, CI gains PostgreSQL-backed tests + docker build job, manual environment-gated deploy workflow with rollback, reverse-proxy samples. Verdict: READY WITH LIMITATIONS (live Resend/AWS unverified, jsdom suite still blocked). See `P5_FINAL_PRODUCTION_READINESS.md`.

---

## P6.1 addendum (2026-12-11)

Infrastructure readiness: staging is a first-class production-like environment (fail-fast env validation, no dev-secret fallbacks); staging compose adds MinIO S3 storage + Caddy HTTPS proxying, verified live (private bucket, presigned URLs, storage-down honesty, DB-down 503/recovery, backup→isolated restore). `ObjectStorage.ping()` feeds admin integrations health (`storage.reachable`). Live Resend/AWS remain unverified without credentials. See `P6_1_INFRASTRUCTURE_REPORT.md`.

---

## P6.5 addendum (2026-12-11)

Launch-engineering pass: bounded in-process metrics registry + admin endpoint (latency/error/pool, no PII labels), documented alert thresholds from staging baselines, failure-mode drills (DB/storage/email/worker outages all honest), full marketplace lifecycle re-validated live to HIRED, and a PASS/BLOCKED production-readiness assessment. Verdict remains READY WITH LIMITATIONS — Resend/AWS/GitHub execution blocked on credentials/push authorization; jsdom suite still blocked (duplicate-React evidence in P5 audit). See `P6_5_PRODUCTION_READINESS_REPORT.md`.

---

## P7 addendum (2026-12-11)

Search/matching excellence on the unchanged architecture: explainable multi-component scorer in the existing pure matching module (legacy scores preserved without context), employer-declared required/preferred skills in `job_skills`, ingestion fingerprints with feed dedupe, title-boosted FTS relevance, platform-data suggestions, and per-user saved searches (migration 0006). No new services or dependencies. See `P7_FINAL_REPORT.md`.

---

## P8 addendum (2026-12-11)

Matching is consolidated: the single authoritative scorer lives in `packages/matching-engine` (`scoreJob` v2 + fingerprint + salary parsing); `apps/api/src/matching.ts` is a re-export shim and the unused CONFIG_V1 engine was deleted. Search scalability: relevance feed uses a SQL-ordered bounded candidate window (tag-overlap proxy) instead of recency-only fetch; all SQL sorts dedupe in SQL (`DISTINCT ON` + expression indexes 0008/0009) with accurate totals. Application transitions use row-lock optimistic concurrency (409 for losers) with monotonic history sequencing (0007). See `P8_FINAL_REPORT.md`.

---

## P9 addendum (2026-12-11)

Complete marketplace acceptance executed: candidate/recruiter/admin journeys,
full application lifecycle to HIRED on staging, security regression, and
integrity probe all pass (125 API tests, smoke 19/19, E2E 25/25). No code
defects found; no architecture change. Production remains gated on external
items (Resend, AWS, GitHub push authorization, jsdom) — see P9_PRODUCTION_READINESS_REPORT.md.

---

## P10 addendum (2026-12-11)

Browser acceptance (Playwright, desktop+mobile) exposed and fixed a serving
defect: the API process serves the web shell, but the API-wide helmet CSP
(`default-src 'none'`) was sent on HTML responses, blocking all browser API
fetches. Non-API responses now carry `WEB_SHELL_CSP` (connect-src 'self');
/api keeps the strict JSON policy. Production activation remains blocked on
external credentials/authorization (Resend, AWS, host/domain, push auth) —
see P10_FINAL_RELEASE_REPORT.md. Verdict: READY WITH LIMITATIONS.

---

## P11 addendum (2026-12-11)

Production activation audit: all external prerequisites (Resend key/domain,
AWS account/bucket/IAM, GitHub push authorization, prod host/domain/secrets)
re-verified **absent** — presence-only checks, no values read. Baseline
re-verified green (126 API tests, Playwright 12/12, smoke 19/19, fresh
backup catalog-verified, staging auto-recovery after daemon restart).
Verdict: BLOCKED on owner-supplied prerequisites; exact provisioning
runbook in P11_EXTERNAL_DEPENDENCY_CLOSURE.md. No source changes.

---

## P12 addendum (2026-12-11)

Final release attempt: all five activation prerequisites (Resend, AWS,
GitHub authorization, prod host/domain/secrets, deploy authorization)
re-verified absent by presence-only checks; no retries made. Baseline
re-verified green (126 API tests, Playwright 12/12, smoke 19/19, fresh
backup→isolated-restore drill ~1s). Verdict: BLOCKED — see
P12_FINAL_RELEASE_REPORT.md. No source changes.

---

## P13 addendum (2026-12-11)

External-dependency inventory re-run (presence-only): still no Resend/AWS
credentials, no production env/host, no push/deploy authorization — nothing
newly provisioned since P12. Exact provisioning runbook (DNS SPF/DKIM/DMARC,
least-privilege IAM, host/TLS/secrets, verification probes) in
P13_PROVISIONING_RUNBOOK.md. Verdict: BLOCKED. No code changes; P12-green
baseline carried without repetition per phase instructions.
