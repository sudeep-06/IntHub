# P6.6 — Deployment Report

## Release artifact

- Image: `inthub-staging-api:p6.6-b55a12c-202612110605` (built by the
  prodlocal compose build from the current tree; git SHA `b55a12c` is the
  last commit — all P1–P6.6 work remains uncommitted by instruction).
- Previous tag retained locally for rollback: same tag retagged
  `p6.6-b-test` during the drill; both tags removed with the prodlocal
  teardown (GitHub/GHCR publication did not occur — no push authorization).

## Deployment sequence executed (prodlocal verification deployment)

1. Preflight: env file generated (gitignored), compose config validated
   (base+staging+prodlocal), `validate-env.sh` production rules pass
   (https URLs, ≥32-char secret, S3_BUCKET set; mock email replaced by
   honest unconfigured auto-selection in production mode).
2. Postgres + MinIO up (health-gated) → bucket ensured → full stack up →
   entrypoint applied migrations 0001–0005 on the fresh DB (ledger verified).
3. Health: direct + via Caddy HTTPS both 200; worker healthy.
4. Smoke/E2E: 22/22 (see marketplace report).
5. Backup → isolated restore drill (373KB, ~1s restore, counts verified).
6. Rollback drill: B deployed → `rollback.sh` to A (healthy, counts
   identical users=3/jobs=315, postgres/minio untouched) → B redeployed.

## Gates that prevent a bad release from replacing a healthy one

Build/test stages run before any container is touched (pipeline aborts
non-zero — demonstrated in P6.2 first run); deploy only recreates api/worker;
health loop gates success; rollback restores the previous tag. Migrations
are forward-only and never auto-reversed.

## Teardown (after evidence capture)

Prodlocal project removed (`down` + exact-name volume/image removal);
persistent staging (P6.2) verified untouched and still healthy
(readiness 200 via proxy, jobs=398). No production deployment was performed
or claimed anywhere in this phase.
