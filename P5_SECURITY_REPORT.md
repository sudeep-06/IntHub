# P5 — Security Report (OWASP-oriented assessment)

## Findings fixed in P5

| Finding | Fix |
| --- | --- |
| Weak password policy (≥8 length-only) | Register/reset now require ≥10 chars with letter+digit (Zod refine); login stays permissive for legacy passwords. Frontend hints updated. |
| Multer upload errors returned 500 | `LIMIT_FILE_SIZE` → 413, other MulterErrors → 400 (`VALIDATION_FAILED`) |
| External links unsanitized (`javascript:` possible via provider/employer URLs) | `safeExternalUrl()` (http/https only) applied to job/application/company links |
| 5 dependency vulnerabilities (zod high, react-router ×4) | Upgraded zod ^3→^4.6.6 (patched line), react-router-dom ^6→^7.18.3; `pnpm audit --prod` now **clean**; full suites pass on new versions |

## OWASP Top-10-style assessment (verified by tests)

- **Broken Access Control**: IDOR suite — cross-candidate resume token/download 403, unrelated-recruiter resume 403 vs related-recruiter 200, candidate internal-notes write 403, non-member logo upload 403, admin endpoints 403 for non-admins, company/job ownership re-checked server-side (P2 suites). Company verification self-approval refused even for member-admins.
- **Cryptographic failures**: scrypt passwords, SHA-256 hashed session/auth/invite tokens, HMAC signed download tokens with expiry (tamper → 401, expired → 401, tested), Secure cookies in production, TLS assumed at proxy (samples provided).
- **Injection**: parameterized Drizzle/SQL everywhere; probes (`' OR 1=1 --` in search + login) treated as data/rejected by validation; FTS uses bound `plainto_tsquery` parameters.
- **Insecure design**: per-resource authorization in services; idempotent application/email flows; rate limits (auth 20/15min default, API 300/min) verified 429 behavior (P4 foundation tests).
- **Security misconfiguration**: helmet headers on API (CSP/HSTS/nosniff verified live via container curl), web CSP `connect-src 'self'`, CORS restricted to `WEB_ORIGIN`, mutation Origin guard (CSRF) tested 403 cross-origin vs same-origin allowed.
- **Vulnerable components**: `pnpm audit --prod` → **No known vulnerabilities found** (after P5 upgrades). Secret scan of source: clean (no keys in repo).
- **Integrity failures**: migrations transactional+ledgered; backup SHA-256 + restore verification (P3/P4); audit log on sensitive ops.
- **Logging failures**: structured logs with correlation IDs; secrets/tokens/resume contents never logged (delivery metadata excludes bodies/tokens; admin job listing excludes payloads).
- **SSRF**: provider fetches fixed-host server-side only; user-supplied URLs are never fetched server-side; external links scheme-filtered.
- **XSS**: all user/provider text rendered as React text nodes; stored `<script>` probe round-trips as inert JSON data; no `dangerouslySetInnerHTML` on job/user content (grep-verified pattern from P2).

## Session/account lifecycle

Logout revocation, password-change/reset revocation of all sessions,
suspended/deleted users rejected at `attachUser` on every request
(tested), soft-delete account + export (P2), email verification tokens
single-use/expiring.

## Residual risks

In-memory rate limiting (single instance), presigned-URL bearer nature
(5-min, by design), invite token returned to inviter until email delivery
is confirmed live, jsdom DOM-test coverage gap (test risk, not runtime).
