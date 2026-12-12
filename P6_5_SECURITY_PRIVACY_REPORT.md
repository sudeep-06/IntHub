# P6.5 — Security & Privacy Review

## Data inventory

| Data | Store | PII class | Access control | Retention (current behavior) |
| --- | --- | --- | --- | --- |
| Account (email, name, password hash) | PG `users` | Direct identifier | Self/admin; generic login errors | Until deletion (soft-delete) |
| Sessions | PG `sessions` (hashed tokens) | Credential | Owner only (httpOnly cookie) | 30d expiry, revocable |
| Candidate profile/education/experience/certs/photo | PG + object storage | Personal data | Visibility-gated (public/companies/private); contact only to self/admin/related recruiter | Account lifetime |
| Resumes (files) | Private object storage (MinIO/S3) | Sensitive personal data | Owner + related recruiters via 5-min presigned/HMAC URLs; audit-logged issuance | Account lifetime; revoke on delete path |
| Applications + internal notes | PG | Personal + confidential recruiter notes | Candidate sees own (notes stripped); recruiters own-company only | Preserved historically (by design) |
| Email deliveries | PG ledger (no bodies/tokens) | Metadata | Admin only | Indefinite (recommend 12mo prune — not automated) |
| Audit logs | PG | Operational | Admin only | Indefinite (recommend ≥1y retain) |
| Notifications | PG | Behavioral | Recipient only | Indefinite (recommend 12mo prune) |
| Background jobs | PG (payloads may contain invite tokens) | Sensitive in transit | Admin listing excludes payloads | Terminal rows retained for forensics |

## Rights & lifecycle (implemented)

Access/export: `GET /users/me/export` (own data JSON). Erasure: soft-delete
account (sessions revoked, login blocked; hard purge of rows+objects is an
ops procedure — recommended ≤30d automated purge, **not yet implemented**).
Consent/preferences: alerts toggle + match settings (no granular per-event
email opt-out yet — gap). No analytics/trackers; CSP blocks third-party origins.

## Security posture (re-verified P6.5)

AuthN/RBAC/IDOR/CSRF/CORS/rate-limit suites green; dependency audit clean;
secrets env-only (staging secrets in gitignored `.env.staging`); SHA-pinned
CI actions with least-privilege permissions; storage private with expiring
signed URLs; audit log on sensitive ops. No legal-compliance claim is made
(GDPR/CCPA assessment requires counsel + the credential-gated items in
`P6_5_EXTERNAL_INTEGRATIONS_REPORT.md`); this document is an engineering
inventory, not legal advice.
