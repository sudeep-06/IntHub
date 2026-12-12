# ADR-001 — Server-First SaaS Architecture

**Status:** Accepted (P1, 2026-12-10)
**Supersedes:** Local-first / IndexedDB-as-source-of-truth requirements in `docs/PRD.md` v1.0 and `docs/ARCHITECTURE.md` ADR-01…ADR-12
**Related:** `docs/ARCHITECTURE.md` (updated), `docs/DATABASE_SCHEMA.md`, `docs/SECURITY.md`, `docs/API_CONTRACTS.md`

## 1. Decision

IntHub is a **server-first SaaS** application.

- **PostgreSQL is the authoritative source of truth** for all user-owned data.
- The **backend owns business logic** and data integrity. The frontend is a presentation and caching layer; its state is never authoritative.
- Authentication is **required** for personalized functionality (profiles, saved jobs, applications, resumes, matching). 
- All user-owned data is isolated by server-side authorization. A user must never access another user's private data by changing a resource ID.
- IndexedDB may be used for caching and temporary offline experiences only; synchronization must never silently overwrite authoritative server data.
- External job ingestion operates independently of user sessions(series: providers are fetched server-side on a schedule, not from the browser).
- All major business modules have clear boundaries inside a **modular monolith**. Microservices are not introduced at this stage.

## 2. Context

### 2.1 What existed (P0 audit)

The implementation in `apps/api/` was already server-backed:

| Aspect | Observed implementation |
|---|---|
| Backend | Express 4, TypeScript, `apps/api/src/server.ts` → `createApp()` |
| Persistence | SQLite via `node:sqlite` `DatabaseSync` (`apps/api/src/db.ts`), WAL mode |
| Auth | Session-cookie (scrypt password hash, 30-day `HttpOnly` cookie, `SameSite=Lax`) in `apps/api/src/auth.ts` |
| Job ingestion | Server-side fetch from Remotive + Arbeitnow (`apps/api/src/jobs.ts`), upsert into SQLite |
| Matching | Deterministic overlap score in `apps/api/src/matching.ts` (60 % coverage / 40 % usage) |
| Frontend | React 18 + Vite 5 + TanStack Query; all data via `fetch('/api/…')` (`apps/web/src/lib/api.ts`) |
| Shared packages | `packages/matching-engine`, `job-normalization`, `shared-types`, `validation` — all empty directories |

### 2.2 The documented requirements

`docs/PRD.md` and `docs/ARCHITECTURE.md` mandated a local-first product:

- IndexedDB (Dexie) as the source of truth (`ADR-02`)
- No account required (FR-02 "Continue offline" as primary path)
- Zero-network core workflows; offline dashboard, tracker, resume, skills, assessments, analytics
- Workers for matching/normalization/analytics; sandboxed iframe assessment runner
- Provider calls made directly from the browser

### 2.3 Divergence

The P0 audit (see `AUDIT_FINDINGS.md`) found:

| Gap | Severity |
|---|---|
| `apps/web/src/core/database/` missing; no Dexie layer implemented | 🔴 Critical |
| Four shared packages empty | 🔴 Critical |
| TypeScript checks failing (`TS7006`, `TS2339`) in both apps | 🔴 Blocked |
| Vitest broken: `@vitest/utils` module not resolved | 🔴 Blocked |
| Offline service worker incomplete | 🔴 Missing |
| Privacy claims (C1, C2, C5, C42, C45) invalidated by server-side auth | 🔴 Critical |

The implementation had already committed to a server-backed SaaS model, while the documentation described a local-first product. Reconciling to the **implementation** is the lower-risk path: the existing routes, session model, and data flows are working; the local-first architecture was never built. Rewriting the frontend to a local-first Dexie application would discard working functionality and contradict the product goal of becoming a **multi-sided employment marketplace** (candidates + recruiters + companies + admin), which is inherently server-first.

## 3. Why server-first was selected

1. **Multi-sided marketplace.** The long-term platform includes recruiters, company administration, job publishing, administrator tooling, notifications, and analytics across tenants. None of these can exist in a browser-local store.
2. **Authoritative matching at scale.** Skill-based matching over thousands of ingested jobs, and later AI career recommendations, require server-side compute with consistent weights and reproducible scores.
3. **External ingestion independence.** Job ingestion must run on a schedule regardless of whether any user is online; providers must not be fetched from candidate browsers.
4. **Security boundary.** Password storage, session management, and per-tenant authorization belong on the server. The previous "no account" model could not enforce data isolation.
5. **Incremental scaling.** A modular monolith over PostgreSQL with a repository layer allows horizontal scaling of the API and extraction of services later without a rewrite.
6. **Alignment with reality.** The Express/SQLite implementation already worked; forcing a full local-first rewrite would have been a high-risk, high-cost pivot with no preservation path.

