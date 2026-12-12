# P6.6 — Security Validation (production-focused, live-verified)

| Control | Validation | Result |
| --- | --- | --- |
| Authentication | scrypt passwords, ≥10-char letter+digit policy (register/reset), generic login errors | ✅ suites + live |
| Email verification gate | `REQUIRE_EMAIL_VERIFICATION=true` (prodlocal): login 403 until verified; token single-use/expiring | ✅ live E2E |
| Password reset | Anti-enumeration forgot endpoint; token consumption revokes all sessions | ✅ suites |
| Session security | HttpOnly+SameSite=Lax+**Secure** (prod mode verified via Set-Cookie), hashed tokens, 30d expiry | ✅ live |
| Session revocation | Logout, suspend, reset — immediate rejection | ✅ live + suites |
| RBAC / tenant isolation | Candidate/recruiter/admin boundaries; company membership checks; verification self-approval refusal | ✅ suites + E2E |
| IDOR | Cross-user resume/application/profile/company probes → 403/404 | ✅ P5 suite, unchanged |
| CSRF | Origin guard (403 cross-origin mutations, tested) + SameSite | ✅ |
| CORS | Allowlist-only reflection (evil origin never reflected, P6.2 live) | ✅ |
| Rate limiting | Auth/API limiters (429 suites); staging/prod defaults | ✅ (single-instance caveat) |
| Resume privacy | Private storage; presigned 5-min URLs issued post-authorization; expired → 403 (live MinIO) | ✅ |
| Secrets | Env-only, gitignored, never logged/printed; scan clean; CI secret-free | ✅ |
| Audit logging | Sensitive ops logged (verification, moderation, retries, downloads); admin-verified live | ✅ |
| Account deletion / export | Soft-delete + JSON export endpoints live (P2) + suites | ✅ |
| Privacy/retention | Inventory in `P6_5_SECURITY_PRIVACY_REPORT.md`; retention automation gap noted | ⚠️ documented gap |
| Dependency audit | `pnpm audit --prod` → No known vulnerabilities | ✅ |

No regulatory-compliance claim is made (no legal review performed).
Residual risks: bearer presigned URLs (5-min TTL), in-memory rate limiting,
mock email permitted (warned) in staging only — forbidden in production by validator.
