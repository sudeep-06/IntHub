import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { schema } from './schema';

export type Db = NodePgDatabase<typeof schema>;
export type DbPool = Pool;

export interface DbHandle {
  pool: Pool;
  db: Db;
}

export interface PoolErrorLogger {
  error: (obj: Record<string, unknown>) => void;
}

export function createDb(
  databaseUrl: string,
  max = 10,
  opts: { logger?: PoolErrorLogger } = {},
): DbHandle {
  const pool = new Pool({ connectionString: databaseUrl, max });
  // Idle clients emit 'error' when PostgreSQL drops (restart/outage). Without
  // a listener pg-pool crashes the process; with one, readiness honestly
  // reports 503 during the outage and the pool reconnects on recovery.
  pool.on('error', (err) => {
    const message = err instanceof Error ? err.message : String(err);
    if (opts.logger) {
      opts.logger.error({ err: message, msg: 'idle postgres client error (pool will reconnect)' });
    } else {
      process.stderr.write(`inthub-api pg pool idle client error: ${message}\n`);
    }
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export async function pingDb(pool: Pool): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
