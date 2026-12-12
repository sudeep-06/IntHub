import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireCandidate } from '../../middleware/auth';
import type { ObjectStorage } from '../../infra/storage';
import { badRequest, notFound } from '../../shared/errors';
import { asyncHandler, parseBody } from '../../shared/http';
import type { UsersService } from '../users/service';
import type { CandidatesService } from './service';
import type { CandidateRecordsRepository } from './repository';

const profileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  headline: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  github: z.string().trim().max(200).optional(),
  linkedin: z.string().trim().max(200).optional(),
  website: z.string().trim().max(200).optional(),
  summary: z.string().trim().max(2000).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  phone: z.string().trim().max(40).optional(),
  designation: z.string().trim().max(120).optional(),
  expectedSalary: z.string().trim().max(120).optional(),
  noticePeriod: z.string().trim().max(80).optional(),
  profileVisibility: z.enum(['public', 'companies_only', 'private']).optional(),
});

const educationSchema = z.object({
  school: z.string().trim().min(1).max(200),
  degree: z.string().trim().max(120).optional(),
  fieldOfStudy: z.string().trim().max(120).optional(),
  startYear: z.number().int().min(1950).max(2100).nullable().optional(),
  endYear: z.number().int().min(1950).max(2100).nullable().optional(),
  description: z.string().trim().max(1000).optional(),
});

const experienceSchema = z.object({
  title: z.string().trim().min(1).max(160),
  company: z.string().trim().max(160).optional(),
  location: z.string().trim().max(120).optional(),
  startDate: z.string().trim().max(40).optional(),
  endDate: z.string().trim().max(40).optional(),
  isCurrent: z.boolean().optional(),
  description: z.string().trim().max(2000).optional(),
});

const certificationSchema = z.object({
  name: z.string().trim().min(1).max(200),
  issuer: z.string().trim().max(160).optional(),
  issueYear: z.number().int().min(1950).max(2100).nullable().optional(),
  credentialUrl: z.string().trim().max(500).optional(),
});

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

export function candidateRoutes(
  service: CandidatesService,
  usersService: UsersService,
  records: CandidateRecordsRepository,
  storage: ObjectStorage,
): Router {
  const router = Router();

  router.get('/candidates/me', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ user: await service.getMyProfile(req.user!.id) });
  }));

  router.put('/candidates/me', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(profileSchema, req.body);
    res.json({ user: await service.updateMyProfile(req.user!.id, body) });
  }));

  router.post('/candidates/me/photo', requireAuth, requireCandidate, photoUpload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Attach a profile photo.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
      throw badRequest('Photo must be JPEG, PNG, or WebP.');
    }
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const key = `photos/${req.user!.id}.${ext}`;
    await storage.put(key, req.file.buffer, req.file.mimetype);
    await service.setPhoto(req.user!.id, key);
    res.json({ user: await service.getMyProfile(req.user!.id) });
  }));

  router.get('/candidates/:userId/photo', requireAuth, asyncHandler(async (req, res) => {
    const targetId = req.params.userId ?? '';
    // Authorization mirrors profile visibility (owner/admin/related/public).
    await service.getCandidateForActor(req.user!, targetId);
    const key = await service.photoKeyOf(targetId);
    if (!key) throw notFound('No photo.');
    const body = await storage.get(key);
    const mime = key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(body);
  }));

  // Legacy alias used by the current frontend profile page.
  router.put('/profile', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(80),
        headline: z.string().trim().max(120).optional(),
        location: z.string().trim().max(120).optional(),
        github: z.string().trim().max(200).optional(),
        linkedin: z.string().trim().max(200).optional(),
        website: z.string().trim().max(200).optional(),
      }),
      req.body,
    );
    res.json({ user: await service.updateMyProfile(req.user!.id, body) });
  }));

  router.get('/candidates/:userId', requireAuth, asyncHandler(async (req, res) => {
    res.json({ candidate: await service.getCandidateForActor(req.user!, req.params.userId ?? '') });
  }));

  // Education ------------------------------------------------------------
  router.get('/candidates/me/education', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ education: await records.listEducation(req.user!.id) });
  }));
  router.post('/candidates/me/education', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(educationSchema, req.body);
    if (body.startYear != null && body.endYear != null && body.endYear < body.startYear) {
      throw badRequest('End year must not be before start year.');
    }
    res.status(201).json({ education: await records.addEducation(req.user!.id, body) });
  }));
  router.patch('/candidates/me/education/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(educationSchema.partial(), req.body);
    const row = await records.updateEducation(req.params.id ?? '', req.user!.id, body);
    if (!row) throw notFound('Education entry not found.');
    res.json({ education: row });
  }));
  router.delete('/candidates/me/education/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    if (!(await records.deleteEducation(req.params.id ?? '', req.user!.id))) throw notFound('Education entry not found.');
    res.json({ ok: true });
  }));

  // Experience -----------------------------------------------------------
  router.get('/candidates/me/experience', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ experience: await records.listExperience(req.user!.id) });
  }));
  router.post('/candidates/me/experience', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(experienceSchema, req.body);
    res.status(201).json({ experience: await records.addExperience(req.user!.id, body) });
  }));
  router.patch('/candidates/me/experience/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(experienceSchema.partial(), req.body);
    const row = await records.updateExperience(req.params.id ?? '', req.user!.id, body);
    if (!row) throw notFound('Experience entry not found.');
    res.json({ experience: row });
  }));
  router.delete('/candidates/me/experience/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    if (!(await records.deleteExperience(req.params.id ?? '', req.user!.id))) throw notFound('Experience entry not found.');
    res.json({ ok: true });
  }));

  // Certifications ---------------------------------------------------------
  router.get('/candidates/me/certifications', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json({ certifications: await records.listCertifications(req.user!.id) });
  }));
  router.post('/candidates/me/certifications', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(certificationSchema, req.body);
    res.status(201).json({ certification: await records.addCertification(req.user!.id, body) });
  }));
  router.delete('/candidates/me/certifications/:id', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    if (!(await records.deleteCertification(req.params.id ?? '', req.user!.id))) throw notFound('Certification not found.');
    res.json({ ok: true });
  }));

  router.get('/dashboard', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const view = await usersService.getView(req.user!.id);
    res.json(await service.dashboard(req.user!.id, view.settings?.matchThreshold ?? 60));
  }));

  router.get('/analytics', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    res.json(await service.analytics(req.user!.id));
  }));

  return router;
}
