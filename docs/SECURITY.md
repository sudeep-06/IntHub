# IntHub — Security (P1, server-first)

Version 2.0 · Supersedes the M0 local-first threat model where they conflict
(session auth, server storage). Unchanged M0 principles (sanitize provider
HTML at the boundary, no secrets in source, honest claims) are retained.

## 1. Assets & trust boundaries

| Asset | Where it lives | Notes |
| --- | --- | --- |
| Password hashes | PostgreSQL `users.password_hash` | scrypt; never returned by any API |
| Session tokens | Cookie (raw) / PostgreSQL (SHA-256 hash) | Revocable server-side |
| Candidate PII (profile, skills, resume, applications) | PostgreSQL, owner-scoped rows | Access only via authorized service checks |
| Resume files | Object storage (local FS in dev) behind abstraction | Owner/admin download only |
| Provider payloads | Untrusted input at ingestion boundary | HTML stripped to text before storage |

Trust boundaries: browser ↔ API (cookie auth), API ↔ PostgreSQL,
API ↔ job providers (server-side fetch), imported/legacy data (SQLite
migration is read-only and transactional).

## 2. Authentication & session lifecycle

- Registration/login with scrypt password hashing (`salt:hash`, 16B salt,
  64B key, constant-time verify). Same format as P0 so migrated hashes work.
- Opaque 256-bit session tokens; only SHA-256 hashes stored. Cookie:
  `HttpOnly; Path=/; SameSite=Lax`, `Secure` in production, 30-day expiry.
- Lifecycle: logout revokes; password change revokes **other** sessions;
  account deletion soft-deletes + revokes all; disabled/deleted users are
  rejected at `attachUser` on every request.
- No account enumeration: login failures return one generic message.
- **No hardcoded credentials.** The demo account is opt-in
  (`ENABLE_DEMO_ACCOUNT=true`) with its password supplied via environment;
  the P0 published demo password is dead in P1 deployments (migrated demo
  user is disabled unless demo is explicitly enabled and seeded).

## 3. Authorization (RBAC + ownership)

Roles: `candidate`, `recruiter`, `admin`.

- Middleware: `requireAuth`, `requireRole` — enforced server-side on every
  protected route. Frontend guards are UX only.
- Ownership checks in services: candidates ↔ own resources; recruiters ↔
  member companies and their applicants; company management ↔ owner/admin
  membership; admin endpoints ↔ platform admins (with last-admin and
  self-demotion protections).
- Cross-user isolation is covered by integration tests
  (`tests/rbac-isolation.test.ts`).

## 4. Platform controls

- Helmet security headers; CORS restricted to `WEB_ORIGIN` with credentials;
  Origin guard on mutations (CSRF defense-in-depth); JSON body limit 256kb.
- Rate limiting: auth endpoints (configurable, default 20/15min/IP,
  successes exempt) and API-wide limiter. In-memory store in P1 — move to
  Redis store when multi-instance (ADR-002).
- Zod validation everywhere; standardized error envelope; no stack traces
  or internals returned to clients; structured JSON logs (pino) with
  redaction of auth headers/passwords/tokens. Resume text, notes, and
  search queries are never logged.
- CSP (served app): `connect-src 'self'` — the browser only talks to our
  API; providers are fetched server-side. No third-party scripts/fonts.

## 5. Secrets & configuration

All configuration via environment (`/.env.example` documents every
variable; `.env` is git-ignored). `DATABASE_URL` is required at startup
(fail-fast). Admin bootstrap via `ADMIN_EMAILS` only.

## 6. Honest-claims policy (retained from M0)

Never claim: end-to-end encryption, zero-knowledge, anonymity, AI-powered
scoring, percentile/“top %” hiring probabilities, or tamper-proof
verification. Match scores are deterministic overlap scores computed
server-side. Data **does** leave the device to the API in P1 — copy must
say so.

## 7. Known limitations (P1)

1. Rate-limit and cache stores are in-memory (single instance); Redis-ready
   abstractions exist but the Redis implementations are P2.
2. Email sending is not implemented; `email.send` jobs fail loudly
   (`email_provider_not_configured`) rather than pretending to send.
3. No email verification / password reset flow yet (P2).
4. Assessment code execution remains client-side (sandboxed iframe per M0);
   scores are self-attested locally until server-side verification (P2+).
5. TLS termination is the platform's responsibility (reverse proxy/hosting).
