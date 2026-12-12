import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireCandidate, requireRecruiter } from '../../middleware/auth';
import { asyncHandler, parseBody, parseQuery } from '../../shared/http';
import { APPLICATION_STAGES, type ApplicationsService } from './service';

const stageEnum = z.enum([
  'applied',
  'under_review',
  'shortlisted',
  'interview',
  'offered',
  'hired',
  'rejected',
  'withdrawn',
] as const);

export function applicationRoutes(service: ApplicationsService): Router {
  const router = Router();

  router.get('/applications', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ applications: await service.listForCandidate(req.user!.id, req.user!.role) });
  }));

  router.post('/applications', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        jobId: z.string().min(1).max(200),
        // Legacy clients may send a stage; new submissions always start at `applied`.
        stage: stageEnum.optional(),
        resumeId: z.string().uuid().optional(),
        coverNote: z.string().max(2000).optional(),
        idempotencyKey: z.string().min(8).max(128).optional(),
      }),
      req.body,
    );
    const headerKey = req.headers['idempotency-key'];
    const result = await service.create(req.user!, body.jobId, {
      resumeId: body.resumeId ?? null,
      coverNote: body.coverNote,
      idempotencyKey: body.idempotencyKey ?? (typeof headerKey === 'string' ? headerKey : null),
    });
    res.status(result.created ? 201 : 200).json(result);
  }));

  router.get('/applications/:id', requireAuth, asyncHandler(async (req, res) => {
    res.json({ application: await service.getForActor(req.user!, req.params.id ?? '') });
  }));

  router.get('/applications/:id/timeline', requireAuth, asyncHandler(async (req, res) => {
    res.json({ timeline: await service.timeline(req.user!, req.params.id ?? '') });
  }));

  router.patch('/applications/:id', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        stage: stageEnum.optional(),
        notes: z.string().max(4000).optional(),
        internalNotes: z.string().max(4000).optional(),
        resumeId: z.string().uuid().nullable().optional(),
        coverNote: z.string().max(2000).optional(),
        note: z.string().max(500).optional(),
      }),
      req.body,
    );
    res.json({ application: await service.update(req.user!, req.params.id ?? '', body) });
  }));

  router.post('/applications/:id/withdraw', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ application: await service.withdraw(req.user!, req.params.id ?? '') });
  }));

  router.delete('/applications/:id', requireAuth, asyncHandler(async (req, res) => {
    await service.delete(req.user!, req.params.id ?? '');
    res.json({ ok: true });
  }));

  router.get('/recruiters/applications', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const query = parseQuery(
      z.object({
        stage: stageEnum.optional(),
        q: z.string().trim().max(120).optional(),
        sort: z.enum(['newest', 'oldest']).optional(),
      }),
      req.query,
    );
    res.json({
      applications: await service.listForRecruiter(req.user!, {
        stage: query.stage,
        q: query.q,
        sort: query.sort,
      }),
    });
  }));

  return router;
}

export { APPLICATION_STAGES };
