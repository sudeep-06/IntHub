# P12 Initial Audit (preflight, 2026-12-11)

## Documents read / located

- `P11_FINAL_PRODUCTION_READINESS.md` — actual P11 final filename (the
  brief's `P11_FINAL_REPORT.md` does not exist); verdict BLOCKED.
- `P11_EXTERNAL_DEPENDENCY_CLOSURE.md` — runbook for all five prerequisites.
- `DEPLOYMENT_ARCHITECTURE.md` — exists, read.
- `docs/SECURITY.md` — exists (brief's root `SECURITY.md` does not).
- No `P6_FINAL_PRODUCTION_READINESS.md`; nearest are
  `P6_6_FINAL_PRODUCTION_READINESS.md` / `P6_5_PRODUCTION_READINESS_REPORT.md`.

## Five prerequisites — presence-only recheck (no values read, no retries)

| # | Prerequisite | State |
| --- | --- | --- |
| 1 | Resend key + verified domain (SPF/DKIM/DMARC) | **BLOCKED** — key absent everywhere; no `.env.production` |
| 2 | AWS account/bucket/IAM | **BLOCKED** — all AWS vars absent in shell env |
| 3 | GitHub push authorization + CI execution | **BLOCKED** — HEAD `b55a12c`, tree uncommitted; no authorization in session |
| 4 | Production host/domain/DNS/TLS/secrets | **BLOCKED** — none exist in workspace |
| 5 | Explicit production deployment authorization | **BLOCKED** — not granted |

Per constraint 10, no provider APIs were probed; presence checks only.

## Baseline verified live in P12

- Staging healthy: `{"ok":true,"db":"up","jobs":754}` (scheduled ingestion
  increments the count legitimately). Note: found the active Docker context
  had been switched to an empty `colima-gha-docker` profile; switched back
  to `colima` — staging itself was never down (2h uptime, healthy ×4).
- Headers live: shell CSP contains `connect-src 'self'` (P10 fix intact),
  HSTS present.
- Release: `inthub-staging-api:p6.2-b55a12c-202612111524`, migration 0009.

## Independent executable work completed in P12

Full regression (typecheck/tests/browser/smoke) and a fresh backup→isolated
restore drill — see the P12 reports. No source changes required.
