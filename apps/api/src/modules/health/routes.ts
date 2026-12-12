import { Router, type Request, type Response } from 'express';
import { pingDb, type DbPool } from '../../infra/db/client';

export function healthRoutes(pool: DbPool, jobCount: () => Promise<number>): Router {
  const router = Router();

  // Liveness: process is up. Never touches the database.
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Readiness: dependencies required to serve traffic are reachable.
  router.get('/health/ready', async (_req: Request, res: Response) => {
    const dbOk = await pingDb(pool);
    if (!dbOk) {
      res.status(503).json({ ok: false, db: 'down' });
      return;
    }
    res.json({ ok: true, db: 'up', jobs: await jobCount().catch(() => 0) });
  });

  return router;
}
