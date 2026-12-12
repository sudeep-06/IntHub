/**
 * Container healthcheck for the worker: the worker has no HTTP surface, so
 * health = PostgreSQL reachable AND the queue table readable. This proves
 * the worker's only hard dependency is functional. Exit 0/1 accordingly.
 */
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('unhealthy: DATABASE_URL missing');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 });
try {
  await pool.query('SELECT 1 FROM background_jobs LIMIT 1');
  console.log('healthy');
  process.exit(0);
} catch (err) {
  console.error(`unhealthy: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
} finally {
  await pool.end().catch(() => undefined);
}
