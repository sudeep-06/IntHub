# P6.2 — Known Limitations

## Deployment-specific

1. **Staging host is this machine** (Colima): persistent stack runs from the
   local Docker daemon with named volumes on this host. It is a faithful
   production-like staging topology, not a cloud VM. Data survives container
   recreation/restarts; it does not survive host deletion.
2. **HTTPS uses Caddy internal CA** (`tls internal`, localhost): browsers warn;
   HTTP→HTTPS redirect drops the custom :8443 port (correct on real 443).
   Real staging needs a domain + public CA (documented in the guide).
3. **Email is mock in this staging** (`EMAIL_PROVIDER=mock`, validator-warned,
   deliveries labeled `provider='mock'`): no real mail leaves the box.
   Production posture (Resend required, mock forbidden) is ready to flip via env.
4. **Rollback drill used a retagged identical artifact** (B = A retagged):
   proves mechanics (pull/up/health/data-intact), not a code-diff rollback.
   First true code rollback should be rehearsed at the next release.

## Carried limitations (P1–P5, unchanged)

- Live Resend + AWS S3 unverified (no credentials); MinIO-verified S3 path.
- jsdom DOM suite blocked (duplicate-React; P5 evidence) — staging smoke
  covers flows over HTTP instead; browser E2E still absent.
- GitHub Actions (incl. new docker job + deploy workflow) never executed on
  GitHub (no runner/credentials here) — locally equivalent-verified.
- Image ~945MB (full workspace copy); pruning documented.
- In-memory rate limiting/cache (single-instance).
- No PITR; backup-granularity restore only (P3 procedure).

## Operational notes

- Stop staging: `docker compose -p inthub-staging --env-file .env.staging -f docker-compose.yml -f docker-compose.staging.yml down` (volumes preserved). Never `down -v` unless deliberately destroying this staging project by exact volume names.
- Secrets live only in gitignored `.env.staging` on this host; rotate via `openssl rand -hex` per `deploy/staging.env.example`.
- Release record: `deploy/staging-release.json` (current: `p6.2-b-test`, previous: `p6.2-b55a12c-202612102144`).
