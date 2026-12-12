/**
 * One-time SQLite (P0) -> PostgreSQL (P1) data migration.
 *
 * - Reads the legacy database read-only; never writes to it.
 * - Preserves user ids, password hashes (same scrypt format), job ids,
 *   skills, saved jobs, applications, and text resumes.
 * - Sessions are NOT migrated (users sign in again — deliberate).
 * - The known-password demo account (demo@inthub.app) is migrated but
 *   DISABLED unless ENABLE_DEMO_ACCOUNT=true, so its old published
 *   password stops working while the record is preserved.
 * - Refuses to run against a non-empty target unless --force is passed.
 * - Entire import runs in one transaction; any failure rolls back.
 *
 * Usage:
 *   DATABASE_URL=postgres://... pnpm --filter @inthub/api exec tsx scripts/migrate-sqlite.ts [--force]
 *   SQLITE_DB_PATH=/path/to/inthub.db (default: apps/api/data/inthub.db)
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { loadEnv, requireDatabaseUrl } from '../src/config/env';
import { canonicalSkillName } from '../src/modules/skills/canonical';

const env = loadEnv();
const sqlitePath =
  process.env.SQLITE_DB_PATH ?? resolve(process.cwd(), '../../apps/api/data/inthub.db');
const force = process.argv.includes('--force');

interface SqliteUser {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  headline: string;
  location: string;
  github: string;
  linkedin: string;
  website: string;
  match_threshold: number;
  role_types: string;
  work_modes: string;
  alerts_enabled: number;
  created_at: string;
}

function parseArray(json: string, fallback: string[]): string[] {
  try {
    const value = JSON.parse(json) as unknown;
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : fallback;
  } catch {
    return fallback;
  }
}

function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value) ? `${value}Z` : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function main() {
  if (!existsSync(sqlitePath)) {
    throw new Error(`SQLite source not found at ${sqlitePath}. Set SQLITE_DB_PATH.`);
  }
  const pool = new Pool({ connectionString: requireDatabaseUrl(env) });
  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const client = await pool.connect();
  try {
    const [{ n: existing }] = (
      await client.query<{ n: string }>('SELECT COUNT(*)::text AS n FROM users')
    ).rows;
    if (Number(existing) > 0 && !force) {
      throw new Error(
        `Target already has ${existing} users. Refusing to import. Pass --force only if you intend to merge.`,
      );
    }

    const users = sqlite.prepare('SELECT * FROM users').all() as unknown as SqliteUser[];
    const skillRows = sqlite
      .prepare('SELECT id, user_id, name, verified, created_at FROM skills')
      .all() as unknown as Array<{ id: string; user_id: string; name: string; verified: number; created_at: string }>;
    const jobRows = sqlite.prepare('SELECT * FROM jobs').all() as unknown as Array<Record<string, unknown>>;
    const savedRows = sqlite
      .prepare('SELECT user_id, job_id, created_at FROM saved_jobs')
      .all() as unknown as Array<{ user_id: string; job_id: string; created_at: string }>;
    const applicationRows = sqlite.prepare('SELECT * FROM applications').all() as unknown as Array<Record<string, unknown>>;
    const resumeRows = sqlite
      .prepare('SELECT user_id, title, summary, bullets, updated_at FROM resumes')
      .all() as unknown as Array<{ user_id: string; title: string; summary: string; bullets: string; updated_at: string }>;
    const sessionCount = (sqlite.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n;

    await client.query('BEGIN');

    const report = { users: 0, skills: 0, jobs: 0, savedJobs: 0, applications: 0, resumes: 0, skipped: 0 };

    const userIds = new Set<string>();
    for (const user of users) {
      const email = user.email.toLowerCase();
      const isDemo = email === 'demo@inthub.app';
      const status = isDemo && !env.enableDemo ? 'disabled' : 'active';
      await client.query(
        `INSERT INTO users (id, email, name, password_hash, role, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'candidate',$5,$6,$6)
         ON CONFLICT (id) DO NOTHING`,
        [user.id, email, user.name, user.password_hash, status, toDate(user.created_at) ?? new Date()],
      );
      await client.query(
        `INSERT INTO candidate_profiles (user_id, headline, location, github, linkedin, website)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id) DO NOTHING`,
        [user.id, user.headline ?? '', user.location ?? '', user.github ?? '', user.linkedin ?? '', user.website ?? ''],
      );
      await client.query(
        `INSERT INTO user_settings (user_id, match_threshold, alerts_enabled, role_types, work_modes)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO NOTHING`,
        [
          user.id,
          user.match_threshold ?? 60,
          user.alerts_enabled === 1,
          parseArray(user.role_types, ['Internship', 'Full-time']),
          parseArray(user.work_modes, ['Remote', 'Hybrid']),
        ],
      );
      userIds.add(user.id);
      report.users += 1;
    }

    const skillIdByCanonical = new Map<string, string>();
    for (const row of skillRows) {
      if (!userIds.has(row.user_id)) {
        report.skipped += 1;
        continue;
      }
      const canonical = canonicalSkillName(row.name);
      let skillId = skillIdByCanonical.get(canonical);
      if (!skillId) {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO skills (name, canonical_name) VALUES ($1,$2)
           ON CONFLICT (canonical_name) DO UPDATE SET canonical_name = EXCLUDED.canonical_name
           RETURNING id`,
          [row.name.trim(), canonical],
        );
        skillId = inserted.rows[0]?.id ?? '';
        skillIdByCanonical.set(canonical, skillId);
      }
      await client.query(
        `INSERT INTO candidate_skills (user_id, skill_id, verified, created_at)
         VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, skill_id) DO NOTHING`,
        [row.user_id, skillId, row.verified === 1, toDate(row.created_at) ?? new Date()],
      );
      report.skills += 1;
    }

    const jobIds = new Set<string>();
    for (const job of jobRows) {
      const id = String(job.id);
      let tags: string[] = [];
      try {
        const parsed = JSON.parse(String(job.tags ?? '[]')) as unknown;
        if (Array.isArray(parsed)) tags = parsed.filter((t): t is string => typeof t === 'string');
      } catch {
        tags = [];
      }
      await client.query(
        `INSERT INTO jobs (id, source, source_id, title, company_name, company_logo, location, remote,
           employment_type, salary, description, tags, url, posted_at, fetched_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15,$15)
         ON CONFLICT (id) DO NOTHING`,
        [
          id,
          String(job.source),
          String(job.source_id),
          String(job.title),
          String(job.company),
          String(job.company_logo ?? ''),
          String(job.location ?? ''),
          Number(job.remote ?? 0) === 1,
          String(job.employment_type ?? ''),
          String(job.salary ?? ''),
          String(job.description ?? ''),
          tags,
          String(job.url),
          toDate(job.posted_at as string | undefined),
          toDate(job.fetched_at as string | undefined) ?? new Date(),
        ],
      );
      jobIds.add(id);
      report.jobs += 1;
    }

    for (const row of savedRows) {
      if (!userIds.has(row.user_id) || !jobIds.has(row.job_id)) {
        report.skipped += 1;
        continue;
      }
      await client.query(
        `INSERT INTO saved_jobs (user_id, job_id, created_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
        [row.user_id, row.job_id, toDate(row.created_at) ?? new Date()],
      );
      report.savedJobs += 1;
    }

    const stages = new Set(['saved', 'applied', 'interviewing', 'offer', 'rejected']);
    for (const app of applicationRows) {
      if (!userIds.has(String(app.user_id)) || !jobIds.has(String(app.job_id))) {
        report.skipped += 1;
        continue;
      }
      await client.query(
        `INSERT INTO applications (id, candidate_user_id, job_id, title, company, url, location, stage, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(app.id),
          String(app.user_id),
          String(app.job_id),
          String(app.title),
          String(app.company),
          String(app.url),
          String(app.location ?? ''),
          stages.has(String(app.stage)) ? String(app.stage) : 'saved',
          String(app.notes ?? ''),
          toDate(app.created_at as string) ?? new Date(),
          toDate(app.updated_at as string) ?? new Date(),
        ],
      );
      report.applications += 1;
    }

    for (const row of resumeRows) {
      if (!userIds.has(row.user_id)) {
        report.skipped += 1;
        continue;
      }
      await client.query(
        `INSERT INTO resumes (owner_user_id, title, summary, bullets, processing_status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'ready',$5,$5)`,
        [row.user_id, row.title, row.summary, row.bullets, toDate(row.updated_at) ?? new Date()],
      );
      report.resumes += 1;
    }

    await client.query('COMMIT');
    process.stdout.write(
      `SQLite -> PostgreSQL migration complete: ${JSON.stringify(report)}; sessions NOT migrated: ${sessionCount} (users must sign in again).\n`,
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
    sqlite.close();
    await pool.end();
  }
}

await main();
