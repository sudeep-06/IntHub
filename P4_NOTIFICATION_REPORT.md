# P4 — Notification Report

## Channels

Every marketplace event now fans out to up to two channels, both idempotent
and worker-delivered:

1. **In-app** (`notifications` table + UI page, P2): created by the worker
   from `application.notification` jobs with `dedupe_key` uniqueness.
2. **Email** (`email_deliveries` + templates): created by domain services via
   `EmailService.enqueue()` (delivery row first, then queued job).

## Event matrix (implemented & tested)

| Event | In-app (recipient) | Email template (recipient) |
| --- | --- | --- |
| Application submitted | `application.submitted` → company recruiters | `application_submitted` → recruiters |
| Shortlisted | `application.status_changed` → candidate | `application_shortlisted` → candidate |
| Interview reached | `application.status_changed` → candidate | `interview_scheduled` → candidate |
| Rejected | `application.status_changed` → candidate | `application_rejected` → candidate |
| Other stage change (under_review/offered/hired) | `application.status_changed` → candidate | `application_status_changed` → candidate |
| Candidate withdrawal | `application.withdrawn` → recruiters | `application_withdrawn` → recruiters |
| Job published | `job.published` → company members | `job_published` → members |
| Job expiring soon / expired | `job.expiring_soon` / `job.expired` → members | — (in-app only; email template available if needed) |
| Email verification / password reset | — | `email_verification` / `password_reset` → account owner |
| Recruiter invitation | — | `recruiter_invitation` → invited address |

## Guarantees

- **History preserved**: in-app rows are never deleted by events; deliveries
  keep full status/attempt history; application transitions keep the
  append-only timeline (P2).
- **No duplicates**: in-app via `dedupe_key` partial-unique + queue
  idempotency keys; email via delivery `idempotency_key` UNIQUE +
  provider-level `Idempotency-Key` (Resend) + worker skip-if-sent.
- **Retries**: queue backoff (1s·2ⁿ, cap 60s, max 3) for both channels;
  email deliveries dead-letter after 3 attempts and surface in admin views.
- **Correlation**: `request_id` flows HTTP request → queue job → delivery
  row → worker logs for end-to-end tracing.
