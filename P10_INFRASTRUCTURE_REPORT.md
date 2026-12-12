# P10 — Infrastructure Hardening Report

Evaluated live on staging (post-fix) + compose configs. No new infrastructure
introduced: nothing measured a need for Redis/Elasticsearch in P10.

| Area | State | Evidence / notes |
| --- | --- | --- |
| Image size | PARTIAL | `inthub-staging-api` = **1.09GB** (was 1.06GB). Functional; slimming (prune devDeps, layer trim) is an optimization, not a blocker. |
| Startup & health | PASS | Compose healthchecks on postgres/minio/api/worker (`scripts/worker-healthcheck.mjs`); stack recovered automatically after a Colima stop (restart: unless-stopped) and returned healthy. |
| PG connections | PASS | Pool 10/process; `/admin/metrics` exposes pool stats; P8 load showed waiting=0. Scale-out guidance: replicas × pool budget, PgBouncer beyond ~5. |
| Rate limiting | PARTIAL | In-process limiters + `ratelimit` headers live. Multi-instance needs Redis-backed store (seam exists) — only when replicas >1. |
| Reverse proxy / TLS | PASS (staging) | Caddy internal CA on localhost; production template `deploy/Caddyfile.example` (Let's Encrypt via domain). HSTS + nosniff + Referrer-Policy set at proxy and app layers. |
| Security headers | PASS after fix | API JSON keeps helmet `default-src 'none'`; web shell now gets `WEB_SHELL_CSP` with connect-src 'self' (P10 defect fix — see browser report). Live-verified via curl on both `/` and `/api/v1/health/ready`. |
| Persistent storage | PASS | Named volumes for PG/MinIO/uploads/backups in compose; staging data survived container recreation and a Docker daemon restart in P10. |
| Worker recovery | PASS | SKIP LOCKED claims, stale reclaim, backoff/dead-letter (suites); worker container healthy post-redeploy. |
| Queue reliability | PASS | Idempotency keys, duplicate-execution safety (suites + P8 concurrency tests). |
| Logging | PASS | Structured JSON logs with request/correlation IDs; secrets never logged (metrics labels are route patterns). |
| Monitoring | PARTIAL | `/admin/metrics` (pool, queue depth, route timings) + health endpoints exist; external alerting (uptime/error tracking) requires production host/accounts — BLOCKED with credentials. |

One infrastructure incident in P10 (not product-caused): the local Docker
daemon (Colima) was stopped mid-build by an external `colima stop`; staging
auto-recovered on `colima start`. No data loss (readiness ok, jobs intact).
