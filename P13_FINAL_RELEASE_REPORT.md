# P13 Final Release Report — External Dependency Closure & Production Activation

## Verdict: BLOCKED

Phase 1 inventory (presence-only, no values read, no provider retries)
confirms **nothing has been provisioned since P12**: no Resend key or
verified domain, no AWS account/bucket/IAM (no CLI, no credentials file),
no `.env.production`, no production host/domain/DNS, and no explicit
push/deployment authorization in this session (a local `gh` config file
exists; that is not authorization, and no push was attempted per Rule 8).
Phases 3–5 (integration verification, production backup/deployment/
migration/E2E, rollback on production) are therefore **not executable** and
were not faked. The P1–P12 engineering baseline remains complete and
verified; per instructions, already-passing tests were not repeated (no
code changes since the green P12 run).

## Evidence

- Inventory: all credential env vars absent; `.env`, `.env.production`,
  `.env.local` absent; `~/.aws/credentials` absent; `aws`/`resend` CLIs not
  installed; git HEAD `b55a12c`, tree uncommitted.
- Staging (preserved, untouched): `{"ok":true,"db":"up","jobs":754}`,
  Docker context `colima`, release `p6.2-b55a12c-202612111524`.
- Baseline evidence carried from P12 (same code, no changes since):
  typecheck 6/6 · API 126 passed/2 skipped (live-gated) · web 23/23 ·
  Playwright 12/12 · smoke 19/19 · backup→isolated-restore drill passed
  (~1s, counts matched).
- Phase 2 deliverable: `P13_PROVISIONING_RUNBOOK.md` — exact DNS (SPF/DKIM/
  DMARC), IAM policy JSON, host/env/TLS steps, and per-item verification
  probes for all five blockers.

## Unresolved blockers (owner-supplied prerequisites)

1. Resend API key + verified sending domain with SPF/DKIM/DMARC published.
2. AWS account + private bucket + least-privilege IAM key.
3. Explicit commit/push authorization → GitHub Actions execution.
4. Production host + domain/DNS + on-host `.env.production` secrets.
5. Explicit deployment authorization naming host + release tag.

## What execution looks like once unblocked

Runbook §5: validate env → pre-deploy backup + isolated-restore check →
deploy tagged image (`docker-compose.prod.yml`, migrations at entrypoint) →
live Resend/AWS probe matrices → production smoke + browser suites on the
real domain → rollback drill → release record. Operator time once
credentials exist: under one hour plus DNS propagation.

## Constraints honored

No architecture changes, no features, no fabricated evidence, no secrets
exposed, no retries against unavailable providers, no commits/pushes,
staging and data preserved, no redundant test repetition.

**Final verdict: BLOCKED** — closure requires the five owner-controlled
prerequisites above; the codebase needs no further engineering. See
`P13_PROVISIONING_RUNBOOK.md` for the exact, ready-to-execute steps.
