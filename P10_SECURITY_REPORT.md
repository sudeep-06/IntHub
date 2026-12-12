# P10 — Security Report

## Finding fixed in P10 (browser-discovered)

**Web-shell CSP blocked the API in browsers.** The API process serves the
built web app; the API-wide helmet policy (`default-src 'none'`, tuned for
JSON) was also sent on HTML responses, so browsers refused every same-origin
fetch (`connect-src` fell back to `'none'`). Impact: staging UI unusable in a
real browser despite green HTTP suites. Fix: `WEB_SHELL_CSP` override for
non-API responses (`connect-src 'self'` retained with `object-src 'none'`,
`frame-ancestors 'none'`), regression-pinned by unit test + Playwright suite.
API JSON responses keep the strict policy (live-verified).

## Re-validated in P10

- **Origin/CSRF guard**: correctly rejects mutations from non-allowlisted
  origins (observed live against vite-preview origin); same-site staging
  origin flows pass (browser suite 12/12, smoke 19/19).
- **Headers live on staging**: CSP (API vs shell as above), HSTS
  `max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer`, COOP; Caddy adds HSTS/nosniff/referrer too.
- **Auth/session**: browser registration + cookie-clear expiry both behave
  (Playwright); logout revocation (smoke).
- **Functionality suites**: API 126 passed / 2 skipped (live-gated), web
  23/23, typecheck 6/6, `pnpm audit --prod` clean — includes security,
  rbac-isolation, candidate-domain suites unchanged.
- **Secrets**: no credential values were read or printed during P10
  (presence booleans only); production template contains placeholders only;
  release record contains tags only.

## Residual risks

External integrations unconfigured (mock email in staging is explicitly
forbidden by the production env validator); in-process rate limiting
(single-instance); jsdom suite still skipped (Playwright supersedes covered
flows). No new vulnerability classes introduced — the CSP change widens only
the shell's same-origin fetch allowance, which the vite pipeline already
shipped for preview.
