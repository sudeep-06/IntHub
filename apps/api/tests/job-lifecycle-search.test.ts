import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';
import { JobsRepository } from '../src/modules/jobs/repository';
import { JobsService } from '../src/modules/jobs/service';
import { CompaniesRepository } from '../src/modules/companies/repository';
import { CompaniesService } from '../src/modules/companies/service';
import { PgQueue } from '../src/infra/queue';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

async function createJob(agent: Agent, companyId: string, overrides: Record<string, unknown> = {}) {
  const res = await agent
    .post('/api/v1/jobs')
    .send({
      companyId,
      title: 'Backend Engineer',
      description: 'Build APIs with Node and PostgreSQL',
      tags: ['Node.js', 'PostgreSQL'],
      ...overrides,
    })
    .expect(201);
  return res.body.job as { id: string };
}

suite('job lifecycle & search (P2)', () => {
  let ctx: TestContext;
  let recruiter: Agent;
  let outsider: Agent;
  let companyId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    const rec = await registerRecruiter(ctx, 'hr@search.example', 'Hank HR');
    recruiter = rec.agent;
    const other = await registerRecruiter(ctx, 'hr@other.example', 'Ollie Other');
    outsider = other.agent;
    const company = await recruiter
      .post('/api/v1/companies')
      .send({ name: 'SearchCo', industry: 'Software' })
      .expect(201);
    companyId = company.body.company.id as string;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('draft jobs are invisible publicly; publish makes them visible', async () => {
    const job = await createJob(recruiter, companyId, { title: 'Draftvisible Role' });
    const before = await request(ctx.created.app).get('/api/v1/jobs?q=Draftvisible').expect(200);
    expect(before.body.jobs).toHaveLength(0);
    await request(ctx.created.app).get(`/api/v1/jobs/${job.id}`).expect(404);

    await recruiter.post(`/api/v1/jobs/${job.id}/publish`).expect(200);
    const after = await request(ctx.created.app).get('/api/v1/jobs?q=Draftvisible').expect(200);
    expect(after.body.jobs).toHaveLength(1);
  });

  it('non-members cannot edit or publish another company job', async () => {
    const job = await createJob(recruiter, companyId);
    await outsider.patch(`/api/v1/jobs/${job.id}`).send({ title: 'Hijacked' }).expect(403);
    await outsider.post(`/api/v1/jobs/${job.id}/publish`).expect(403);
  });

  it('lifecycle transitions enforce valid edges', async () => {
    const job = await createJob(recruiter, companyId, { title: 'Lifecycle Role' });
    await recruiter.post(`/api/v1/jobs/${job.id}/pause`).expect(409);
    await recruiter.post(`/api/v1/jobs/${job.id}/publish`).expect(200);
    const paused = await recruiter.post(`/api/v1/jobs/${job.id}/pause`).expect(200);
    expect(paused.body.job.status).toBe('paused');
    const reopened = await recruiter.post(`/api/v1/jobs/${job.id}/reopen`).expect(200);
    expect(reopened.body.job.status).toBe('published');
    const closed = await recruiter.post(`/api/v1/jobs/${job.id}/close`).expect(200);
    expect(closed.body.job.status).toBe('closed');
    await recruiter.post(`/api/v1/jobs/${job.id}/publish`).expect(409);
    const archived = await recruiter.post(`/api/v1/jobs/${job.id}/archive`).expect(200);
    expect(archived.body.job.status).toBe('archived');
  });

  it('filters by salary range, workplace, and skills server-side', async () => {
    const a = await createJob(recruiter, companyId, {
      title: 'Salary Alpha',
      salaryMin: 50000,
      salaryMax: 70000,
      workplaceType: 'remote',
      employmentType: 'Full-time',
    });
    const b = await createJob(recruiter, companyId, {
      title: 'Salary Beta',
      salaryMin: 120000,
      salaryMax: 150000,
      workplaceType: 'onsite',
      employmentType: 'Contract',
      tags: ['Python'],
    });
    await recruiter.post(`/api/v1/jobs/${a.id}/publish`).expect(200);
    await recruiter.post(`/api/v1/jobs/${b.id}/publish`).expect(200);

    const bySalary = await request(ctx.created.app).get('/api/v1/jobs?salaryMin=100000&salaryMax=160000').expect(200);
    const ids = bySalary.body.jobs.map((j: { id: string }) => j.id);
    expect(ids).toContain(b.id);
    expect(ids).not.toContain(a.id);

    const byWorkplace = await request(ctx.created.app).get('/api/v1/jobs?workplace=remote&q=Salary').expect(200);
    expect(byWorkplace.body.jobs.map((j: { id: string }) => j.id)).toEqual([a.id]);

    const bySkill = await request(ctx.created.app).get('/api/v1/jobs?skills=python').expect(200);
    expect(bySkill.body.jobs.map((j: { id: string }) => j.id)).toContain(b.id);
  });

  it('sorts by salary and paginates stably', async () => {
    const asc = await request(ctx.created.app).get('/api/v1/jobs?sort=salary_asc&limit=100').expect(200);
    const maxima = asc.body.jobs.map((j: { salaryMax: number | null }) => j.salaryMax).filter((v: number | null) => v != null);
    const sorted = [...maxima].sort((x: number, y: number) => x - y);
    expect(maxima).toEqual(sorted);

    const page1 = await request(ctx.created.app).get('/api/v1/jobs?sort=newest&page=1&limit=2').expect(200);
    const page2 = await request(ctx.created.app).get('/api/v1/jobs?sort=newest&page=2&limit=2').expect(200);
    const ids1 = page1.body.jobs.map((j: { id: string }) => j.id);
    const ids2 = page2.body.jobs.map((j: { id: string }) => j.id);
    expect(ids1.filter((id: string) => ids2.includes(id))).toHaveLength(0);
    expect(page1.body.meta.total).toBeGreaterThanOrEqual(3);
  });

  it('full-text search matches description keywords', async () => {
    const job = await createJob(recruiter, companyId, {
      title: 'Platform Engineer',
      description: 'Kubernetes cluster automation specialist',
      tags: ['DevOps'],
    });
    await recruiter.post(`/api/v1/jobs/${job.id}/publish`).expect(200);
    const res = await request(ctx.created.app).get('/api/v1/jobs?q=kubernetes').expect(200);
    expect(res.body.jobs.map((j: { id: string }) => j.id)).toContain(job.id);
  });

  it('expireDueJobs sweeps past-deadline jobs out of the public feed', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const job = await createJob(recruiter, companyId, {
      title: 'Expiring Role',
      applicationDeadline: future,
    });
    await recruiter.post(`/api/v1/jobs/${job.id}/publish`).expect(200);
    await recruiter
      .patch(`/api/v1/jobs/${job.id}`)
      .send({ applicationDeadline: new Date(Date.now() - 1000).toISOString() })
      .expect(200);

    const queue = new PgQueue(ctx.created.db);
    const companies = new CompaniesService(new CompaniesRepository(ctx.created.db), ctx.created.db, ctx.created.email, ctx.created.env.appBaseUrl);
    const { UsersRepository } = await import('../src/modules/users/repository');
    const service = new JobsService(
      ctx.created.env,
      new JobsRepository(ctx.created.db),
      companies,
      ctx.created.db,
      queue,
      ctx.created.email,
      new UsersRepository(ctx.created.db),
    );
    const result = await service.expireDueJobs();
    expect(result.expired).toBeGreaterThanOrEqual(1);
    await request(ctx.created.app).get(`/api/v1/jobs/${job.id}`).expect(404);
  });
});
