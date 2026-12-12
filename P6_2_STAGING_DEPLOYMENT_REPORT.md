# P6.2 — Staging Deployment Report

## Audit summary (P6.1 baseline verified)

P6.1 deliverables and code were re-inspected: staging compose existed but was
only ever used for ephemeral verification (project `inthubp61`, torn down);
`rollback.sh` assumed registry pulls; no repeatable deployment pipeline script
existed (CI/deploy workflows were GitHub-only and never executed); no release
metadata/previous-tag tracking on disk. P6.1 stack was cleaned up, ports free,
pre-existing `agentic-*` project present and protected.

## Persistent staging deployment (running at report time)

- **Project**: `inthub-staging` (compose base + staging override), left **running** after verification.
- **Services**: postgres 16 (named volume `inthub-staging_pgdata`), api
  (127.0.0.1:4000, image `inthub-staging-api:p6.2-b-test`), worker (same image),
  MinIO (127.0.0.1:59000, volume `inthub-staging_minio_data`, bucket
  `inthub-staging` created via `ensure-bucket.mjs`), Caddy proxy
  (8080→80 redirect, 8443→443 HTTPS internal CA, volumes for certs/logs).
- **Env**: `.env.staging` (gitignored, generated secrets on this host,
  `NODE_ENV=staging`, mock email explicitly labeled, S3 via MinIO).
- **Data**: fresh staging DB migrated 0001–0005 by entrypoint; smoke data
  (users, 1 published employer job + 314 ingested, 1 resume in MinIO) persists
  in named volumes across container recreations (proven during rollback drill).

## Deployment pipeline (`scripts/deploy-staging.sh`, executed end-to-end)

Exit 0. Stages: 1 source validation (git sha + record) → 2 typecheck →
3 lint → 4 API tests (103 pass) → 5 web tests (23 pass; jsdom classified
blocked) → 6 matching tests → 7 production build → 8 docker build
(tag `p6.2-b55a12c-202612102144`) → 9 compose+env validation →
10 migration (postgres+minio up, bucket ensured, ledger verified 0005) →
11 deploy (full stack up) → 12 health verification (direct + ledger check) →
13 smoke tests (19/19 + presigned fetch in-container) → 14 release record
(`deploy/staging-release.json`).

Two pipeline defects were found by execution and fixed: staging secrets
leaking into test processes via global env sourcing (isolated subshells now),
and host-side env validation rejecting compose-assembled `DATABASE_URL`
(validator now accepts the POSTGRES_* trio).

## Release state at handoff

- Running image: `inthub-staging-api:p6.2-b-test` (same artifact as A, retagged for the rollback drill — see release report).
- Previous tag recorded: `p6.2-b55a12c-202612102144` (deployed first by the pipeline).
- Rollback drill: B deployed → `rollback.sh` to A (healthy, counts identical) → B redeployed. Postgres/MinIO never restarted during rollback.
- Stack intentionally **left running** (persistent staging). Stop with
  `docker compose -p inthub-staging ... down` (volumes preserved).

## Verification evidence

Smoke 19/19 (register/profile/resume-to-MinIO/presign/recruiter/company/
job publish/FTS discovery/save/apply/dedupe/stage/timeline/worker
notification/RBAC-denial/session-revocation) — detail in
`P6_2_STAGING_SMOKE_TEST_REPORT.md`. Security checks in `P6_2_SECURITY_REVIEW.md`.
