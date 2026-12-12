import { Router } from 'express';
import { z } from 'zod';
import { clearSessionCookie, requireAuth } from '../../middleware/auth';
import { asyncHandler, parseBody } from '../../shared/http';
import { badRequest } from '../../shared/errors';
import type { UsersService } from './service';

const settingsSchema = z.object({
  matchThreshold: z.number().int().min(0).max(100).optional(),
  alertsEnabled: z.boolean().optional(),
  roleTypes: z.array(z.enum(['Internship', 'Full-time', 'Part-time', 'Contract'])).max(4).optional(),
  workModes: z.array(z.enum(['Remote', 'Hybrid', 'On-site'])).max(3).optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});

export interface ExportPort {
  buildExport(userId: string): Promise<Record<string, unknown>>;
}

export function userRoutes(
  service: UsersService,
  exportPort?: ExportPort,
  sessionCookieSameSite: 'lax' | 'none' = 'lax',
): Router {
  const router = Router();

  router.get('/users/me', requireAuth, asyncHandler(async (req, res) => {
    res.json({ user: await service.getPublicUser(req.user!.id) });
  }));

  router.put('/users/me', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(z.object({ name: z.string().trim().min(1).max(80) }), req.body);
    res.json({ user: await service.updateName(req.user!.id, body.name) });
  }));

  router.put('/users/me/password', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(passwordSchema, req.body);
    if (body.currentPassword === body.newPassword) {
      throw badRequest('New password must differ from the current password.');
    }
    await service.changePassword(req.user!.id, body.currentPassword, body.newPassword, req.sessionTokenHash);
    res.json({ ok: true });
  }));

  router.put('/users/me/settings', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(settingsSchema, req.body);
    res.json({ user: await service.updateSettings(req.user!.id, body) });
  }));

  // Legacy alias used by the current frontend.
  router.put('/settings', requireAuth, asyncHandler(async (req, res) => {
    const body = parseBody(settingsSchema, req.body);
    res.json({ user: await service.updateSettings(req.user!.id, body) });
  }));

  router.delete('/users/me', requireAuth, asyncHandler(async (req, res) => {
    await service.deleteAccount(req.user!.id);
    clearSessionCookie(res, sessionCookieSameSite);
    res.json({ ok: true });
  }));

  // Legacy alias: DELETE /auth/me deletes the caller's own account.
  router.delete('/auth/me', requireAuth, asyncHandler(async (req, res) => {
    await service.deleteAccount(req.user!.id);
    clearSessionCookie(res, sessionCookieSameSite);
    res.json({ ok: true });
  }));

  if (exportPort) {
    router.get('/users/me/export', requireAuth, asyncHandler(async (req, res) => {
      res.setHeader('Content-Disposition', 'attachment; filename="inthub-export.json"');
      res.json(await exportPort.buildExport(req.user!.id));
    }));
    router.get('/export', requireAuth, asyncHandler(async (req, res) => {
      res.setHeader('Content-Disposition', 'attachment; filename="inthub-export.json"');
      res.json(await exportPort.buildExport(req.user!.id));
    }));
  }

  return router;
}
