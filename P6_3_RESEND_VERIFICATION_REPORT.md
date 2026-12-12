# P6.3 — Resend Verification Report

**Status: BLOCKED for live delivery — no credentials available. Provider
connectivity and failure behavior verified live; no email was sent.**

## Credential evidence (presence-only, values never printed)

- `RESEND_API_KEY`: unset in shell env, absent from `.env.staging` and all
  env templates (placeholders only).
- No Resend account/domain is configured on this host.

## Live probe executed (real Resend API, fake key — sends nothing)

```
POST https://api.resend.com/emails   Authorization: Bearer re_invalid_test_key_do_not_use
→ HTTP 401  {"message":"API key is invalid","name":"validation_error","statusCode":401}
```

Conclusions: network egress to Resend works; authentication is enforced by
the provider; our `ResendProvider` maps non-2xx to a thrown error, so an
invalid key can never produce a `sent` delivery (delivery-ledger test with
stubbed 401 confirms status=`failed`, empty provider message id).

## Failure handling verified

| Failure | Behavior |
| --- | --- |
| Invalid credentials (real API 401 probe) | Provider rejects; delivery records failure, retries via queue, never `sent` |
| Provider timeout | `ResendProvider` aborts at 15s; timeout test added (P6.3) rejects as error |
| Unverified sender domain | Cannot be exercised without an account; by construction Resend returns 403/422 → same throw path → delivery `failed`/`dead`, never `sent`. **Live domain verification: BLOCKED** |
| Duplicate delivery attempt | Delivery-row idempotency + provider `Idempotency-Key` + skip-if-sent (tested) |

## Exact blockers & closing evidence required

1. Create Resend account + API key (full-access or sending-scoped).
2. Add sending domain; publish Resend's DNS records: 3 DKIM CNAMEs
   (`resend._domainkey`), SPF TXT (`v=spf1 include:amazonses.com ~all` on the
   subdomain Resend specifies), MX + DMARC (`_dmarc` TXT, at minimum
   `p=none` monitoring → `quarantine`/`reject` after soak).
3. Set `RESEND_API_KEY`, `EMAIL_FROM` (domain-aligned), `APP_BASE_URL=https://<domain>`.
4. Run gated live test (`RESEND_API_KEY`+`RESEND_TEST_TO`): expect provider
   message id + inbox receipt; then one register→verify and one
   forgot→reset round-trip against staging; capture delivery rows `sent`
   with `provider='resend'`.
5. Bounce/complaint webhooks are not yet consumed (acceptance-tracking only).
