# P6.6 — Production Infrastructure Report

**No production deployment was performed.** No production host, domain, or
credentials exist in this environment. What was established and verified is a
production-*configuration* stack (`inthub-prodlocal`, local Docker, internal-CA
HTTPS on localhost:18444) proving the production configuration boots, migrates,
serves, backs up, restores, and rolls back — then torn down. The persistent
P6.2 staging stack remains untouched and running.

| Requirement | Production target (documented) | Verified locally (prodlocal) |
| --- | --- | --- |
| PostgreSQL | Managed/VM PG16, private network only | PG16 container, migrations 0001–0005 applied fresh via entrypoint, ledger verified |
| App hosting | VM/ECS via `docker-compose.prod.yml` (GHCR image, `IMAGE_TAG` required) | Same image build path; config validated (`compose config` base+prod) |
| Domain/HTTPS | Real domain + public CA (Caddy/Let’s Encrypt, `deploy/Caddyfile.example`) | Internal-CA HTTPS verified (200 + HSTS); redirect drops custom port (correct on 443) |
| Reverse proxy | Caddy/nginx per samples | Caddy served staging+prodlocal traffic live |
| Secrets | Secret manager / root-owned env on host; validator fail-fast | Generated only in gitignored `/tmp/inthub-prodlocal.env`; never printed/committed |
| Pooling | pg Pool max=10/process (scale = replicas × budget) | Pool stats exposed via `/admin/metrics` |
| Object storage | Private AWS S3 bucket (BLOCKED — no credentials) | MinIO path live-verified (upload/presign/403s) |
| Worker | Separate container, health-gated, same image | Verified processing + restart recovery |
| Persistent volumes | Named volumes (pgdata/uploads/minio) on host | Survived recreations/rollback; teardown removed only prodlocal volumes by exact name |
| Health/readiness | `/health`, `/health/ready`, worker DB-ping, admin metrics | All live-verified |

Staging independence: prodlocal used distinct project/volumes/ports/credentials;
staging (`inthub-staging`, jobs=398) verified healthy after prodlocal teardown.
