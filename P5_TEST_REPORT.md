# P5 — Test Report

## Final regression (executed 2026-12-11, local PostgreSQL + Docker)

| Suite | Result |
| --- | --- |
| TypeScript (6 projects) | ✅ all Done |
| ESLint (api+web) | ✅ zero warnings |
| API tests (`DATABASE_URL` → PG15 cluster) | ✅ **95 passed, 2 skipped** (live Resend/S3 gated) — incl. new P5 security (10) + reliability (4) tests |
| Web tests (node env) | ✅ 23/23 (tokens, result, api-client) |
| matching-engine | ✅ 3/3 |
| Production build | ✅ |
| Dependency audit (`pnpm audit --prod`) | ✅ **No known vulnerabilities** (was 5: zod high + react-router ×4 → fixed by zod ^4.6.6 / react-router-dom ^7.18.3) |
| Docker build + startup + health | ✅ rebuilt P5 image; all services healthy; register flow; verification delivery `sent` (mock) |
| Migrations | ✅ clean-schema 0001–0005 + idempotency + FK (migrations suite) |
| Backup/restore | ✅ carried from P3 (re-verified in P3; scripts unchanged in P5) |
| Failure recovery | ✅ DB-down 503/recovery, storage-down 500-no-state, email-down dead-letter, worker-crash reclaim, duplicate-execution dedupe |

## jsdom DOM suite — genuine P5 attempt, still blocked

Attempted resolution end-to-end (evidence, not speculation):
jsdom 26 → collection fails (`css-color` MODULE_NOT_FOUND via cssstyle 4.6.0).
jsdom 31 → suite **collects and loads**, but all 5 tests fail rendering with
duplicate-React “invalid hook call” under Vitest 2.1.9 **and** 3.2.7 across
dedupe/alias/inline/optimizer configurations (single react@18.3.1 exists in
store — instance split is transform-pipeline, not version duplication).
Reverted to the proven jsdom 25 + vitest 2.1.9 configuration; the 5 preserved
shell tests remain `describe.skip` + excluded, with updated `/api/v1` mock
paths ready for re-enable. **Not passing; not concealed.** Unblock path:
happy-dom environment or Vitest browser mode.

## Performance evidence

See `P5_PERFORMANCE_REPORT.md` (EXPLAIN before/after: salary sort
13.9ms→0.05ms DB; skills API p50 128ms→81ms @20k rows after GIN switch;
queue claim+complete ≈3,737/s; bundle 553.7KB→515.1KB initial JS).

## Skipped tests (explicit)

1. Live Resend (`RESEND_API_KEY` absent) — UNVERIFIED.
2. Live S3 suite in default run — executed separately against S3Mock ✅
   (gated by `S3_TEST_*`); AWS endpoint itself unverified.
3. jsdom shell suite (5 tests) — blocked as above.
4. GitHub Actions runs (no runner here): CI docker job + PG-backed test
   job + deploy workflow are YAML-validated and locally equivalent-verified
   (docker build/compose config executed locally), first real CI run pending.
