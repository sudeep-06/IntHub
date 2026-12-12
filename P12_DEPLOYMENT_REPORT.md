# P12 Deployment Report

## Status: NOT EXECUTED — prerequisites unavailable

No production deployment was performed in P12. Phase 3 of the brief is
explicitly conditional ("Only after prerequisites are satisfied") and none
of the five prerequisites is satisfied (see Dependency Closure Report).
No host was contacted, no image pushed anywhere, staging untouched except
for the Docker-context correction noted in the audit (context switch only;
no container/data changes).

## Deployment readiness (all prepared, none executed)

- Versioned image exists and is rollback-paired:
  current `inthub-staging-api:p6.2-b55a12c-202612111524`, previous
  `...202612110722` retained.
- Migrations: entrypoint ledger apply, current `0009_dedupe_partial.sql`,
  restore-verified schema in P12 drill.
- Pre-deployment backup: taken fresh in P12 and catalog-verified
  (see Backup/Restore Report) — this is the exact artifact class a real
  deployment would snapshot first.
- Config: `docker-compose.prod.yml`, `deploy/Caddyfile.example`,
  `deploy/production.env.example`, env validators test-proven (5/5 in P11).
- Smoke tooling: HTTP smoke + Playwright parameterized by base URL.

## When prerequisites arrive (sequence, from P11/P10 guides)

1. Validate `.env.production` (`scripts/validate-env.sh`, fail-fast rules).
2. Fresh backup + isolated-restore verification on the target DB host.
3. Deploy tagged image via prod compose; migrations at entrypoint; verify ledger.
4. Verify API/frontend/DB/worker/storage over HTTPS on the real domain.
5. Live provider probes (Resend deliveries, AWS object ops).
6. Production smoke (19 checks) + browser suite (12) against the domain.
7. Record release (tag/previousTag/migration); confirm rollback bootability.

Until step 1's inputs exist, deployment remains NOT EXECUTED by design.
