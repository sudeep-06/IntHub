import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { runMigrations } from '../src/infra/db/migrate';
import { hasTestDb, testDatabaseUrl } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;

suite('database migrations from a clean schema', () => {
  it('applies 0001_init.sql, is idempotent, and creates core tables with FK integrity', async () => {
    const pool = new Pool({ connectionString: testDatabaseUrl });
    try {
      await pool.query('DROP SCHEMA public CASCADE');
      await pool.query('CREATE SCHEMA public');

      const first = await runMigrations(pool);
      expect(first.applied).toEqual(['0001_init.sql', '0002_marketplace.sql', '0003_integrations.sql', '0004_perf_indexes.sql', '0005_tags_lower_idx.sql', '0006_saved_searches.sql', '0007_history_seq.sql', '0008_dedupe_indexes.sql', '0009_dedupe_partial.sql']);
      const second = await runMigrations(pool);
      expect(second.applied).toEqual([]);
      expect(second.skipped).toContain('0001_init.sql');
      expect(second.skipped).toContain('0002_marketplace.sql');
      expect(second.skipped).toContain('0003_integrations.sql');
      expect(second.skipped).toContain('0004_perf_indexes.sql');
      expect(second.skipped).toContain('0005_tags_lower_idx.sql');
      expect(second.skipped).toContain('0006_saved_searches.sql');
      expect(second.skipped).toContain('0007_history_seq.sql');
      expect(second.skipped).toContain('0008_dedupe_indexes.sql');
      expect(second.skipped).toContain('0009_dedupe_partial.sql');

      const tables = await pool.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      );
      const names = tables.rows.map((r) => r.tablename);
      for (const expected of [
        'users',
        'candidate_profiles',
        'recruiter_profiles',
        'companies',
        'company_members',
        'jobs',
        'job_skills',
        'applications',
        'resumes',
        'skills',
        'candidate_skills',
        'notifications',
        'sessions',
        'background_jobs',
        'ingestion_runs',
        'saved_jobs',
        'user_settings',
        'candidate_education',
        'candidate_experience',
        'candidate_certifications',
        'company_invitations',
        'application_status_history',
        'audit_logs',
        'auth_tokens',
        'email_deliveries',
        'saved_searches',
      ]) {
        expect(names).toContain(expected);
      }

      // Referential integrity: an application cannot point at a missing job.
      await expect(
        pool.query(
          `INSERT INTO applications (candidate_user_id, job_id, title, company, url, stage)
           VALUES (gen_random_uuid(), 'missing:job', 'T', 'C', 'https://example.com', 'applied')`,
        ),
      ).rejects.toThrow(/foreign key/i);
    } finally {
      await pool.end();
    }
  });
});
