# P12 Dependency Closure Report

**No prerequisite was closed in P12.** Each remains BLOCKED for the same
verified reason: the credential/resource/authorization does not exist in
this environment. Presence was checked once (no repeated retries per
constraints); values were never read or printed.

| Prerequisite | State | Exact closure step (owner) |
| --- | --- | --- |
| Resend API key | BLOCKED | Create key in Resend dashboard; place only in host `.env.production` |
| Resend verified domain + SPF/DKIM/DMARC | BLOCKED | Add domain; publish Resend's SPF TXT, 3 DKIM CNAMEs, DMARC TXT (`p=none` → tighten); wait for Verified |
| AWS S3 private bucket | BLOCKED | Create bucket (Block Public Access), region-pinned |
| AWS IAM least-privilege | BLOCKED | IAM user with Put/Get/DeleteObject on `<bucket>/resumes/*` only |
| GitHub push authorization | BLOCKED | Explicitly authorize commit+push of current tree (HEAD `b55a12c`); then CI executes |
| Production host + domain + DNS | BLOCKED | Provision host; A/AAAA records; Caddyfile domain for Let's Encrypt |
| Production secrets | BLOCKED | Populate `.env.production` on host from `deploy/production.env.example` (≥32-char AUTH_SECRET etc.) |
| Deployment authorization | BLOCKED | Explicit go-ahead naming the production host |

Full step-by-step runbooks with the exact IAM policy JSON and DNS record
shapes are in `P11_EXTERNAL_DEPENDENCY_CLOSURE.md` (unchanged, still accurate).

## What "closed" will require as evidence (not assumptions)

- Resend: provider-confirmed `sent` ledger rows + delivered verification/
  reset/notification emails to real inboxes.
- AWS: upload→presign→download→expiry-403→delete against the real bucket.
- GitHub: green Actions runs on the pushed SHA (CI + deploy workflow).
- Infra: production `/health/ready` over HTTPS on the real domain, shell CSP
  header check, scheduled backup observed firing.

Until the owner supplies the items above, closure is impossible by design —
the system correctly refuses to fake it (mock email is rejected by the
production env validator; no credentials exist to misuse).
