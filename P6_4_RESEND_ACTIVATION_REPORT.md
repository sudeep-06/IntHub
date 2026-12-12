# P6.4 — Resend Activation Report

**Status: BLOCKED — no credentials available. Adapter verified; live delivery NOT executed.**

## Availability evidence (presence-only, re-checked P6.4)

- `RESEND_API_KEY`: unset in shell env and in `.env.staging` (0 matches).
- No Resend account/domain provisioned on this host; staging runs
  `EMAIL_PROVIDER=mock` explicitly (validator-warned for staging).

## What is verified (unchanged adapters, re-confirmed)

- Provider connectivity + auth enforcement against the **real** Resend API:
  fake key → `401 {"message":"API key is invalid"}` (P6.3 probe; nothing sent).
- Contract: Bearer auth, `Idempotency-Key` per delivery, message-id required
  for `sent`, timeout/401 → throw (never fake-sent) — unit-tested (P4/P6.3).
- Delivery ledger lifecycle, retries→dead-letter, duplicate prevention (suites green).
- Mock-mode staging flows end-to-end (verification token issued → verified
  in P6.4 E2E: `emailVerified=true`).

## Exact provisioning checklist (closes the blocker)

1. Create Resend account; add sending domain (e.g. `send.<domain>` or apex per dashboard).
2. Publish DNS records **exactly as generated in the Resend dashboard**:
   - DKIM: 3 CNAMEs under `resend._domainkey` pointing to Resend's `*.resend.email` targets.
   - SPF: TXT on the sending subdomain: `v=spf1 include:amazonses.com ~all` (merge if a record exists).
   - MX: `10 feedback-smtp.<region>.amazonses.com` (per dashboard) for bounce handling.
   - DMARC: TXT at `_dmarc.<domain>`, start `v=DMARC1; p=none;` → soak → `quarantine`/`reject`.
3. Wait for Resend domain status = Verified.
4. Set on staging: `RESEND_API_KEY`, `EMAIL_FROM=IntHub <no-reply@<verified-domain>>`,
   `EMAIL_PROVIDER=resend`, `APP_BASE_URL=https://<staging-domain>`; restart api/worker.
   (Production additionally forbids mock via validator.)
5. Evidence to capture: gated live test green
   (`RESEND_API_KEY`+`RESEND_TEST_TO` in `tests/email-auth.test.ts`), one
   register→verify and one forgot→reset round-trip with delivery rows
   `status=sent, provider=resend` + provider message ids, inbox receipts.
6. Follow-up (separate): consume Resend webhooks for bounce/complaint state.

No bulk mail was sent; no delivery is claimed beyond the mock-labeled
staging deliveries (provider='mock').
