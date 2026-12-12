import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth, requireRecruiter } from '../../middleware/auth';
import { asyncHandler, parseBody, parseQuery, paginationQuery, sendList } from '../../shared/http';
import type { SkillsRepository } from '../skills/repository';
import type { UsersService } from '../users/service';
import type { JobMatchContext } from '../../matching';
import { JobsService } from './service';

const listQuery = paginationQuery.extend({
  q: z.string().trim().max(120).optional(),
  remote: z.enum(['1', '0']).optional(),
  workplace: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  employmentType: z.string().trim().max(60).optional(),
  location: z.string().trim().max(120).optional(),
  source: z.string().trim().max(60).optional(),
  companyId: z.string().max(128).optional(),
  industry: z.string().trim().max(120).optional(),
  salaryMin: z.coerce.number().int().min(0).max(10_000_000).optional(),
  salaryMax: z.coerce.number().int().min(0).max(10_000_000).optional(),
  experienceMin: z.coerce.number().int().min(0).max(60).optional(),
  experienceMax: z.coerce.number().int().min(0).max(60).optional(),
  postedDays: z.coerce.number().int().min(1).max(365).optional(),
  skills: z.string().trim().max(500).optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  sort: z.enum(['relevant', 'newest', 'salary_asc', 'salary_desc']).optional(),
});

const jobFields = z.object({
  companyId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  department: z.string().trim().max(120).optional(),
  location: z.string().trim().max(160).optional(),
  remote: z.boolean().optional(),
  workplaceType: z.enum(['remote', 'hybrid', 'onsite']).optional(),
  employmentType: z.string().trim().max(60).optional(),
  salary: z.string().trim().max(200).optional(),
  salaryMin: z.number().int().min(0).max(10_000_000).nullable().optional(),
  salaryMax: z.number().int().min(0).max(10_000_000).nullable().optional(),
  salaryCurrency: z.string().trim().max(12).optional(),
  experienceMinYears: z.number().int().min(0).max(60).nullable().optional(),
  experienceMaxYears: z.number().int().min(0).max(60).nullable().optional(),
  responsibilities: z.string().trim().max(20000).optional(),
  qualifications: z.string().trim().max(20000).optional(),
  benefits: z.string().trim().max(10000).optional(),
  educationRequirement: z.string().trim().max(500).optional(),
  description: z.string().trim().max(20000).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  preferredSkills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  url: z.string().trim().max(2000).optional(),
  applicationDeadline: z.string().datetime().nullable().optional(),
  vacancyCount: z.number().int().min(1).max(10000).optional(),
});

function toEmployerInput(body: z.infer<typeof jobFields>) {
  return {
    ...body,
    applicationDeadline: body.applicationDeadline ? new Date(body.applicationDeadline) : null,
  };
}

export function jobRoutes(
  service: JobsService,
  skillsRepo: SkillsRepository,
  usersService: UsersService,
  onRefreshRequested?: () => Promise<void>,
): Router {
  const router = Router();

  async function candidateContext(req: import('express').Request): Promise<JobMatchContext | undefined> {
    if (!req.user) return undefined;
    const view = await usersService.getView(req.user.id).catch(() => undefined);
    if (!view) return undefined;
    const profile = view.candidateProfile;
    return {
      candidateExperienceYears: profile?.experienceYears ?? null,
      candidateWorkModes: view.settings?.workModes ?? [],
      candidateLocation: profile?.location ?? '',
      candidateRoleHints: [profile?.designation ?? '', profile?.headline ?? '', ...(view.settings?.roleTypes ?? [])],
      expectedSalary: profile?.expectedSalary ?? '',
    };
  }

  router.get('/jobs', asyncHandler(async (req, res) => {
    const query = parseQuery(listQuery, req.query);
    try {
      await service.ensureFresh();
    } catch {
      // Cached rows (if any) still answer the request.
    }
    if (onRefreshRequested) {
      void onRefreshRequested().catch(() => undefined);
    }
    const skills = req.user ? await skillsRepo.namesForUser(req.user.id) : [];
    const result = await service.listForUser({
      candidateContext: await candidateContext(req),
      filters: {
        q: query.q,
        remoteOnly: query.remote === '1',
        workplaceType: query.workplace,
        employmentType: query.employmentType,
        location: query.location,
        source: query.source,
        companyId: query.companyId,
        industry: query.industry,
        salaryMin: query.salaryMin,
        salaryMax: query.salaryMax,
        experienceMin: query.experienceMin,
        experienceMax: query.experienceMax,
        postedWithinDays: query.postedDays,
        requiredSkills: query.skills ? query.skills.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      },
      skills,
      minScore: query.minScore,
      sort: query.sort,
      page: query.page,
      limit: query.limit,
    });
    res.json({ jobs: result.items, meta: result.meta, total: result.meta.total, skillsUsed: result.skillsUsed });
  }));

  router.get('/jobs/mine', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const query = parseQuery(
      z.object({ companyId: z.string().uuid(), status: z.string().max(32).optional() }),
      req.query,
    );
    res.json({ jobs: await service.listForCompany(req.user!, query.companyId, query.status) });
  }));

  router.get('/jobs/suggestions', asyncHandler(async (req, res) => {
    const query = parseQuery(z.object({ q: z.string().trim().max(80).default('') }), req.query);
    res.json(await service.suggestions(query.q));
  }));

  router.get('/jobs/:id', asyncHandler(async (req, res) => {
    try {
      await service.ensureFresh();
    } catch {
      /* cached data is fine */
    }
    const skills = req.user ? await skillsRepo.namesForUser(req.user.id) : [];
    const job = await service.getForActor(req.user, req.params.id ?? '', skills, await candidateContext(req));
    const saved = req.user ? await service.isSaved(req.user.id, job.id) : false;
    res.json({ job, saved });
  }));

  router.post('/jobs', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(jobFields, req.body);
    const job = await service.createDraft(req.user!, toEmployerInput(body));
    res.status(201).json({ job });
  }));

  router.patch('/jobs/:id', requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
    const body = parseBody(jobFields.partial().omit({ companyId: true }), req.body);
    const job = await service.updateJob(req.user!, req.params.id ?? '', toEmployerInput(body as z.infer<typeof jobFields>));
    res.json({ job });
  }));

  for (const action of ['publish', 'pause', 'reopen', 'close', 'archive'] as const) {
    router.post(`/jobs/:id/${action}`, requireAuth, requireRecruiter, asyncHandler(async (req, res) => {
      res.json({ job: await service.transition(req.user!, req.params.id ?? '', action) });
    }));
  }

  router.post('/jobs/refresh', requireAuth, requireAdmin, asyncHandler(async (_req, res) => {
    res.json(await service.refresh());
  }));

  router.get('/saved', requireAuth, asyncHandler(async (req, res) => {
    const query = parseQuery(paginationQuery, req.query);
    const skills = await skillsRepo.namesForUser(req.user!.id);
    const result = await service.listSavedPaged(req.user!.id, skills, query.page, query.limit);
    sendList(res, 'jobs', result.items, result.meta);
  }));

  router.post('/jobs/:id/save', requireAuth, asyncHandler(async (req, res) => {
    await service.save(req.user!.id, req.params.id ?? '');
    res.status(201).json({ saved: true });
  }));

  router.delete('/jobs/:id/save', requireAuth, asyncHandler(async (req, res) => {
    await service.unsave(req.user!.id, req.params.id ?? '');
    res.json({ saved: false });
  }));

  return router;
}
