import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCandidate } from '../../middleware/auth';
import { conflict } from '../../shared/errors';
import { asyncHandler, parseBody } from '../../shared/http';
import type { SkillsRepository } from './repository';

export function skillRoutes(repo: SkillsRepository): Router {
  const router = Router();

  const list = asyncHandler(async (req: import('express').Request, res: import('express').Response) => {
    const rows = await repo.listForUser(req.user!.id);
    res.json({
      skills: rows.map((r) => ({ id: r.id, name: r.name, verified: r.verified, createdAt: r.createdAt.toISOString() })),
    });
  });

  const create = asyncHandler(async (req: import('express').Request, res: import('express').Response) => {
    const body = parseBody(z.object({ name: z.string().trim().min(1).max(40) }), req.body);
    const skill = await repo.ensureSkill(body.name);
    const already = await repo.findForUser(req.user!.id, skill.id);
    if (already) {
      throw conflict('That skill is already on your profile.');
    }
    await repo.add(req.user!.id, skill.id);
    res.status(201).json({ skill: { id: skill.id, name: skill.name, verified: false } });
  });

  const remove = asyncHandler(async (req: import('express').Request, res: import('express').Response) => {
    await repo.remove(req.user!.id, req.params.id ?? '');
    res.json({ ok: true });
  });

  router.get('/skills', requireAuth, requireCandidate, list);
  router.post('/skills', requireAuth, requireCandidate, create);
  router.delete('/skills/:id', requireAuth, requireCandidate, remove);
  // Canonical candidate-scoped aliases.
  router.get('/candidates/me/skills', requireAuth, requireCandidate, list);
  router.post('/candidates/me/skills', requireAuth, requireCandidate, create);
  router.delete('/candidates/me/skills/:id', requireAuth, requireCandidate, remove);

  return router;
}
