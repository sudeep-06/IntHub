# P2 — Database Changes

Migration: `apps/api/src/infra/db/migrations/0002_marketplace.sql`
(forward-only, transactional, recorded in `schema_migrations`).
Drizzle mirror: `apps/api/src/infra/db/schema.ts`.
Recovery: backup restore (documented reverse mapping below); no down migration.

## Added columns

| Table | Columns |
| --- | --- |
| `candidate_profiles` | `phone`, `designation`, `expected_salary`, `notice_period`, `photo_key`, `profile_visibility` (CHECK public/companies_only/private) |
| `recruiter_profiles` | `phone` |
| `companies` | `headquarters`, `logo_key`, `verification_status` (unverified/pending/verified/rejected), `verified_at`, `verification_note` |
| `jobs` | `department`, `workplace_type` (remote/hybrid/onsite, CHECK), `salary_min/max` (+CHECK max≥min), `salary_currency`, `experience_min/max_years` (+CHECK), `responsibilities`, `qualifications`, `benefits`, `education_requirement`, `application_deadline`, `vacancy_count`, `published_at`, `closed_at`, `search_vector` (tsvector, trigger-maintained) |
| `applications` | `internal_notes` (recruiter-only), `cover_note`, `idempotency_key` (unique), `withdrawn_at` |

## New tables

- `candidate_education` (FK→users CASCADE, year-range CHECK, user index)
- `candidate_experience` (FK→users CASCADE, user index)
- `candidate_certifications` (FK→users CASCADE, user index)
- `company_invitations` (token_hash unique, pending-per-company+email partial unique, expiry, status CHECK)
- `application_status_history` (append-only transitions; FK→applications CASCADE, actor FK SET NULL, (application, created) index)
- `audit_logs` (actor FK SET NULL, action/entity, metadata jsonb, created/entity indexes)

## Indexes added

`jobs_search_vector_idx` (GIN), `jobs_published_posted_idx` (status, posted_at DESC, id),
`jobs_salary_idx`, `jobs_deadline_idx`, plus per-table user/company indexes above.
FTS note: `to_tsvector` is STABLE not IMMUTABLE, so `search_vector` is maintained
by trigger `jobs_search_vector_trigger` (BEFORE INSERT/UPDATE of indexed fields)
instead of a GENERATED column. Future dedicated search infrastructure can
replace the column/query shape without API changes.

## Data mappings applied (verified on the migrated dev DB)

- `jobs.status`: `active → published` (571 rows), `published_at` backfilled from `posted_at`, `workplace_type` derived from `remote`.
- `applications.stage`: `saved → applied`, `interviewing → interview`, `offer → offered`; history seed rows inserted (2).
- CHECK constraints replaced in drop→update→add order (validating the new
  constraint only after data conforms). Constraint names preserved:
  `jobs_status_check`, `applications_stage_check`.

## Verification

- Clean-schema apply (0001+0002) + idempotent re-run + FK enforcement: `tests/migrations.test.ts` ✅
- Dev DB (real P0-migrated data): status/stage counts, history rows, FTS
  vector population (571/571) all verified by SQL after migration.
- Rollback tested implicitly: failed intermediate versions of 0002 rolled
  back transactionally during development (ledger unchanged).

## Reverse mapping (manual downgrade, if ever required)

published→active, interview→interviewing, offered→offer, applied→saved;
new columns/tables are additive and ignored by P1 code; FTS trigger/function
dropped manually. Primary recovery remains backup restore per
`docs/MIGRATION_PLAN.md`.
