import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// Hosts inject PORT; in development the port is fixed at 4000 so the Vite proxy target matches.
const port =
  process.env.INTHUB_PORT ??
  (process.env.NODE_ENV === 'production' ? (process.env.PORT ?? '4000') : '4000');

export const env = {
  port: Number(port),
  host: process.env.HOST ?? '127.0.0.1',
  dbPath: process.env.INTHUB_DB ?? resolve(here, '../data/inthub.db'),
  isProduction: process.env.NODE_ENV === 'production',
  /** Jobs are re-fetched when the cache is older than this. Remotive allows about 4 calls a day. */
  jobCacheMs: 6 * 60 * 60 * 1000,
  webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:5173',
};
