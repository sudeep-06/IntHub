# P6.4 — Known Limitations

## Blocked (external authorization/credentials — exact unblock steps in activation reports)

1. **Resend live delivery** — no API key, no verified domain. Staging runs explicit mock email (labeled); production posture dead-letters honestly until provisioned.
2. **AWS S3** — no account/credentials/bucket. MinIO (staging) verified live; AWS path is SDK-identical but unproven.
3. **GitHub Actions execution of current workflows** — push not authorized this phase; remote legacy CI (old commit) is green. Needs explicit push instruction (verification branch or PR).
4. **jsdom DOM suite** — duplicate-React under Vitest 2/3 (P5 evidence); node-env suites pass. Next step: happy-dom/Vitest browser mode.

## Carried limitations

- In-memory rate limiting/cache (single-instance; Redis seams ready).
- No PITR — backup-granularity restore only (P3 procedure).
- No retention automation (soft-delete purge, notification pruning) — documented recommendation.
- Email webhooks (bounce/complaint) not consumed; acceptance-tracking only.
- Image ~945MB (full workspace copy; prune path documented).
- Staging host is local Docker (Colima): persistent for this workspace, not cloud-redundant; HTTPS uses internal CA (localhost).
- Rollback drill used a retagged identical artifact (mechanics proven; first true code-diff rollback still to rehearse at next release).

## Staging state at handoff

Persistent stack `inthub-staging` left RUNNING (api/worker/postgres/minio/proxy healthy, readiness 200 via HTTPS proxy). Test accounts from smoke/E2E runs remain in staging DB (staging-appropriate; unique per run). Host backups retained at `~/inthub-p3-backups*` from earlier drills; staging backups under `./backups-staging` (gitignored).
