# Production Environment Matrix — Vercel × Render × Supabase × GitHub

Legend: **●** set · **○** not used · **secret** = store only in the provider's
secret store (dashboard prompt / encrypted env), never in Git or bundles.
Values below are placeholders (`<…>`); nothing real exists yet in this phase.

| Variable | Vercel (frontend) | Render API | Render Worker | Supabase | GitHub Actions |
| --- | --- | --- | --- | --- | --- |
| `VITE_API_URL` | ● `https://api.<domain>` (public) | ○ | ○ | ○ | ○ (build artifact only) |
| `NODE_ENV` | ○ | ● `production` | ● `production` | ○ | ○ |
| `HOST` | ○ | ● `0.0.0.0` | ● `0.0.0.0` | ○ | ○ |
| `PORT` | ○ | auto-injected by Render | ○ | ○ | ○ |
| `ROLE` | ○ | ● `api` | ● `worker` | ○ | ○ |
| `DATABASE_URL` | ○_**secret**_ | ● session-pooler URI `?sslmode=require` **secret** | ● same **secret** | issued by Supabase | overwritten by CI service env (test DB) |
| `AUTH_SECRET` | ○ | ● ≥32 chars **secret** | ● same **secret** | ○ | CI uses throwaway values in-workflow |
| `WEB_ORIGIN` | ○ | ● `https://app.<domain>` | ● same | ○ | ○ |
| `APP_BASE_URL` | ○ | ● `https://app.<domain>` | ● same | ○ | ○ |
| `SESSION_COOKIE_SAMESITE` | ○ | ● `lax` (or `none` cross-site) | ● same | ○ | ○ |
| `ADMIN_EMAILS` | ○ | ● comma list **secret-ish** | ● same | ○ | ○ |
| `ENABLE_DEMO_ACCOUNT` | ○ | ○ leave unset/false | ○ | ○ | ○ |
| `EMAIL_PROVIDER` | ○ | ● `resend` | ● `resend` | ○ | ○ |
| `RESEND_API_KEY` | ○ | ● **secret** | ● **secret** | ○ | ○ (future: only if a live-mail CI job is ever added) |
| `EMAIL_FROM` | ○ | ● verified-domain sender | ● same | ○ | ○ |
| `REQUIRE_EMAIL_VERIFICATION` | ○ | ● `true` | ● `true` | ○ | ○ |
| `S3_BUCKET` | ○ | ● bucket name | ● same | created in dashboard | ○ |
| `S3_REGION` | ○ | ● from Storage settings | ● same | issued by Supabase | ○ |
| `S3_ENDPOINT` | ○ | ● `https://<ref>.supabase.co/storage/v1/s3` | ● same | issued by Supabase | ○ |
| `AWS_ACCESS_KEY_ID` | ○ | ● Supabase S3 key **secret** | ● same **secret** | issued by Supabase | ○ |
| `AWS_SECRET_ACCESS_KEY` | ○ | ● **secret** | ● same **secret** | issued by Supabase | ○ |
| `S3_PUBLIC_BASE_URL` | ○ | ○ unset (private bucket) | ○ | ○ | ○ |
| `LOG_LEVEL` | ○ | ● `info` | ● `info` | ○ | ○ |
| `STORAGE_DIR` | ○ | ○ unused with S3 set | ○ | ○ | ○ |

Notes:

- Render Blueprint (`render.yaml`) declares every Render row; `sync: false`
  entries prompt in the dashboard and are stored encrypted.
- Vercel must **never** receive any row except public `VITE_API_URL`.
- Migrations run with the direct (non-pooler) Supabase URI — same
  `DATABASE_URL` secret value is fine if it points at the session pooler;
  transactional DDL also works there. Direct URI is the conservative choice
  for the one-off migrator (see `SUPABASE_PRODUCTION_SETUP.md`).
- GitHub `deploy.yml` (manual SSH/compose path) is retained for the
  self-hosted topology; on the Vercel/Render topology, deploys are the
  providers' Git integrations gated by `ci.yml` required checks.
