# Supabase Production Setup — PostgreSQL + Storage

No Supabase project exists yet (no credentials in this environment); this is
the exact provisioning procedure against the repo's existing Drizzle/SQL
migrations and storage adapter. **No existing data is migrated or deleted** —
production starts from the migration ledger on an empty database.

## 1. Create the project

Supabase Dashboard → New Project → name `inthub-prod`, region = geographically
closest to users (and remember it: the Render services must be in the same
region for latency). Wait for provisioning.

## 2. PostgreSQL connection strings (from Connect dialog)

Two URIs, both with SSL:

- **Migrations / admin**: the **direct** connection
  (`db.<project-ref>.supabase.co:5432`) — used by `scripts/migrate.ts`
  (entrypoint on the Render web service). Migrations are multi-statement
  transactional scripts; keep them off transaction pooling.
- **API + worker `DATABASE_URL`**: the **session-mode pooler**
  (`aws-0-<region>.pooler.supabase.com:5432`, user `postgres.<project-ref>`)
  with `?sslmode=require` appended. Session mode (not transaction mode
  `:6543`) because the `pg` driver may use prepared statements, which
  transaction pooling can break; our pool is small (`max=10`/process).
  `pg` honours `sslmode=require` in the connection string — no code change.

Pool budget check: Supabase pooler caps connections by plan; 2 Render
services × 10 = 20 at max — comfortably inside the smallest tiers. Raise the
app pool only with measured need (env `DATABASE_POOL_MAX` is not currently
exposed; default 10 stands in `createDb`).

## 3. Run existing migrations

They run automatically at API boot (entrypoint, `ROLE=api`). Verify in
Supabase SQL editor afterwards:

```sql
select max(name) from schema_migrations;  -- expect 0009_dedupe_partial.sql
```

Safeguards already in code: forward-only, idempotent ledger skip,
transactional per file, process aborts on failure (no half-migrated boot).

## 4. Supabase Storage (S3-compatible) — private resume bucket

1. Storage → **New bucket** → name it exactly what `S3_BUCKET` will say
   (e.g. `resumes`) → **Public: OFF** (private).
2. Storage → Settings → **S3 access keys** → create key pair for the backend.
3. Render env (web + worker):
   - `S3_BUCKET=<bucket>`
   - `S3_ENDPOINT=https://<project-ref>.supabase.co/storage/v1/s3`
   - `S3_REGION=<project region identifier as shown in Storage settings>`
   - `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` = the S3 keys from step 2
   - `S3_PUBLIC_BASE_URL` unset (private bucket; never public URLs)

Adapter compatibility (verified in `apps/api/src/infra/storage.ts`): when
`S3_ENDPOINT` is set the client uses `forcePathStyle: true` — the Supabase
S3 gateway supports path-style addressing. Operations used and supported:
`PutObject` (upload), presigned `GetObject` (download), `DeleteObject`,
bucket ping (`HeadBucket`-style probe for storage health). No AWS account
is involved anywhere.

## 5. Resume privacy (unchanged guarantees)

Backend authorization always precedes any byte transfer: the API checks
ownership/related-recruiter rights, mints a short-lived presigned URL, and
the browser fetches directly from Supabase Storage. The bucket itself has
no public policy; storage keys exist only on Render services — never in
the Vercel bundle (frontend only ever receives presigned URLs).

## 6. Backups note

Supabase PITR/backup tiers are a dashboard choice at provisioning; the
repo's `scripts/backup.sh` (pg_dump) also works against the direct URI if
self-managed backups are preferred. Restore drill procedure: P10/P12
(isolated DB first, verify counts, then swap — never overwrite blindly).
