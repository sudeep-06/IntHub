# P6.3 — Known Limitations

## Blocked live verifications (no credentials/access — exact unblock steps in respective reports)

1. **Resend live delivery** — needs API key + verified domain (SPF/DKIM/DMARC).
   Until then staging email is mock/unconfigured-honest; production posture
   dead-letters rather than fakes delivery.
2. **AWS S3** — needs account, private bucket, least-privilege IAM credentials.
   MinIO path is live-verified; AWS endpoint behavior is SDK-identical but unproven.
3. **GitHub Actions execution of current workflows** — needs a push (prohibited
   this phase); remote legacy CI on the old commit is green. SHA-pinned +
   least-privilege workflows are ready to run on first push.
4. **jsdom DOM suite** — duplicate-React blocker (P5 evidence); node-env web
   suites pass. Next step remains happy-dom / Vitest browser mode.

## Carried limitations (P1–P5)

In-memory rate limiting/cache (single instance); ~945MB image; no PITR;
no email webhooks (bounce/complaint state not consumed); invitation token
still returned to inviter alongside the emailed link (transitional);
presigned URLs are bearer artifacts (5-min TTL, by design).

## Operational notes for next phase

- Provisioning order when credentials arrive: Resend domain DNS → env keys on
  staging → gated live tests → AWS bucket/IAM → gated S3 suite → push →
  watch first CI + manual deploy dispatch to staging environment.
- Staging (P6.2 stack) remains running with mock email + MinIO; switching
  `EMAIL_PROVIDER=resend` + `S3_BUCKET`/endpoint in `.env.staging` is the
  only change needed to activate live paths (validator already guards mock
  in production).