## 4. Consequences

### 4.1 Positive

- One authoritative store (PostgreSQL) simplifies consistency, backup, and audit.
- Backend-enforced authorization makes candidate data isolation and recruiter/company scoping testable.
- Shared TypeScript packages (`matching-engine`, `job-normalization`, `shared-types`, `validation`) become the single home for domain logic used by both the API and (for display-only derivations) the web app — no duplicated logic.
- Job ingestion becomes a server-side background workflow with deduplication, status tracking, and failure observability.
- Path to recruiters, companies, admin, notifications, and subscriptions without architectural change.

### 4.2 Negative / trade-offs

- **Offline degraded.** The previous PRD requirement that the "core workspace renders with the network disabled" (NFR-06) is withdrawn. IndexedDB caching is opportunistic, not authoritative.
- **Accounts required.** "Continue offline / no account" is withdrawn. The demo account (`demo@inthub.app`) is retained as a real seeded account for review, not a local mode.
- **Privacy model changes.** Data now leaves the device to the API. Copy must state this plainly; the old "Data stays in this browser" claims (C1/C2) are superseded.
- **Migration cost.** SQLite → PostgreSQL requires a data migration; existing in-flight SQLite data must be migrated safely, not discarded.
- **Operational surface.** Production now requires PostgreSQL provisioning, connection pooling, migration tooling, and secrets management.

### 4.3 Neutral / preserved

- The deterministic matching approach (no embeddings, no LLM scoring claims) is retained and moved into `packages/matching-engine`.
- Provider adapters for Remotive and Arbeitnow are retained and moved behind a provider-adapter boundary with normalization and deduplication.
- The design-token accessibility fix (C47: `--primary #F25A45` / `--primary-strong #D0432C`) is retained unchanged.
- All 47 `SPEC_CONFLICTS.md` resolutions remain historically valid as a decision log; C1, C2, C5, C42, C45 are explicitly superseded by this ADR where they conflict.

## 5. Architecture principles (normative)

1. PostgreSQL is the authoritative source of truth.
2. The backend owns business logic and data integrity.
3. Authentication is required for personalized functionality.
4. All user-owned data must be isolated by authorization (server-side, every handler).
5. Frontend state is not authoritative.
6. IndexedDB may be used for caching only; sync never silently overwrites the server.
7. External job ingestion operates independently of user sessions.
8. All major business modules have clear boundaries (modular monolith).
9. The system is designed for incremental scaling (stateless API tier, pooled DB, background workers extractable later).

## 6. Module boundaries (see `docs/ARCHITECTURE.md` §3)

Backend modules under `apps/api/src/modules/`: `auth`, `users`, `candidates`, `recruiters`, `companies`, `jobs`, `applications`, `resumes`, `matching`, `notifications`, `analytics`, `admin`. A module owns its routes, services, and repositories; cross-module access goes through exported service functions, never through another module's repositories or raw tables.

## 7. Future extension model

- Extractable services: ingestion, matching, notifications are the first candidates for extraction once load warrants it; boundaries are drawn now so extraction does not require a rewrite.
- Redis is introduced only when an implemented workflow requires caching or queues (Workstream H); it is not added speculatively.
- Object storage is abstracted behind an interface for resume assets; filesystem/MinIO/S3 are implementation choices behind that boundary.

## 8. Alternatives considered

| Alternative | Rejected because |
|---|---|
| Keep local-first (build the Dexie layer) | Discards working server functionality; cannot support recruiter/company/admin marketplace; contradicts product goal |
| Microservices now | Premature operational complexity for a single-team platform; modular monolith achieves the same boundaries |
| Stay on SQLite in production | Single-writer, no pooling, no concurrent reads at scale; PostgreSQL required for SaaS |
| NoSQL document store | Relational integrity (FKs, unique constraints, transactions) is required for applications, memberships, and ingestion runs |
| JWT-only stateless auth | Session-cookie model already works and enables server-side invalidation; JWT may be added later for API clients without replacing sessions |

## 9. Traceability

- P0 audit: `AUDIT_FINDINGS.md` (Workstreams A–J, 17-deliverable matrix, verdict NOT READY).
- Conflicts superseded by this ADR: C1, C2, C5, C42, C45 (local-only/no-account claims). All other C-resolutions stand.
- Documentation updated in P1.1: `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, `docs/SECURITY.md`, `docs/PRD.md` §2.1/§3.2 note.
