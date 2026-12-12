import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

/**
 * Transactional SQL migrator backed by a `schema_migrations` ledger.
 * Each pending file runs in a single transaction; a failure rolls the whole
 * file back and stops. Running it twice is a no-op (idempotent from clean).
 * Rollback strategy: forward-only fixes in a new migration file (expand /
 * contract); down migrations are intentionally not generated — restore from
 * backup for destructive recovery. See docs/MIGRATION_PLAN.md.
 */
export async function runMigrations(pool: Pool, dir = migrationsDir): Promise<MigrationResult> {
  const client = await pool.connect();
  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const done = await client.query<{ name: string }>('SELECT name FROM schema_migrations ORDER BY name');
    const appliedSet = new Set(done.rows.map((r) => r.name));
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const applied: string[] = [];
    const skipped: string[] = [];
    for (const file of files) {
      if (appliedSet.has(file)) {
        skipped.push(file);
        continue;
      }
      const sqlText = readFileSync(join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sqlText);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed and was rolled back: ${err instanceof Error ? err.message : String(err)}`, {
          cause: err,
        });
      }
    }
    return { applied, skipped };
  } finally {
    client.release();
  }
}
