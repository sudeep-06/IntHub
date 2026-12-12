# P6.4 — Security Audit

Scope: live staging stack + automated suites (P5 security suite re-run green
within the 104-test API run; no P6.4 code changes to authz logic).

## Verified live on staging (executed P6.4/P6.2/P6.1)

| Control | Evidence |
| --- | --- |
| HTTPS + HSTS/nosniff/CSP headers via Caddy proxy | curl header dump (P6.2) ✅ |
| Secure session cookie (staging = production-like) | `Set-Cookie: HttpOnly; SameSite=Lax; Secure` ✅ |
| CORS allowlist | Evil-origin preflight returns only configured origin, never reflected ✅ |
| Admin protection | Unauthenticated integrations health → 401; candidate → 403 (E2E) ✅ |
| Session revocation | Logout (E2E), suspend (E2E: existing session 401 + login 401), password reset (suites) ✅ |
| IDOR (resumes/applications/companies) | P5 security suite green (403 cross-user, tampered/expired signed tokens 401) ✅ |
| Tenant isolation | Recruiter only own-company applicants/jobs; candidate contact gated by relation+visibility ✅ |
| Storage privacy | MinIO anonymous GET → 403; presigned URLs 5-min, post-authorization issuance ✅ |
| Rate limiting | Auth/API limiters active (429 suites); staging uses defaults ✅ |
| CSRF | Origin guard 403 cross-origin mutations (P5 suite) ✅ |
| Secrets | None in source/env templates/logs/release record; `.env.staging` gitignored; scan clean ✅ |
| Dependency audit | `pnpm audit --prod` → No known vulnerabilities ✅ |

## Secret-management posture for activation

- Resend key → host env/secret manager only; never frontend or repo.
- AWS → IAM least-privilege credentials via env chain/instance role; no keys in code.
- GitHub → CI uses no real secrets; deploy uses environment-scoped SSH/GHCR secrets; actions SHA-pinned; CI `contents: read`.
- Rotation: AUTH_SECRET rotation invalidates signed URLs only (sessions unaffected); DB/storage creds rotate via env + rolling restart.

## Residual risks

Bearer-style presigned URLs (5-min TTL, by design); mock email in staging
must never reach production (validator forbids); in-memory rate limiting
(single instance); jsdom coverage gap (test risk only).
