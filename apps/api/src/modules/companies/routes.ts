import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireRecruiter } from '../../middleware/auth';
import type { ObjectStorage } from '../../infra/storage';
import { badRequest, notFound } from '../../shared/errors';
import { asyncHandler, parseBody } from '../../shared/http';
import type { CompaniesService } from './service';
import type { CompaniesRepository } from './repository';

const companySchema = z.object({
  name: z.string().trim().min(1).max(160),
  website: z.string().trim().max(300).optional(),
  logoUrl: z.string().trim().max(500).optional(),
  description: z.string().trim().max(5000).optional(),
  industry: z.string().trim().max(120).optional(),
  size: z.string().trim().max(60).optional(),
  location: z.string().trim().max(160).optional(),
  headquarters: z.string().trim().max(200).optional(),
});

const logoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024 } });

export function companyRoutes(
  service: CompaniesService,
  repo: CompaniesRepository,
  storage: ObjectStorage,
): Router {
  const router = Router();

  router.post('/companies', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(companySchema, req.body);
    const company = await service.create(req.user!, body);
    res.status(201).json({ company });
  }));

  router.get('/companies', requireAuth, asyncHandler(async (req, res) => {
    res.json({ companies: await service.listForUser(req.user!.id) });
  }));

  router.get('/companies/:id', requireAuth, asyncHandler(async (req, res) => {
    res.json({ company: await service.getById(req.params.id ?? '') });
  }));

  router.patch('/companies/:id', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(companySchema.partial(), req.body);
    const company = await service.update(req.user!, req.params.id ?? '', body);
    res.json({ company });
  }));

  router.post('/companies/:id/logo', requireAuth, requireRecruiter, logoUpload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Attach a logo file.');
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(req.file.mimetype)) {
      throw badRequest('Logo must be JPEG, PNG, WebP, or SVG.');
    }
    const companyId = req.params.id ?? '';
    await service.assertCanManage(req.user!, companyId);
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : req.file.mimetype === 'image/svg+xml' ? 'svg' : 'jpg';
    const key = `company-logos/${companyId}.${ext}`;
    await storage.put(key, req.file.buffer, req.file.mimetype);
    await service.setLogoKey(companyId, key);
    res.json({ company: await service.getById(companyId) });
  }));

  router.get('/companies/:id/logo', requireAuth, asyncHandler(async (req, res) => {
    const company = await repo.findById(req.params.id ?? '');
    if (!company?.logoKey) throw notFound('No logo.');
    const body = await storage.get(company.logoKey);
    const mime = company.logoKey.endsWith('.png')
      ? 'image/png'
      : company.logoKey.endsWith('.webp')
        ? 'image/webp'
        : company.logoKey.endsWith('.svg')
          ? 'image/svg+xml'
          : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(body);
  }));

  router.post('/companies/:id/verification-request', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    res.json({ company: await service.requestVerification(req.user!, req.params.id ?? '') });
  }));

  router.get('/companies/:id/members', requireAuth, asyncHandler(async (req, res) => {
    await service.assertMember(req.user!, req.params.id ?? '');
    res.json({ members: await repo.membersOf(req.params.id ?? '') });
  }));

  router.post('/companies/:id/members', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        userId: z.string().uuid(),
        role: z.enum(['owner', 'admin', 'recruiter', 'member']).default('recruiter'),
      }),
      req.body,
    );
    res.status(201).json(await service.addMember(req.user!, req.params.id ?? '', body.userId, body.role));
  }));

  router.post('/companies/:id/invitations', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        email: z.string().trim().toLowerCase().email().max(200),
        role: z.enum(['owner', 'admin', 'recruiter', 'member']).default('recruiter'),
      }),
      req.body,
    );
    const result = await service.invite(req.user!, req.params.id ?? '', body);
    res.status(201).json(result);
  }));

  router.get('/companies/:id/invitations', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    res.json({ invitations: await service.listInvitations(req.user!, req.params.id ?? '') });
  }));

  router.delete('/companies/:id/invitations/:invitationId', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    res.json(await service.revokeInvitation(req.user!, req.params.id ?? '', req.params.invitationId ?? ''));
  }));

  router.post('/companies/invitations/accept', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(z.object({ token: z.string().min(16).max(200) }), req.body);
    res.json(await service.acceptInvitation(req.user!, body.token));
  }));

  return router;
}
