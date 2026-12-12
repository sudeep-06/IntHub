import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { notFound } from '../../shared/errors';
import { asyncHandler } from '../../shared/http';
import type { NotificationsRepository } from './repository';

export function notificationRoutes(repo: NotificationsRepository): Router {
  const router = Router();

  router.get('/notifications', requireAuth, asyncHandler(async (req, res) => {
    const unreadOnly = req.query.unread === 'true';
    const rows = await repo.listForUser(req.user!.id, unreadOnly);
    res.json({
      notifications: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body,
        relatedJobId: r.relatedJobId,
        relatedApplicationId: r.relatedApplicationId,
        readAt: r.readAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      unreadCount: await repo.countUnread(req.user!.id),
    });
  }));

  router.patch('/notifications/:id/read', requireAuth, asyncHandler(async (req, res) => {
    const ok = await repo.markRead(req.params.id ?? '', req.user!.id);
    if (!ok) throw notFound('Notification not found.');
    res.json({ ok: true });
  }));

  router.post('/notifications/read-all', requireAuth, asyncHandler(async (req, res) => {
    await repo.markAllRead(req.user!.id);
    res.json({ ok: true });
  }));

  return router;
}
