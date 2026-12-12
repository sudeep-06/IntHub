# P13 Provisioning Runbook — exact steps per missing prerequisite

Prepared 2026-12-11 from the verified P11/P12 closure analysis. Each item is
owner-executable in order; verification probes are listed so closure is
evidence-based, not assumed. No step was executed in P13 (no credentials,
accounts, or authorization exist in this environment — see final report).

## 1. Resend (email)

1. resend.com → account → **API Keys** → Create (sending access). Store the
   key ONLY in the production host's secret store / `.env.production`.
2. **Domains** → Add Domain (e.g. `mail.<domain>` or the apex you send from).
3. At the DNS registrar publish exactly what Resend displays:
   - SPF: `TXT <send-domain>` → `v=spf1 include:_spf.resend.com ~all`
   - DKIM: 3× `CNAME resend._domainkey.<domain>` → Resend-provided targets
   - DMARC: `TXT _dmarc.<domain>` → `v=DMARC1; p=none;` (tighten later)
4. Wait for Resend status **Verified** (SPF+DKIM monitored).
5. Host env: `EMAIL_PROVIDER=resend`, `EMAIL_FROM=Name <addr@verified-domain>`,
   `RESEND_API_KEY=...`.
6. Verify: register a test user → verification email in inbox → ledger row
   provider-confirmed `sent`; password-reset round-trip; one status-change
   email; forced-failure probe (bad address) → retry/backoff then dead-letter.

## 2. AWS S3 (resume storage)

1. AWS account → S3 → Create bucket (private; **Block Public Access** ON;
   region pinned). No public ACLs/policies.
2. IAM → User (programmatic access) → attach inline policy:

```json
{ "Version": "2012-10-17", "Statement": [{
  "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
  "Resource": "arn:aws:s3:::<BUCKET>/resumes/*"
}]}
```

3. Host env: `S3_BUCKET=<bucket>`, `AWS_REGION=<region>`, keys; leave
   `S3_ENDPOINT` unset for real AWS.
4. Verify matrix: upload → presigned GET fetched OK → expired presign 403 →
   wrong-creds 403 → missing bucket 404 → delete → cross-user download denied.

## 3. GitHub Actions

1. Owner authorizes commit + push of the current tree (HEAD `b55a12c`,
   ~224 uncommitted paths incl. workflows P3–P12).
2. Push `main`; watch Actions: CI (typecheck/lint/tests incl. PG service/
   web/Docker) must go green on the pushed SHA.
3. Run the manual deploy workflow (staging) once; exercise rollback.
   A machine-local `gh` login existing is NOT a substitute for this
   authorization (no push attempted in P13).

## 4. Production infrastructure

1. Provision host (≥2 vCPU/4GB), install Docker Engine + compose plugin.
2. DNS: `A`/`AAAA <domain>` → host; wait for propagation.
3. Copy `deploy/production.env.example` → `.env.production` **on the host**
   (never in Git): real `POSTGRES_PASSWORD`, ≥32-char `AUTH_SECRET`,
   `APP_BASE_URL`/`WEB_ORIGIN` = `https://<domain>`, Resend + AWS values,
   `REQUIRE_EMAIL_VERIFICATION=true`, `IMAGE_TAG=<release tag>`.
4. `deploy/Caddyfile.example`: replace the site address with `<domain>`
   (automatic Let's Encrypt), keep existing security `header` block.
5. `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`
   (migrations run at entrypoint; verify `schema_migrations` head = 0009).
6. Schedule backups: cron `scripts/backup.sh` + `verify-backup.sh`,
   retention via `RETENTION_DAYS`; pair DB dump with uploads volume.
7. Monitoring: point health checks at `/api/v1/health/ready`, alert on
   `/admin/metrics` queue depth + 5xx; structured logs off-host.

## 5. Deployment authorization

Explicit owner go-ahead naming the production host and release tag.
Then: pre-deploy backup + isolated-restore check → deploy → live probes
(§1.6, §2.4) → production smoke (`SMOKE_BASE_URL=https://<domain>`) +
Playwright vs domain → rollback drill (previous tag) → record release.

## Evidence standard for closure

Each item closes only with the verification output in hand (delivered mail
+ ledger `sent`, AWS probe results, green Actions run URL/SHA, HTTPS
readiness on the real domain). Until then it stays BLOCKED — the app's
validators already refuse mock email / insecure origins in production mode.
