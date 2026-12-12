# IntHub — Hosting Architecture (Vercel + Render + Supabase + Resend)

Target topology (prepared in this phase; **no production deployment has been
executed** — no accounts/credentials exist in this environment yet):

```
Browser
  ├─ https://app.<domain>        → Vercel        (apps/web static Vite build)
  └─ https://api.<domain>        → Render Web    (apps/api, Docker, ROLE=api)
                                      ├─ Postgres → Supabase (session pooler, ?sslmode=require)
                                      ├─ Objects  → Supabase Storage (S3-compatible API)
                                      └─ Email    → Resend (system mail; in-app notifications in Postgres)
Render Background Worker (inthub-worker, same Docker image, ROLE=worker)
  └─ same Postgres queue tables — no Redis, no extra infra
GitHub → CI on push/PR; Vercel + Render build from the same repo/branch
```

| Concern | Provider | Repo artifact |
| --- | --- | --- |
| Frontend | Vercel | `vercel.json` (root): install `pnpm install --frozen-lockfile`, build `pnpm --filter @inthub/web build`, output `apps/web/dist`, SPA rewrite to `/index.html` |
| API | Render Web Service (Docker) | `render.yaml` service `inthub-api`, `Dockerfile`, health `/api/v1/health/ready` |
| Worker | Render Background Worker (Docker) | `render.yaml` service `inthub-worker`, start `node --import tsx src/worker.ts` |
| Database | Supabase PostgreSQL | Existing Drizzle/SQL migrations 0001–0009 via Docker entrypoint (web service only, `ROLE=api`) |
| File storage | Supabase Storage (S3-compatible) | Existing adapter `apps/api/src/infra/storage.ts` (`S3_ENDPOINT` + path-style) |
| Email | Resend | Existing adapter; `EMAIL_PROVIDER=resend` |
| CI | GitHub Actions | `.github/workflows/ci.yml` (typecheck/lint/PG-service tests/Docker/build), manual `deploy.yml` retained for the compose/SSH path |

Auth flow: session cookie (`inthub_session`, HttpOnly, Secure in production,
`SameSite` configurable) set by the API domain; frontend calls the API
cross-origin with `credentials: 'include'` and `VITE_API_URL` baked at build
time (empty in local/Docker single-origin mode). CORS + CSRF origin guard
both key off the single exact `WEB_ORIGIN` env value on the API.

What deliberately does **not** change: modular monolith, Postgres-backed
queue (SKIP LOCKED), matching/search SQL, storage abstraction, staging
compose stack (still the rehearsal environment). AWS is not required —
Supabase Storage's S3 gateway replaces it behind the existing adapter.
