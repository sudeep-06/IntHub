# P11 Initial Audit (read-only verification, 2026-12-11)

Re-verified against the actual environment (P10 reports treated as claims to
check, not facts to assume):

## Blockers — all still present, none assumed resolved

- **Resend**: `RESEND_API_KEY` absent from shell env and from `.env`/`.env.production`
  (neither file exists) and empty in `.env.staging`. No verified domain evidence.
- **AWS S3**: `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`/`AWS_SESSION_TOKEN`/
  `S3_BUCKET` absent from shell env. `.env.staging` sets an `S3_BUCKET` name
  for the **MinIO** staging backend — not AWS credentials; no AWS account evidence.
- **GitHub Actions**: tree still uncommitted (HEAD `b55a12c`, 210 dirty paths);
  no push/deploy authorization exists in this session. Remote defined, unused.
- **Production infrastructure**: no host, domain, DNS, or `.env.production`
  exists anywhere in the workspace. `deploy/production.env.example` is a
  placeholder template only.

## Baseline state (verified live)

- Staging stack was found down (Docker/Colima stopped between sessions);
  after `colima start`, all 5 services auto-recovered healthy
  (restart: unless-stopped), readiness `{"ok":true,"db":"up","jobs":635}`,
  migration ledger `0009_dedupe_partial.sql`, release tag
  `inthub-staging-api:p6.2-b55a12c-202612111524` (previous tag retained).
- P10-final state remains the code baseline: Playwright 12/12, smoke 19/19,
  API 126 passed/2 skipped, CSP shell defect fixed.

## Executable P11 work (no credentials needed)

1. Fresh pre-deployment backup of staging + archive verification.
2. Production env-validation suite (fail-fast rules) re-run.
3. Full local regression + browser suite re-run on the frozen baseline.
4. Provisioning runbooks with exact DNS/IAM/host steps for every blocker.
5. Deployment/post-deployment reports recording NOT EXECUTED status honestly.
