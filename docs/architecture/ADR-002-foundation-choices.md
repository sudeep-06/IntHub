# ADR-002 — P1 Foundation Choices (ORM, auth, queue, versioning)

**Status:** Accepted (P1, 2026-12-10) · **Implements:** ADR-001
**Related:** `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`

## 1. ORM: Drizzle + `pg` (over Prisma)

Chosen: **Drizzle ORM** with hand-versioned SQL migrations
(`src/infra/db/migrations/*.sql` + transactional migrator).

- TypeScript-first schema in code; SQL migrations are reviewable, run
  identically in every environment, and need no codegen step at deploy.
- Lightweight runtime (no engine binary), fits the existing `tsx` +
  pnpm workspace without new build tooling.
- Prisma was rejected for P1: heavier generator/engine footprint and a
  second migration system to reconcile with the existing SQL-first P0 data.

## 2. Authentication: server-side sessions (retained from P0, hardened)

- Opaque token in `HttpOnly` cookie; SHA-256 hash at rest; server-side
  revocation. Enables instant invalidation (logout, password change,
  account disable) which stateless JWTs cannot do without a blocklist.
- Passwords stay scrypt (`salt:hash`) for zero-friction SQLite→PostgreSQL
  hash migration. bcrypt/argon2 can be introduced behind `verifyPassword`
  with transparent rehash-on-login in P2.
- JWT/access-token auth for non-browser API clients may be added later
  alongside sessions; it does not replace them in P1.

## 3. Modular monolith rules

- Route → service → repository → DB. No handler touches SQL; no repository
  is imported by another module; cross-module reads/writes go through
  services/ports wired in the composition root (`src/app.ts`).
- `src/matching.ts` stays a pure function module (no DB import) so it is
  unit-testable in isolation, matching the existing test suite.

## 4. Background queue: PostgreSQL first, Redis-ready

- P1 queue = `background_jobs` table + `FOR UPDATE SKIP LOCKED`, giving
  retries/backoff/idempotency/dead-lettering with zero new infrastructure.
- `infra/queue.ts` (`JobQueue`), `infra/cache.ts` (`Cache`), and
  `infra/storage.ts` (`ObjectStorage`) are the replacement seams: Redis
  (cache + BullMQ-style queue) and S3/MinIO (storage) drop in when a
  deployed workflow actually requires them (ADR-001 §7). `REDIS_URL` is
  reserved in env but unused in P1 — deliberately.

## 5. API versioning & envelope

- Canonical base `/api/v1`; legacy `/api` alias kept for one release so the
  existing frontend cutover is atomic and reversible.
- Error envelope `{ error: { code, message, details? }, requestId }`;
  success lists carry `meta` pagination while preserving legacy resource
  keys and fields (`total`, `skillsUsed`) during the transition.

## 6. Demo account

Hardcoded demo credentials (P0) violate the no-secrets rule. P1: demo
login exists only when `ENABLE_DEMO_ACCOUNT=true` and the password comes
from `DEMO_PASSWORD` (≥12 chars, env-only). The migrated P0 demo user is
disabled by default. Seed via `pnpm --filter @inthub/api db:seed-demo`.

## 7. Consequences

- One transactional store for queue + domain data (no distributed txns).
- Single-instance limits for rate limiting/cache until Redis lands (P2).
- Forward-only SQL migrations; recovery = backup restore.
