# P6.1 — Test Report

## Automated suites (executed)

| Suite | Result |
| --- | --- |
| TypeScript (6 projects) | ✅ |
| ESLint (api+web) | ✅ zero warnings |
| API tests | ✅ **103 passed, 2 skipped** (live Resend/AWS gated) — incl. new P6.1: env semantics (5), migration rollback, storage ping, invalid-credential email honesty |
| Web tests (node) | ✅ 23/23 |
| matching-engine | ✅ 3/3 |
| Production build | ✅ (post lazy-route split) |
| Dependency audit | ✅ clean (from P5) |

## Live staging scenarios (project `inthubp61`, executed & recorded)

| # | Scenario | Result |
| --- | --- | --- |
| 1 | Clean staging startup (base+staging compose) | ✅ all healthy; migrations 0001–0005 via entrypoint |
| 2 | HTTPS via Caddy (`tls internal`) | ✅ 200 + HSTS/nosniff; HTTP→HTTPS 308 |
| 3 | Register + resume upload to MinIO S3 | ✅ 201; object in bucket |
| 4 | Presigned download | ✅ fetched 200 with correct body inside container network |
| 5 | Anonymous object access | ✅ 403 (private bucket) |
| 6 | Storage unavailable (MinIO stopped) | ✅ upload 500 honest envelope; `storage.reachable:false`; recovery on start |
| 7 | Database unavailable | ✅ readiness 503 / liveness 200; recovery with **zero API restarts** |
| 8 | Migration failure | ✅ unreachable-DB migrate exit 1; broken-migration rollback unit-verified |
| 9 | Worker restart | ✅ processing resumes; verification email delivered post-restart |
| 10 | Backup + isolated restore (staging) | ✅ 68,685 B dump verified; restored users=3/resumes=1/mig 0005 |
| 11 | Env validation matrix | ✅ valid=0; missing DATABASE_URL=1; bad port=1; short prod secret=1; host ports in-use=1/free=0 |
| 12 | Full smoke | ✅ register/admin-promotion/integrations-health/storage assertions pass |

## Defects found & fixed during P6.1

1. Staging silently used dev secrets/mock email (no staging semantics) → production-like staging everywhere + fail-fast tests.
2. Too-short `AUTH_SECRET` override bypassed the new check → effective-secret validation (test caught it).
3. No storage reachability signal → `ping()` + integrations-health `reachable`.
4. Redirect through custom HTTPS port drops the port (Caddy internal/localhost quirk) — documented; correct on real 443 domains.

## Skipped/blocked (explicit)

- Live Resend delivery — no credentials (gated test; UNVERIFIED).
- AWS S3 — no account (MinIO-verified path only; UNVERIFIED for AWS).
- jsdom DOM suite — unchanged blocker (duplicate-React; see P5 audit).
- GitHub Actions execution — no runner here (YAML + local equivalents verified).

Pre-existing `agentic-*` Docker project verified untouched after cleanup.
