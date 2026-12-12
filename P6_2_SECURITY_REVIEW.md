# P6.2 — Staging Security Review (live-verified)

| Control | Verification (executed) | Result |
| --- | --- | --- |
| HTTPS enforcement | Caddy `tls internal` on 8443; HTTP 308 → HTTPS | ✅ |
| HSTS | `Strict-Transport-Security: max-age=31536000; includeSubDomains` via proxy | ✅ |
| Security headers | CSP (`default-src 'none'` API), nosniff, referrer-policy via proxy | ✅ |
| Secure cookies | Login/register `Set-Cookie` includes `HttpOnly; SameSite=Lax; Secure` (staging = production-like) | ✅ |
| CORS | Preflight with `Origin: https://evil.example` returns configured origin only (`https://localhost:8443`), evil origin never reflected | ✅ |
| Admin route protection | Unauthenticated `/admin/integrations/health` → 401; candidate → 403 (smoke) | ✅ |
| Session expiration/revocation | Logout revokes (smoke); reset/suspend revocation (suites) | ✅ |
| Rate limiting | Auth limiter active (429 behavior suite-tested P4/P5); staging env uses default limits | ✅ |
| PostgreSQL exposure | Bound `127.0.0.1:55432` only (docker ps) | ✅ |
| Storage admin exposure | MinIO API bound `127.0.0.1:59000`; console port unpublished; bucket private (anonymous GET 403 in P6.1) | ✅ |
| Secrets in logs/artifacts | Release record secret-free; scripts log no credentials; `.env.staging` gitignored (verified `git check-ignore`) | ✅ |
| Proxy forwarded headers | `trust proxy` set (1 hop: Caddy); client IP handling via X-Forwarded-* at proxy | ✅ (config-verified) |
| Request size limits | API JSON 256kb; uploads MIME+size caps (P5 suite) | ✅ |

Residual notes: HTTPS uses Caddy internal CA for localhost (browser warning
expected locally — real staging domain gets public CA per deployment guide);
proxy ports 8080/8443 bind 0.0.0.0 by design (they are the public ingress;
restrict at host firewall for internet-facing staging).
