import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRecruiter } from '../../middleware/auth';
import { asyncHandler, parseBody } from '../../shared/http';
import type { RecruitersService } from './service';

export function recruiterRoutes(service: RecruitersService): Router {
  const router = Router();

  router.get('/recruiters/me', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    res.json({ user: await service.getMyProfile(req.user!.id) });
  }));

  router.put('/recruiters/me', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(80).optional(),
        headline: z.string().trim().max(120).optional(),
        location: z.string().trim().max(120).optional(),
        linkedin: z.string().trim().max(200).optional(),
        website: z.string().trim().max(200).optional(),
      }),
      req.body,
    );
    res.json({ user: await service.updateMyProfile(req.user!.id, body) });
  }));

  // GET /recruiters/applications is registered by the applications module
  // (with stage/q/sort filters); do not register it twice here.

  router.get('/recruiters/candidates/:userId', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    res.json({ candidate: await service.getCandidate(req.user!, req.params.userId ?? '') });
  }));

  return router;
}
