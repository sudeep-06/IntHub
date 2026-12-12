# P9 — Production Readiness Report

Each carried P1–P8 limitation re-evaluated against evidence available in P9.
**No production deployment was performed or attempted.**

| Item | Class | Evidence | Exact requirement to close |
| --- | --- | --- | --- |
| Resend email (live delivery) | **BLOCKED** | Mock/unconfigured adapters verified; real-API 401 probe (P6.3); verify/reset flows suite-tested. No `RESEND_API_KEY`, no verified sending domain. | Provide Resend API key + verified domain with SPF/DKIM/DMARC, set `EMAIL_PROVIDER=resend`, `EMAIL_FROM`, then run live send + verify/reset round-trip on staging. |
| AWS S3 (live) | **BLOCKED** | S3-compatible paths verified live against MinIO (upload/presign/expiry/failure modes, P6.3 + P9 smoke). No AWS credentials/bucket exist. | Provision AWS account + bucket + IAM-scoped keys; set `S3_BUCKET`/endpoint vars; repeat P6.3 probe matrix against AWS. |
| GitHub Actions execution | **BLOCKED** | Workflows exist in the working tree (uncommitted); remote legacy CI green on old commit `b55a12c`. No push authorization has been granted in any phase. | Authorize a git push of the current tree; confirm Actions runs (CI + manual deploy workflow) green on the remote. |
| jsdom DOM test suite | **BLOCKED** | 5 shell tests preserved `describe.skip` since P5 (jsdom css-color load failure; jsdom 31 duplicate-React under Vitest 2/3 despite dedupe/alias/inline attempts). | Adopt Playwright (browser) for DOM acceptance, or complete a Vitest/jsdom/React dedupe fix; then un-skip and run in CI. |
| Container image size (~945MB) | **PARTIAL** | Images build and run healthy; size is not a functional blocker. | Optional: prune dev deps / tighten Dockerfiles; re-run pipeline smoke. |
| Single-instance rate limiting | **PARTIAL** | In-process limiters verified; queue/DB already externalized. | Add Redis-backed limiter (seam exists) when running >1 API replica. |
| Large-corpus search scalability | **PARTIAL** | Measured at 20k rows (P8): deduped page queries 0.04–0.06ms index scans, FTS p50 54ms @12-way. FTS relevance still sorts the match set. | Materialized rank column or partial index when corpus approaches ~200k+; re-benchmark. |
| Core marketplace (auth, jobs, applications, notifications, worker, staging stack) | **PASS** | P9 acceptance: full suites green, staging smoke 19/19, lifecycle E2E 25/25, backup/restore + rollback drills (P6.2/P6.6). | — |

## Production activation checklist (exact outstanding blockers)

1. Resend: API key + verified domain (SPF/DKIM/DMARC) → set env → live verify/reset test.
2. AWS: account, bucket, IAM keys → set `S3_*` env → credential/bucket/presign probe matrix.
3. Git: authorize commit + push → confirm GitHub Actions CI and deploy workflow execute green.
4. Tests: Playwright or jsdom fix → un-skip DOM suite in CI.
5. Ops (non-blocking): image slimming; Redis rate-limit store before multi-replica; materialized FTS rank before ~200k jobs.

Until items 1–3 are supplied by the account holder, production verdict cannot
be unconditional PASS — hence **PASS WITH LIMITATIONS** for P9.
