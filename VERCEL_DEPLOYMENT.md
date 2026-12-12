# Vercel Deployment — IntHub Frontend

Repo-root `vercel.json` already encodes the correct monorepo config
(verified against actual scripts):

- `installCommand`: `pnpm install --frozen-lockfile` (root; pnpm workspace)
- `buildCommand`: `pnpm --filter @inthub/web build` → `tsc --noEmit && vite build`
- `outputDirectory`: `apps/web/dist` (actual Vite output — verified by local build)
- SPA fallback: rewrite `/(.*)` → `/index.html` (client routes `/jobs/:id`, `/settings/*`, …)
- Immutable caching for `/assets/*`, `no-store` for `index.html`; security headers incl. CSP

## Dashboard setup (exact steps)

1. Vercel → **Add New → Project** → import `sudeep-06/IntHub`.
2. **Root Directory**: `./` (repo root — do NOT set to `apps/web`; `vercel.json`
   there would be missed and workspace deps would not install).
   Framework preset: **Vite** (auto-detected; `vercel.json` pins it anyway).
3. **Environment Variables** (Production and Preview):
   - `VITE_API_URL` = `https://api.<domain>` (no trailing slash) — the Render
     API origin. This is a public build-time value, not a secret; the client
     (`apps/web/src/lib/api.ts`) appends `/api/v1…` and sends
     `credentials: 'include'`.
   - Node version: project settings → Node.js **22** (engines `>=20.19`; CI uses 22).
4. **Domains** → add `app.<domain>` → copy the DNS record Vercel shows
   (typically a `CNAME` to `cname.vercel-dns.com`) into your registrar.
   Do not guess record values — use the dashboard's.
5. Deploy → confirm the app loads and the network tab shows calls to
   `https://api.<domain>/api/v1/...` succeeding.

## CSP note

`vercel.json` CSP currently allows `connect-src`/`img-src` to
`https://*.onrender.com` so the default Render hostname works before a
custom domain exists. **After** `api.<domain>` is live, replace
`https://*.onrender.com` with the exact `https://api.<domain>` and redeploy.

## Known limitation — Preview deployments & CORS

The API allows exactly one `WEB_ORIGIN` (the production frontend origin).
Vercel *preview* URLs (random `*.vercel.app` hosts) will be rejected by the
API's CORS/CSRF origin guard. Previews therefore only fully work against a
deployed API whose `WEB_ORIGIN` matches that preview host — in practice:
treat previews as visual/non-authenticated checks, or point a Preview
env's `VITE_API_URL` at a staging API configured for that preview origin.
Production (`app.<domain>`) is the supported full-flow origin.

## Never in Vercel

No `DATABASE_URL`, `AUTH_SECRET`, Resend/Supabase keys, or any backend
secret — the bundle must only ever contain `VITE_API_URL` (public).
