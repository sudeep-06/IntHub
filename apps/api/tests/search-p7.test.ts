import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('search, relevance, dedupe, suggestions, saved searches (P7)', () => {
  let ctx: TestContext;
  let candidate: Agent;
  let recruiter: Agent;
  let otherCandidate: Agent;
  let companyId: string;

  async function publish(agent: Agent, overrides: Record<string, unknown>): Promise<string> {
    const created = await agent
      .post('/api/v1/jobs')
      .send({ companyId, title: 'Role', description: 'Desc', tags: ['TypeScript'], ...overrides })
      .expect(201);
    await agent.post(`/api/v1/jobs/${created.body.job.id}/publish`).expect(200);
    return created.body.job.id as string;
  }

  beforeAll(async () => {
    ctx = await createTestContext();
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Search Candidate', email: 'search-cand@example.com', password: 'search-pass-123' })
      .expect(201);
    await candidate.post('/api/v1/skills').send({ name: 'TypeScript' }).expect(201);
    await candidate
      .put('/api/v1/candidates/me')
      .send({ headline: 'Senior TypeScript Engineer', experienceYears: 6, expectedSalary: '€80k', location: 'Berlin' })
      .expect(200);
    await candidate.put('/api/v1/settings').send({ workModes: ['Remote'] }).expect(200);

    otherCandidate = request.agent(ctx.created.app);
    await otherCandidate
      .post('/api/v1/auth/register')
      .send({ name: 'Other Candidate', email: 'search-other@example.com', password: 'search-pass-123' })
      .expect(201);

    const rec = await registerRecruiter(ctx, 'hr@searchp7.example', 'Hank HR');
    recruiter = rec.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'RelevanceCo' }).expect(201);
    companyId = company.body.company.id as string;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('exact title phrase outranks body-only keyword matches', async () => {
    const exact = await publish(recruiter, { title: 'React Engineer', description: 'Build scalable systems' });
    const bodyOnly = await publish(recruiter, {
      title: 'Platform Engineer',
      description: 'We need a react engineer for our team',
    });
    const res = await request(ctx.created.app).get('/api/v1/jobs?q=react%20engineer&sort=relevant&limit=10').expect(200);
    const ids = res.body.jobs.map((j: { id: string }) => j.id);
    expect(ids).toContain(exact);
    expect(ids).toContain(bodyOnly);
    expect(ids.indexOf(exact)).toBeLessThan(ids.indexOf(bodyOnly));
  });

  it('cross-source duplicates collapse by fingerprint in the feed', async () => {
    const a = await publish(recruiter, {
      title: 'Duplicate Probe Role',
      description: 'Same posting text',
      location: 'Berlin',
    });
    const b = await publish(recruiter, {
      title: 'Duplicate Probe Role',
      description: 'Same posting text',
      location: 'Berlin',
    });
    const res = await request(ctx.created.app).get('/api/v1/jobs?q=Duplicate%20Probe&sort=newest&limit=10').expect(200);
    const occurrences = res.body.jobs.filter((j: { id: string }) => j.id === a || j.id === b);
    expect(occurrences).toHaveLength(1);
    expect(res.body.meta.total).toBe(1); // deduped count, accurate pagination metadata (P8)
  });

  it('suggestions come from real platform data (companies and skills)', async () => {
    const res = await request(ctx.created.app).get('/api/v1/jobs/suggestions?q=relevance').expect(200);
    expect(res.body.companies).toContain('RelevanceCo');
    const skillRes = await request(ctx.created.app).get('/api/v1/jobs/suggestions?q=type').expect(200);
    expect(skillRes.body.skills.some((s: string) => s.toLowerCase().includes('typescript'))).toBe(true);
  });

  it('context scoring exposes explainable components from the real profile', async () => {
    const jobId = await publish(recruiter, {
      title: 'Senior TypeScript Engineer',
      description: 'Context probe role',
      workplaceType: 'remote',
      salaryMin: 70000,
      salaryMax: 90000,
      experienceMinYears: 2,
      requiredSkills: ['TypeScript'],
      preferredSkills: ['Go'],
    });
    const detail = await candidate.get(`/api/v1/jobs/${jobId}`).expect(200);
    const job = detail.body.job;
    expect(job.requiredSkills).toEqual(['typescript']);
    expect(job.components.experience).toBe(100);
    expect(job.components.location).toBe(100);
    expect(job.components.salary).toBe(100);
    expect(job.components.role).not.toBeNull();
    expect(job.score).toBeGreaterThan(50);
  });

  it('combined filters intersect correctly', async () => {
    const res = await request(ctx.created.app)
      .get('/api/v1/jobs?workplace=remote&salaryMin=85000&salaryMax=95000&skills=typescript')
      .expect(200);
    for (const job of res.body.jobs) {
      expect(job.workplaceType).toBe('remote');
      expect(job.salaryMax ?? job.salaryMin).toBeGreaterThanOrEqual(85000);
    }
    expect(res.body.jobs.length).toBeGreaterThanOrEqual(1);
  });

  it('saved searches persist per-user with sanitized params', async () => {
    const created = await candidate
      .post('/api/v1/searches')
      .send({ name: 'Remote TS roles', params: { workplace: 'remote', salaryMin: '50000', evil: 'drop-me', nested: { x: 1 } } })
      .expect(201);
    expect(created.body.search.params).toEqual({ workplace: 'remote', salaryMin: '50000' });

    const list = await candidate.get('/api/v1/searches').expect(200);
    expect(list.body.searches).toHaveLength(1);

    // Another candidate cannot delete or see it.
    await otherCandidate.delete(`/api/v1/searches/${created.body.search.id}`).expect(404);
    const otherList = await otherCandidate.get('/api/v1/searches').expect(200);
    expect(otherList.body.searches).toHaveLength(0);

    await candidate.delete(`/api/v1/searches/${created.body.search.id}`).expect(200);
    const after = await candidate.get('/api/v1/searches').expect(200);
    expect(after.body.searches).toHaveLength(0);
  });

  it('signed-in score-ordered feed works with the SQL-ordered candidate window (P8 regression)', async () => {
    const res = await candidate.get('/api/v1/jobs?limit=5').expect(200);
    expect(Array.isArray(res.body.jobs)).toBe(true);
    const scores = res.body.jobs.map((j: { score: number | null }) => j.score ?? -1);
    const sortedDesc = [...scores].sort((a: number, b: number) => b - a);
    expect(scores).toEqual(sortedDesc);
  });

  it('unauthenticated saved-search access is rejected', async () => {
    await request(ctx.created.app).get('/api/v1/searches').expect(401);
    await request(ctx.created.app).post('/api/v1/searches').send({ name: 'x', params: {} }).expect(401);
  });
});
