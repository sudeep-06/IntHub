# P6.6 Initial Audit (verified 2026-12-11)

## Credential & authorization availability (presence-only, no values printed)

| Item | Available? | Evidence |
| --- | --- | --- |
| Resend API key / verified domain | ❌ No | `RESEND_API_KEY`, `RESEND_TEST_TO` unset in shell and `.env.staging`; no domain provisioned |
| AWS credentials / bucket | ❌ No | `AWS_*` unset; no `~/.aws/credentials`; no bucket/region selected |
| GitHub push authorization | ❌ Not granted | `gh` is authenticated (sudeep-06) but P6.6 constraints forbid unauthorized push; HEAD remains `b55a12c` with all P1–P6.5 work uncommitted (159 dirty paths). No explicit push instruction exists in this phase's text (Phase 4 is conditional). |
| Production host/domain | ❌ None | No DNS, no VM, no production env file (`.env.production` absent by design) |

## Baseline state (verified)

- Persistent staging stack (P6.2) still running healthy ~8h uptime:
  api/worker/postgres/minio/proxy healthy, readiness 200 via HTTPS proxy, jobs=398.
- Regression baseline (P6.5): typecheck 6/6, lint clean, API 104 pass / 2
  live-gated skips, web 23/23, matching 3/3, build pass, audit clean.
- Known blockers carried from P6.4/P6.5: Resend live, AWS live, GitHub
  execution, jsdom DOM suite (duplicate-React; evidence in P5 audit).

## P6.6 execution plan (no production deployment without credentials/authorization)

1. Production-configuration verification stack locally (project
   `inthub-prodlocal`, NODE_ENV=production, REQUIRE_EMAIL_VERIFICATION=true,
   honest unconfigured email, MinIO S3, Caddy internal TLS) — explicitly a
   verification environment, torn down after evidence capture; staging preserved.
2. Resend/AWS/GitHub: BLOCKED with exact provisioning/authorization steps
   (no fabricated activations).
3. Database: fresh-DB migration proof (0001–0005), pre-seed backup,
   isolated restore drill with timing (RTO/RPO evidence).
4. Marketplace E2E on prod-config stack incl. verification gate + full
   lifecycle to HIRED; security checks (Secure cookies prod mode, CORS,
   admin 401, signed URL expiry discipline from suites).
5. Performance quick measurements on prod-config stack.
6. Rollback drill (tag A→B→rollback A→redeploy B) on prod-local stack.
7. Regression suites; 10 deliverables; verdict (expected READY WITH
   LIMITATIONS unless credentials materialize — they have not).
