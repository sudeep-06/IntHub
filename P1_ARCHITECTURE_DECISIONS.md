# P1 — Architecture Decisions

Companion to ADR-001 (`docs/architecture/ADR-001-server-first-saas.md`) and
ADR-002 (`docs/architecture/ADR-002-foundation-choices.md`). This file is
the P1-level decision log required by the P1 prompt; the ADRs are the
normative records.

## Decisions taken

| # | Decision | Rationale | Alternatives rejected |
| --- | --- | --- | --- |
| D1 | Server-first SaaS; PostgreSQL authoritative; Dexie cache-only | Implementation already server-backed; marketplace needs multi-tenancy, server authz, scheduled ingestion (ADR-001) | Rebuilding local-first Dexie app (discards working code, cannot support recruiters/admin) |
| D2 | Modular monolith (module per bounded context: routes/service/repository) | Clear boundaries now, extraction later; matches existing single-process deployment | Microservices (premature ops complexity) |
| D3 | Drizzle ORM + `pg`, hand-versioned SQL migrations | TS-first, no engine binary/codegen, reviewable transactional SQL (ADR-002) | Prisma (generator+binary footprint, second migration system) |
| D4 | Session-cookie auth (hashed at rest, revocable), scrypt passwords | Existing model hardened; instant revocation; hash format compatible with SQLite migration | JWT-only (revocation problem), bcrypt (new dep, no benefit over scrypt here) |
| D5 | Roles candidate/recruiter/admin; admin never self-registered | Least-privilege bootstrap via `ADMIN_EMAILS`/admin action | Open admin registration (critical vuln) |
| D6 | PostgreSQL-backed queue (`background_jobs`, SKIP LOCKED) + Cache/Storage/Queue interfaces | Worker foundation with zero new infra; Redis/S3 drop in behind interfaces when required | Introducing Redis/BullMQ speculatively in P1 |
| D7 | API `/api/v1` canonical + `/api` legacy alias (one release) | Atomic frontend cutover + revertibility | Hard cutover (breaks deployed clients) |
| D8 | Standardized error envelope; `meta` pagination preserving legacy keys | Frontend switches on stable codes; incremental compat | Renaming all payloads at once (large rewrite) |
| D9 | Demo account env-gated (`ENABLE_DEMO_ACCOUNT` + env password); migrated demo user disabled by default | No hardcoded credentials (constraint); old published password must die | Keeping P0 hardcoded demo login; deleting demo feature entirely |
| D10 | Email handler fails loudly (`email_provider_not_configured`) | Honest failure over fake sends; dead-letters after retries | Stub that pretends to send |
| D11 | Rate limiting + health/readiness + JSON logging in P1 | Required foundation; in-memory stores documented as single-instance limit | Deferring to P2 (auth brute-force exposure) |
| D12 | Web tests run in `node`; DOM suite preserved-but-skipped+excluded, `test:dom` script, blocker documented | jsdom/css-color incompatibility is a dependency-level blocker; faking passes would violate honesty constraints | Upgrading jsdom to conceal (explicitly forbidden by prompt), placeholder passing test |

## Contradictions resolved

- `docs/ARCHITECTURE.md` (local-first) vs implementation (server-backed):
  documentation moved to implementation; M0 text preserved as
  `ARCHITECTURE.local-first-v1.md`. Same pattern for
  `DATABASE_SCHEMA.md`, `API_CONTRACTS.md`, `SECURITY.md` (superseded
  headers), and `DOMAIN_MODEL.md` (reconciliation table prepended; body kept).
- `AUDIT_FINDINGS.md` demanded a local-first pivot; ADR-001 records why the
  opposite reconciliation was chosen (working server code, marketplace goal).
- Old README (single-file, "no server, data stays in browser") rewritten
  for the server-first reality.
- CSP allowed browser→provider calls; providers now fetched server-side,
  CSP tightened to `connect-src 'self'` (vite + vercel configs).

## Explicit non-decisions (deferred to P2)

Redis implementations, S3 storage, email provider, password-reset/email
verification flows, assessment server-side persistence, materialized match
scores, recruiter workspace pages beyond company/application inbox basics.
