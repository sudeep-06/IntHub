import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../../middleware/auth';
import { asyncHandler, parseBody, parseQuery, paginationQuery } from '../../shared/http';
import type { AdminService } from './service';

export function adminRoutes(service: AdminService): Router {
  const router = Router();

  router.get('/admin/users', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(
      paginationQuery.extend({
        role: z.enum(['candidate', 'recruiter', 'admin']).optional(),
        q: z.string().trim().max(120).optional(),
      }),
      req.query,
    );
    const result = await service.listUsers(query);
    res.json({
      users: result.users,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  router.patch('/admin/users/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        role: z.enum(['candidate', 'recruiter', 'admin']).optional(),
        status: z.enum(['active', 'disabled']).optional(),
      }),
      req.body,
    );
    res.json({ user: await service.setUserAccess(req.user!.id, req.params.id ?? '', body) });
  }));

  router.get('/admin/stats', requireAuth, requireAdmin, asyncHandler(async (_req, res) => {
    res.json(await service.stats());
  }));

  router.get('/admin/companies', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(
      paginationQuery.extend({
        verificationStatus: z.enum(['unverified', 'pending', 'verified', 'rejected']).optional(),
      }),
      req.query,
    );
    const result = await service.listCompanies(query);
    res.json({
      companies: result.companies,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  router.patch('/admin/companies/:id/verification', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const body = parseBody(
      z.object({
        status: z.enum(['verified', 'rejected', 'unverified']),
        note: z.string().trim().max(500).optional(),
      }),
      req.body,
    );
    res.json({ company: await service.setCompanyVerification(req.user!, req.params.id ?? '', body) });
  }));

  router.get('/admin/jobs', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(
      paginationQuery.extend({
        status: z.enum(['draft', 'published', 'paused', 'closed', 'expired', 'archived']).optional(),
        q: z.string().trim().max(120).optional(),
      }),
      req.query,
    );
    const result = await service.listJobs(query);
    res.json({
      jobs: result.jobs,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  router.patch('/admin/jobs/:id/moderate', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const body = parseBody(z.object({ action: z.enum(['archive', 'close', 'publish', 'pause']) }), req.body);
    res.json({ job: await service.moderateJob(req.user!.id, req.params.id ?? '', body.action) });
  }));

  router.get('/admin/metrics', requireAuth, requireAdmin, asyncHandler(async (_req, res) => {
    res.json(service.metrics());
  }));

  router.get('/admin/integrations/health', requireAuth, requireAdmin, asyncHandler(async (_req, res) => {
    res.json(await service.integrationsHealth());
  }));

  router.get('/admin/email-deliveries', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(
      paginationQuery.extend({ status: z.enum(['queued', 'sent', 'failed', 'dead']).optional() }),
      req.query,
    );
    const result = await service.listEmailDeliveries(query);
    res.json({
      deliveries: result.deliveries,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  router.get('/admin/background-jobs', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(
      paginationQuery.extend({
        status: z.enum(['pending', 'processing', 'done', 'failed']).optional(),
        type: z.string().trim().max(80).optional(),
      }),
      req.query,
    );
    const result = await service.listBackgroundJobs(query);
    res.json({
      jobs: result.jobs,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  router.post('/admin/background-jobs/:id/retry', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    res.json(await service.retryBackgroundJob(req.user!.id, req.params.id ?? ''));
  }));

  router.get('/admin/audit-logs', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const query = parseQuery(paginationQuery, req.query);
    const result = await service.listAuditLogs(query);
    res.json({
      logs: result.logs,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    });
  }));

  return router;
}
