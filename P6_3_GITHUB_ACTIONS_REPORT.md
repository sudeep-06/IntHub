# P6.3 — GitHub Actions Report

**Status: BLOCKED for execution of current workflows — push prohibited.**
Remote state verified read-only via authenticated `gh` (account `sudeep-06`).

## Remote state (verified)

- Repo `sudeep-06/IntHub` is public, default branch `main`,
  last push 2026-12-10T06:59Z (pre-P1 commit `b55a12c` state in this repo's history).
- A `CI` workflow exists remotely (from that older commit) with a recent
  **successful** run (48491882610, 22s) — legacy workflow only.
- Current `ci.yml` (PG-backed tests, docker job) and `deploy.yml` exist
  **only in the local working tree** (all P1–P6.3 work is uncommitted, per
  standing no-commit/no-push instructions). GitHub therefore cannot execute
  them: `workflow_dispatch`/push triggers require the files on the default
  branch. This is an instruction blocker, not a workflow defect.

## Hardening applied in P6.3 (local, ready to push)

- All third-party actions pinned to full commit SHAs (resolved via GitHub
  API): checkout `11d5960a…` (# v4), setup-node `49933ea5…` (# v4),
  pnpm/action-setup `b906affc…` (# v4), upload-artifact `ea165f8d…` (# v4),
  docker/login-action `c94ce9fb…` (# v3), docker/build-push-action
  `10e90e36…` (# v6), appleboy/ssh-action `0ff4204d…` (# v1).
- `ci.yml` gains top-level least-privilege `permissions: contents: read`
  (deploy workflow already scopes contents:read + packages:write).
- CI and deploy credentials remain separate: CI uses no secrets (test DB
  password is a throwaway CI-only value); deploy uses GHCR token +
  environment-scoped SSH secrets, manual dispatch only, never on push
  (no production deploys without explicit human trigger + environment approval).
- YAML validated locally (`yaml.safe_load` both files) after pinning.

## Local equivalence evidence (executed here, not on GitHub)

Every CI step has a locally executed counterpart: pnpm install (frozen
lockfile via builds), typecheck 6/6, lint, banned-phrase grep (CI shell),
`pnpm audit`, PG-backed test suites (103 API pass against local PG16-
equivalent cluster), web/matching tests, production build, `docker build`,
`docker compose config` (base+prod+staging), `validate-env.sh` smokes, and
the deploy pipeline itself (`deploy-staging.sh`, P6.2) mirrors workflow
stages 1–14. jsdom DOM suite remains classified blocked in CI too (P5
evidence); CI web job runs the node-environment suites.

## Closing evidence required

One push of the current tree to `main` (or PR) → CI run page showing
typecheck/lint/test(PG)/docker/build jobs green → then a manual
`workflow_dispatch` deploy to the staging environment with a second
(synthetic) tag to prove the pipeline end-to-end. Until instructed to push,
GitHub execution stays **BLOCKED — unverified**, honestly classified.
