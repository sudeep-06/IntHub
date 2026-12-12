import { Router, type Request, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuth, requireCandidate } from '../../middleware/auth';
import type { Db } from '../../infra/db/client';
import { savedSearches } from '../../infra/db/schema';
import { notFound } from '../../shared/errors';
import { asyncHandler, parseBody } from '../../shared/http';

const ALLOWED_KEYS = new Set([
  'q', 'remote', 'workplace', 'employmentType', 'location', 'industry',
  'salaryMin', 'salaryMax', 'experienceMin', 'experienceMax', 'postedDays',
  'skills', 'sort', 'minScore',
]);

function sanitizeParams(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (typeof value === 'string' && value.length <= 500) out[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
  }
  return out;
}

function toJson(row: typeof savedSearches.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    params: row.params as Record<string, unknown>,
    createdAt: row.createdAt.toISOString(),
  };
}

export function searchRoutes(db: Db): Router {
  const router = Router();

  router.get('/searches', requireAuth, requireCandidate, asyncHandler(async (req: Request, res: Response) => {
    const rows = await db
      .select()
      .from(savedSearches)
      .where(eq(savedSearches.userId, req.user!.id))
      .orderBy(desc(savedSearches.createdAt))
      .limit(50);
    res.json({ searches: rows.map(toJson) });
  }));

  router.post('/searches', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(80),
        params: z.record(z.string(), z.unknown()).default({}),
      }),
      req.body,
    );
    const [row] = await db
      .insert(savedSearches)
      .values({ userId: req.user!.id, name: body.name, params: sanitizeParams(body.params) })
      .returning();
    res.status(201).json({ search: row ? toJson(row) : undefined });
  }));

  router.delete('/searches/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const rows = await db
      .delete(savedSearches)
      .where(and(eq(savedSearches.id, req.params.id ?? ''), eq(savedSearches.userId, req.user!.id)))
      .returning({ id: savedSearches.id });
    if (rows.length === 0) throw notFound('Saved search not found.');
    res.json({ ok: true });
  }));

  return router;
}
