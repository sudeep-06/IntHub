# P10 — Browser Acceptance Report

Setup (no new dependency): `@playwright/test@1.65.2` was already a devDep of
`apps/web` with browsers cached. Config `apps/web/playwright.config.ts`,
spec `apps/web/e2e/acceptance.spec.ts`, script `pnpm --filter @inthub/web e2e`.
Topology: real Chromium (desktop 1280×800 + Pixel 7 mobile) against the
deployed staging HTTPS origin (same-origin web shell + API, as in production).

## Result: 12/12 PASS (6 scenarios × desktop/mobile), 9.6s

1. Jobs board loads real results, **zero console errors**.
2. Search filter updates URL (`?q=`) and results render.
3. Unauthenticated `/dashboard` redirects to Welcome.
4. Candidate registration through the UI succeeds and enters the app.
5. Session expiry: clearing cookies → protected route returns to Welcome.
6. Unknown route while unauthenticated redirects to Welcome (observed guard
   behavior — the 404 catch-all lives inside the authenticated branch).

## Defect found by browser testing — FIXED

First run against staging HTTPS failed every API call in-browser
("Failed to fetch" / "Could not reach the server") while curl worked.
Root cause: the API process serves the web shell (`server.ts` static dist)
under the API-wide helmet CSP `default-src 'none'` with **no `connect-src`**,
so the browser blocked all same-origin fetches. Staging users would have hit
a broken UI despite green curl/smoke tests — invisible to non-browser suites.

Fix: `WEB_SHELL_CSP` (connect-src 'self', script-src 'self', object-src
'none', frame-ancestors 'none', …) applied to non-API responses in
`server.ts`; /api keeps the strict JSON policy. Pinned by a regression test
in `tests/security.test.ts` + this browser suite. Staging redeployed
(tag `p6.2-b55a12c-202612111524`); smoke 19/19 and browser 12/12 green after.

Also verified en route: the CSRF origin guard correctly rejects non-allowlisted
origins (vite-preview topology) — intended behavior, not a defect.

## Remaining browser gaps (not executed)

Recruiter/admin UI flows and resume upload/download in-browser are covered
by API suites + staging smoke, not by Playwright scenarios yet; jsdom suite
remains skipped upstream — Playwright now supersedes it for the covered flows.
