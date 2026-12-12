# Domain & Auth Configuration — Vercel × Render × Supabase

No domain names are invented here. `<domain>` below is **your** registered
domain; every DNS target value must be copied from the provider dashboard
at setup time (they are account-specific).

## Recommended topology: same parent domain (SameSite=Lax works)

| Host | Provider | DNS record to create |
| --- | --- | --- |
| `app.<domain>` | Vercel | `CNAME app → <target shown in Vercel → Domains>` |
| `api.<domain>` | Render | `CNAME api → <target shown in Render → Settings → Custom Domains>` (your `*.onrender.com` service host) |

Steps: add each domain in its dashboard first, copy the exact record it
displays into your registrar/DNS, wait for verification + TLS issuance,
then set the env values below. (Vercel also offers apex `A` records; follow
the dashboard's instruction for your registrar.)

## Exact environment values (Render API service)

- `WEB_ORIGIN=https://app.<domain>` — the single exact CORS + CSRF origin
  (`corsMiddleware` + `originGuard` in `apps/api/src/middleware/security.ts`).
- `APP_BASE_URL=https://app.<domain>` — links in verification/reset/invite emails.
- `SESSION_COOKIE_SAMESITE=lax` (default) — correct for `app.`/`api.`
  subdomains of one registrable domain (same-site).
- Frontend (Vercel): `VITE_API_URL=https://api.<domain>` (Production; Preview
  per Preview-env caveat in `VERCEL_DEPLOYMENT.md`).

## Cookies & credentialed requests

- Session cookie `inthub_session`: **HttpOnly**, `Path=/`, **Secure** in
  production/staging, `SameSite` per `SESSION_COOKIE_SAMESITE` (added this
  phase; `lax` default, `none` only with production-like Secure enforcement
  — the loader rejects `none` outside staging/production).
- Browser calls use `credentials: 'include'` (`apps/web/src/lib/api.ts`);
  CORS is credentialed with the exact origin above (never `*`).
- **Cross-site fallback**: if you skip custom domains and use
  `*.vercel.app` + `*.onrender.com` (different registrable domains =
  cross-site), `Lax` cookies will not be sent on fetch calls. Then set
  `SESSION_COOKIE_SAMESITE=none` on Render (Secure is automatic). This is
  supported but not recommended — custom same-parent domains are cleaner
  and keep the stricter cookie.

## Trusted proxy

Already configured correctly for Render: `app.set('trust proxy', 1)` in
`apps/api/src/app.ts` — rate-limit client IPs and Secure-cookie decisions
see the real client via `X-Forwarded-Proto`/IP from Render's single proxy hop.

## Email domain (Resend) — for completeness

Send from the same `<domain>` (or a subdomain): publish Resend's SPF TXT,
DKIM CNAMEs, and a DMARC TXT at the registrar (values shown in the Resend
dashboard — see `P13_PROVISIONING_RUNBOOK.md`). `EMAIL_FROM` then uses that
verified domain; links use `APP_BASE_URL` above.
