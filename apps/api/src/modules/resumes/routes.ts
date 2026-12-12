import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireCandidate } from '../../middleware/auth';
import { asyncHandler, parseBody } from '../../shared/http';
import type { ResumesService } from './service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export function resumeRoutes(service: ResumesService): Router {
  const router = Router();

  router.get('/resume', requireAuth, asyncHandler(async (req, res) => {
    res.json({ resume: await service.getTextResume(req.user!.id) });
  }));

  router.put('/resume', requireAuth, requireCandidate, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        title: z.string().max(120),
        summary: z.string().max(2000),
        bullets: z.string().max(8000),
      }),
      req.body,
    );
    res.json({ resume: await service.saveTextResume(req.user!.id, body) });
  }));

  router.get('/resumes', requireAuth, asyncHandler(async (req, res) => {
    res.json({ resumes: await service.list(req.user!.id) });
  }));

  router.post('/resumes/file', requireAuth, requireCandidate, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'Attach a resume file.' } });
      return;
    }
    const resume = await service.uploadFile(req.user!.id, {
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    });
    res.status(201).json({ resume });
  }));

  // Legacy alias (upload created a new resume row; :id was unused).
  router.post('/resumes/:id/file', requireAuth, requireCandidate, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'Attach a resume file.' } });
      return;
    }
    const resume = await service.uploadFile(req.user!.id, {
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    });
    res.status(201).json({ resume });
  }));

  router.post('/resumes/:id/download-token', requireAuth, asyncHandler(async (req, res) => {
    res.json(await service.createDownloadToken(req.user!, req.params.id ?? ''));
  }));

  // Session-authorized download, or short-lived signed-token download (?token=…).
  router.get('/resumes/:id/file', asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : undefined;
    const { row, body } = await service.download(req.user, req.params.id ?? '', token);
    res.setHeader('Content-Type', row.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${row.fileName.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(body);
  }));

  router.delete('/resumes/:id', requireAuth, asyncHandler(async (req, res) => {
    await service.delete(req.user!, req.params.id ?? '');
    res.json({ ok: true });
  }));

  return router;
}
