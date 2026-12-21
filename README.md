<div align="center">

# IntHub

### A server-first job marketplace with skill-based matching and application tracking

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![Express](https://img.shields.io/badge/API-Express-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

</div>

## Overview

**IntHub** is a job and internship marketplace built around a server-first architecture. It ingests listings from Remotive and Arbeitnow, performs skill matching on the server, and gives candidates tools to save opportunities, track applications and manage resumes. Recruiter and company workflows are also represented in the application.

PostgreSQL is the authoritative data store. The earlier single-file/localStorage implementation is retained in Git history; the current codebase is the server-backed application.

## Product capabilities

- Server-side job ingestion from Remotive and Arbeitnow.
- Skill-based matching and normalized job data.
- Candidate accounts, saved jobs and application tracking.
- Resume workflows.
- Recruiter and company tooling.
- Role-aware access for candidates, recruiters and administrators.
- Background worker for ingestion, resume processing and notifications.

## Architecture

```text
                 Candidate / Recruiter
                         │
                         ▼
              React + Vite Web Application
                  TanStack Query
                         │
                    /api requests
                         │
                         ▼
              Express + TypeScript API
                         │
       ┌─────────────────┼──────────────────┐
       ▼                 ▼                  ▼
    Auth & Users      Jobs & Matching   Applications
       │                 │                  │
       └─────────────────┼──────────────────┘
                         ▼
                 PostgreSQL + Drizzle
                         ▲
                         │
                  Background worker
           ingestion / resumes / notifications
                         ▲
                         │
                Remotive + Arbeitnow
```

The application is organized as a modular monolith. Shared packages contain types, matching, job normalization and validation logic.

## Technology stack

| Area | Technology |
|---|---|
| Web client | React, Vite, TypeScript |
| Client data | TanStack Query; Dexie as optional read cache |
| API | Express, TypeScript |
| Database | PostgreSQL |
| ORM / migrations | Drizzle |
| Workspace | pnpm |
| Background processing | Worker process |

## Run locally

### Prerequisites

- Node.js 20.19 or newer.
- pnpm.
- PostgreSQL 15 or newer.

### Install and configure

```bash
git clone https://github.com/sudeep-06/IntHub.git
cd IntHub
pnpm install
cp .env.example .env
```

Set `DATABASE_URL` in `.env` to your PostgreSQL connection string.

### Migrate and start

```bash
pnpm db:migrate
pnpm dev
```

The documented development setup starts the API on port 4000 and the Vite client on port 5173.

### Start the background worker

In a separate terminal:

```bash
pnpm worker
```

### Optional SQLite migration

For migrating the earlier P0 SQLite data, consult `docs/MIGRATION_PLAN.md`. The documented command is:

```bash
pnpm db:migrate:sqlite
```

Sessions are not migrated by that process; read the migration guide before running it.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm build
```

The API integration tests require PostgreSQL; the web test command and environment notes are documented in the repository's test reports.

## Further documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Security](docs/SECURITY.md)
- [Migration plan](docs/MIGRATION_PLAN.md)

## Security notes

Authentication uses server-side sessions with HttpOnly cookies. Roles include candidate, recruiter and admin. Review the security documentation and configure administrator accounts through the documented environment settings. Never commit secrets or production database credentials.

## Project status

This README describes the current server-first implementation. Consult the linked implementation reports and migration documents for detailed delivery status and known limitations.
