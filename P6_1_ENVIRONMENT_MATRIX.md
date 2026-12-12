# P6.1 — Environment Matrix

| Aspect | development | test | staging | production |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | `development` | `test` | `staging` | `production` |
| Security posture | dev defaults | permissive | **production-like** (Secure cookies, secret required, no mock-email silence) | production-like |
| `AUTH_SECRET` | dev fallback allowed | override in harness | **required ≥32 (fail-fast in loadEnv + validator)** | required ≥32 |
| Database | local PG / docker pgdata | dedicated `inthub_test` (CI service / local cluster) | isolated staging PG (own volume/project) | isolated prod PG |
| Storage | local FS (`STORAGE_DIR`) | local FS / fakes | **S3-compatible required** (`S3_BUCKET` enforced by validator) — MinIO locally | AWS S3 (unverified — see report) |
| Email | mock (auto, labeled) | mock provider injected | mock allowed-with-warning **or** Resend when staging credentials set | Resend required posture; mock forbidden by validator |
| URLs | http://127.0.0.1:5173 | — | https://localhost:8443 (Caddy internal CA) or real staging domain | https://<domain> (validator enforces https for staging+prod) |
| Ports | API 4000 / PG 5432 (host) | ephemeral | API 4000 (127.0.0.1-bound), PG 55432, proxy 8080/8443, MinIO 59000 (all env-overridable) | API 4000 behind proxy, PG internal |
| Compose | base `docker-compose.yml` (optional) | — | base + `docker-compose.staging.yml` | base + `docker-compose.prod.yml` (GHCR images) |
| Env template | `.env.example` | harness defaults | `deploy/staging.env.example` | `deploy/production.env.example` |
| Validator rules | warn-level | — | AUTH_SECRET ≥32, APP_BASE_URL+WEB_ORIGIN https, S3_BUCKET required, mock-email warned | same + mock email **rejected** |

## Fail-fast guarantees (no silent dev fallbacks in staging/production)

- `loadEnv` throws on unknown `NODE_ENV`, invalid port, and staging/production without a ≥32-char `AUTH_SECRET` (override or env).
- `scripts/validate-env.sh` mirrors these checks for shell/compose contexts and runs in the container entrypoint for api+worker.
- Compose `${VAR:?…}` guards: `POSTGRES_PASSWORD`, `AUTH_SECRET`, staging `S3_BUCKET`/`MINIO_ROOT_*`.
- Email auto-selection never fabricates delivery: production-like without a key → unconfigured provider (dead-letters honestly); explicit mock is labeled `provider='mock'` in DB/logs and forbidden in production by the validator.
