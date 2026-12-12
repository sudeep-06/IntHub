# P11 — Post-Deployment Verification

## Status: NOT APPLICABLE — no deployment occurred in P11

There is no production environment to verify. This report records (a) the
verification suite that **will** run immediately after a future production
deployment, and (b) the current staging-stack equivalents executed in P11 as
the rehearsal evidence. Nothing here is presented as production verification.

## Post-deployment verification checklist (production, when deployed)

1. `GET /api/v1/health/ready` → `{"ok":true,"db":"up",...}` over HTTPS.
2. Web shell at domain root; response CSP on `/` contains
   `connect-src 'self'` (P10 regression); /api keeps `default-src 'none'`.
3. `SMOKE_BASE_URL=https://<domain> node scripts/staging-smoke.mjs` → 19/19.
4. Playwright suite with production baseURL → 12/12, zero console errors.
5. Resend live probes: verification + reset + status emails reach inboxes;
   ledger shows provider-confirmed `sent`; forced failure → retry/dead-letter.
6. AWS probes: upload/presign/download/delete + expiry 403 + denial cases.
7. `/admin/metrics`: pool waiting=0 at idle, queue depth draining, worker alive.
8. Logs: structured JSON, no secrets; alerting channel receives test event.
9. Rollback drill: redeploy previous tag on the production host pattern,
   re-run 1–3, return to current tag (staging-proven procedure).

## Staging rehearsal executed in P11 (equivalents of 1–4, 7)

- Readiness ok (`jobs=635`), shell CSP correct, smoke **19/19 PASS**,
  Playwright **12/12 PASS**, all 5 containers healthy post-restart,
  migration ledger `0009_dedupe_partial.sql`.
- Items 5, 6, 8 (provider/monitoring) and 9 on a production host remain
  **unexecuted — BLOCKED** on the prerequisites in the closure report.
