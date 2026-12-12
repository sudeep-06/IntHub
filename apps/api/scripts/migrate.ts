import { Pool } from 'pg';
import { loadEnv, requireDatabaseUrl } from '../src/config/env';
import { runMigrations } from '../src/infra/db/migrate';

const env = loadEnv();
const pool = new Pool({ connectionString: requireDatabaseUrl(env) });
try {
  const result = await runMigrations(pool);
  process.stdout.write(
    `Migrations applied: ${result.applied.join(', ') || '(none)'}; skipped: ${result.skipped.join(', ') || '(none)'}\n`,
  );
} finally {
  await pool.end();
}
