# P12 Security Verification

Scope: re-validation on the frozen P10/P11 baseline. Production security
verification (live domain, real providers) is BLOCKED with deployment.

## Executed in P12

- **Live headers on staging HTTPS**: shell CSP =
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
  worker-src 'self' blob:; frame-src 'self'; object-src 'none';
  base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
  (P10 fix intact); `/api` keeps helmet `default-src 'none'`;
  `Strict-Transport-Security: max-age=31536000; includeSubDomains` present.
- **Browser-proven controls** (Playwright 12/12): registration flow,
  session-expiry redirect, unauthenticated guards, zero console errors.
- **Suites re-green**: security + rbac-isolation + candidate-domain inside
  API 126 passed / 2 skipped (live-gated); `pnpm audit --prod` clean (P10/P11 runs).
- **Secrets hygiene**: P12 checks were presence-only; no values read,
  printed, or logged; templates contain placeholders; release record has
  tags only.
- **Origin/CSRF guard**: staging allowlist enforced (P10 finding stands —
  non-allowlisted origins rejected, correct behavior).

## Not verifiable until production exists

TLS certificate chain on the real domain (Let's Encrypt via Caddy),
production cookie `Secure` over the public origin, provider-side bucket
privacy (AWS), email-auth headers (SPF/DKIM/DMARC alignment) on real mail.
Each maps to a closure item in the Dependency Closure Report.

## Findings

No new vulnerabilities. Residuals unchanged: in-process rate limiting
(single-instance), jsdom suite skipped (Playwright supersedes covered
flows), staging mock email (production validator forbids it).
