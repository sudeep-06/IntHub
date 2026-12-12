# P11 — External Dependency Closure

Status per dependency, verified 2026-12-11. **No dependency was closed in
P11** — the prerequisites do not exist in this environment (see audit).
Exact provisioning instructions are given so closure is a checklist, not
research, once the account holder acts.

## Resend — BLOCKED

Missing: API key; verified sending domain; DNS records.
Provisioning steps:
1. Create Resend account → API Keys → create key (Full access scoped to
   sending). Store in host secret manager / `.env.production` only.
2. Domains → Add domain (e.g. `mail.example.com` or apex subdomain used for
   `EMAIL_FROM`). Publish at the DNS registrar:
   - **SPF**: `TXT` on the sending subdomain: `v=spf1 include:_spf.resend.com ~all`
     (per Resend's displayed record — copy the exact values Resend shows).
   - **DKIM**: three `CNAME` records `resend._domainkey` → Resend targets
     (exact hostnames/values displayed by Resend).
   - **DMARC**: `TXT` `_dmarc.<domain>`: `v=DMARC1; p=none;` initially,
     tighten to `p=quarantine/reject` after delivery is observed.
3. Wait for Resend "Verified"; set `EMAIL_PROVIDER=resend`, `EMAIL_FROM`.
4. Verification: register → verification email delivered (ledger row
   provider-confirmed `sent`); password-reset round-trip; status-change
   notification email; then a forced-failure probe to observe retry/dead-letter.

## AWS S3 — BLOCKED

Missing: AWS account/bucket/IAM credentials.
Provisioning steps:
1. Create a **private** bucket (Block Public Access ON) in the target region,
   uploads prefix e.g. `resumes/`.
2. Create IAM user (keys only for this app) with least-privilege policy:

```json
{ "Version": "2012-10-17", "Statement": [{
  "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
  "Resource": "arn:aws:s3:::<bucket>/resumes/*"
}]}
```

   (No ListBucket/ account-wide actions unless presign flows require List —
   the app's storage layer uses object keys directly.)
3. Set `S3_BUCKET`, `AWS_REGION`, keys in `.env.production` (endpoint unset).
4. Verification matrix (P6.3): upload, presigned download, expiry 403,
   wrong-creds 403, missing-bucket 404, delete, cross-user download denial.

## GitHub Actions — BLOCKED

Missing: commit/push authorization (tree uncommitted at HEAD `b55a12c`).
Steps: authorize → commit → push `main` → confirm CI workflow green
(typecheck/lint/API+Postgres-service tests/web/Docker build) → run manual
deploy workflow against staging → exercise rollback. No push was attempted.

## Production infrastructure — BLOCKED

Missing: host, domain, DNS, TLS cert, secrets.
Steps: provision host (2 vCPU/4GB+ baseline) → DNS A/AAAA to host →
`deploy/production.env.example` → `.env.production` with real values
(≥32-char `AUTH_SECRET`, real `WEB_ORIGIN`, Resend + S3 values above) →
`docker-compose.prod.yml` + `deploy/Caddyfile.example` with the real domain
(Let's Encrypt automatic) → scheduled `scripts/backup.sh` (cron) →
`/admin/metrics` + health checks wired to the chosen monitor.

## Closure summary

| Dependency | State | Owner action required |
| --- | --- | --- |
| Resend | BLOCKED | Key + verified domain + DNS (above) |
| AWS S3 | BLOCKED | Account + private bucket + IAM key/policy |
| GitHub Actions | BLOCKED | Push authorization |
| Prod host/domain/DNS/TLS | BLOCKED | Provision + point DNS |
| Secrets | BLOCKED | Populate `.env.production` on host (never in Git) |
