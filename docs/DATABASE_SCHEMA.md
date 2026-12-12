# IntHub — Database Schema (P1, PostgreSQL)

Version 2.0 · PostgreSQL 15+ · Drizzle ORM · Authoritative store (ADR-001)

> Supersedes the M0 Dexie/IndexedDB schema (preserved in git history).
> Canonical definitions: `apps/api/src/infra/db/schema.ts` (Drizzle) and
> `apps/api/src/infra/db/migrations/0001_init.sql`. If they ever disagree,
> the SQL migration is what runs; `tests/migrations.test.ts` guards drift.

## 1. Tables

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `users` | Accounts | `email` unique; `role` ∈ candidate/recruiter/admin; `status` ∈ active/disabled; soft-deleted via `deleted_at` |
| `sessions` | Server-side sessions | `token_hash` unique (SHA-256 of cookie token); FK→users CASCADE; expiry index |
| `candidate_profiles` | Candidate public profile fields | PK/FK→users CASCADE |
| `recruiter_profiles` | Recruiter profile fields | PK/FK→users CASCADE |
| `user_settings` | Match threshold, alerts, role types, work modes | PK/FK→users CASCADE |
| `companies` | Employer companies | `slug` unique; soft-delete |
| `company_members` | Company membership + role | PK(company,user); role ∈ owner/admin/recruiter/member |
| `skills` | Skill taxonomy | `canonical_name` unique (trimmed/lowercased) |
| `candidate_skills` | Candidate ↔ skill | PK(user,skill); `verified` flag, optional `level` |
| `jobs` | Ingested + employer-posted jobs | PK text id (`remotive:<id>`, `arbeitnow:<slug>`, UUID for employer jobs); unique(source, source_id); GIN index on `tags`; status/FK indexes |
| `job_skills` | Extracted job skills | PK(job_id, skill_name) |
| `saved_jobs` | Candidate bookmarks | PK(user,job) |
| `applications` | Candidate pipeline with posting snapshot | Partial unique index (candidate, job) WHERE not deleted; stage CHECK; job FK RESTRICT |
| `resumes` | Text resumes + uploaded files | File metadata + `processing_status` ∈ pending/ready/failed; soft-delete |
| `notifications` | In-app notifications | Partial unique `dedupe_key`; (user, read_at) index |
| `ingestion_runs` | Provider ingestion ledger | Status, fetched/inserted counts, error |
| `background_jobs` | PG-backed work queue | `idempotency_key` unique; claim index (status, run_after) |
| `schema_migrations` | Migrator ledger | PK(name) |

All tables carry `created_at`/`updated_at` (timestamptz) where they are
mutable entities. Timestamps are maintained by the database defaults and
Drizzle `$onUpdate` on the application side.

## 2. Indexes (summary)

- `sessions(expires_at)`, `sessions(user_id)`, `sessions(token_hash)` unique.
- `jobs(status, posted_at)`, `jobs(company_id)`, GIN `jobs(tags)`,
  unique `(source, source_id)`.
- `applications(candidate_user_id, stage)`, `applications(job_id)`,
  partial unique active application per (candidate, job).
- `notifications(user_id, read_at)`, partial unique `dedupe_key`.
- `background_jobs(status, run_after)`.
- `candidate_skills(user_id)`, `company_members(user_id)`, `resumes(owner_user_id)`.

## 3. Migrations

- Tool: `apps/api/src/infra/db/migrate.ts` + `pnpm --filter @inthub/api db:migrate`.
- Each `*.sql` file in `migrations/` runs once, in one transaction, recorded
  in `schema_migrations`. Re-running is a no-op (verified in tests).
- **Forward-only**: fixes ship as new migration files (expand/contract).
  Destructive recovery = restore from backup. See `MIGRATION_PLAN.md`.
- Clean-environment proof: `tests/migrations.test.ts` drops the schema,
  applies `0001_init.sql` from scratch twice, and asserts FK enforcement.

## 4. SQLite → PostgreSQL data migration (P0 → P1)

`pnpm --filter @inthub/api db:migrate:sqlite` (script:
`apps/api/scripts/migrate-sqlite.ts`):

- Reads the legacy SQLite file **read-only**; never writes to or deletes it.
- Preserves user ids, scrypt password hashes, job ids, skills, saved jobs,
  applications, text resumes — all in one transaction (rollback on error).
- Refuses a non-empty target unless `--force`.
- **Sessions are not migrated** (users sign in again).
- The known-password demo account (`demo@inthub.app`) is migrated but
  **disabled** unless `ENABLE_DEMO_ACCOUNT=true`, so its previously
  published password no longer works in production-like settings.

Verified against the real P0 database: 2 users, 7 candidate skills,
313 jobs, 2 saved jobs, 2 applications, 0 resumes, 4 sessions skipped
(2026-12-10, local run; see `P1_TEST_REPORT.md`).
