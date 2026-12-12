# IntHub

**A server-first job marketplace**: live listings ingested server-side from
Remotive and Arbeitnow, server-side skill matching, saved jobs, an
application tracker, resumes, and recruiter/company tooling — PostgreSQL is
the authoritative database (ADR-001). The previous single-file/localStorage
version is preserved in git history.

## Architecture at a glance

```
apps/web    React + Vite + TanStack Query (Dexie = optional read cache only)
apps/api    Express + TypeScript modular monolith (modules: auth, users,
            candidates, recruiters, companies, jobs, applications, resumes,
            skills, notifications, admin) + PostgreSQL via Drizzle
packages/   shared-types, matching-engine, job-normalization, validation
```
Docs: `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`,
`docs/SECURITY.md`, `docs/MIGRATION_PLAN.md`, `P1_IMPLEMENTATION_REPORT.md`.

## Run locally

Prereqs: Node ≥ 20.19, pnpm, PostgreSQL 15+.

```bash
pnpm install
cp .env.example .env        # set DATABASE_URL (PostgreSQL is required)
pnpm db:migrate             # create schema (idempotent)
pnpm dev                    # API :4000 + web :5173 (Vite proxies /api)
```

Migrating existing P0 SQLite data (preserves users/jobs/skills/applications;
sessions are not migrated; see `docs/MIGRATION_PLAN.md`):

```bash
pnpm db:migrate:sqlite      # SQLITE_DB_PATH overrides the default path
```

Background worker (job ingestion, resume processing, notifications):

```bash
pnpm worker
```

Demo account (opt-in only, password via env — never in source):

```bash
# .env: ENABLE_DEMO_ACCOUNT=true, DEMO_PASSWORD=<12+ chars>
pnpm db:seed-demo
```

## Verify

```bash
pnpm typecheck && pnpm lint
DATABASE_URL=postgres://... pnpm --filter @inthub/api test   # integration suites need PostgreSQL
pnpm --filter @inthub/web test                               # node-environment suites (see P1_TEST_REPORT.md re: jsdom)
pnpm build
```

## Notes

- Auth is server-side sessions (HttpOnly cookie). Roles: candidate,
  recruiter, admin (admins via `ADMIN_EMAILS` or an existing admin).
- Job providers are fetched by the server, never from the browser.
- Production secrets belong in env vars only; see `.env.example`.
