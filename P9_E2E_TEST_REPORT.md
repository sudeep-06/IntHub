# P9 — End-to-End Test Report

All executions below were run live in this phase; outputs quoted from actual runs.

## 1. Full local regression (isolated test PostgreSQL)

- TypeScript: 6/6 packages done. ESLint: clean (web + api).
- Tests: API **125 passed / 2 skipped** (live Resend/S3-gated, honestly
  skipped), web **23/23**, matching-engine **6/6**.
- `pnpm audit --prod`: no known vulnerabilities.
- Production build: all packages + web build pass.

## 2. Staging smoke (persistent stack, unique accounts per run)

`node scripts/staging-smoke.mjs` → **19/19 PASS** ("STAGING SMOKE: ALL PASS"):
readiness, candidate register/profile/resume upload to MinIO, download-token
issuance, recruiter register, company create, job draft+publish, FTS
discovery, save/list, apply, duplicate prevention, stage advance, timeline,
worker notification delivery, admin 403 for candidate, logout revocation.

## 3. P9 focused lifecycle E2E (staging, isolated p9-* accounts)

Custom script driven over HTTP against staging: **25/25 PASS** — register,
profile, skill, saved search, recruiter+company, job publish, FTS discovery,
save, apply, duplicate-same-id, invalid `applied→hired` jump rejected (400),
candidate stage-set rejected (403), full chain to **HIRED**, 6-entry chained
timeline, internal-notes absence in candidate reads, worker status
notification, withdraw-after-hired rejected (400), test job **closed** and
verified absent from public search afterwards.

## 4. Marketplace integrity probe (staging DB, read-only)

Published jobs = 628; **0** with missing company attribution. Sources:
Arbeitnow 605 + Remotive 14 (authorized feed ingestion; company_name carried
from provider, fingerprint-deduped) and `inthub` 9 (employer jobs linked to
registered companies). No synthetic/benchmark rows exist in staging (load
seeds were truncated from the disposable test DB in P8).

## 5. Failure recovery (covered by suites, not re-drilled destructively in P9)

DB-outage readiness 503 + recovery (reliability suite), storage-outage honest
500s, email fail/dead-letter, worker retry/backoff/stale-reclaim (worker +
queue-observability suites), backup/restore and rollback drills from
P6.2/P6.6 remain the cited evidence (stacks unchanged since).

Skipped ≠ passed: the 2 live-gated API tests (real Resend send, real S3) are
reported as skipped throughout; jsdom DOM suite remains blocked (see UX report).
