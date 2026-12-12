import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, drainQueue, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;

type Agent = ReturnType<typeof request.agent>;

suite('marketplace flow: company -> job -> application -> notifications', () => {
  let ctx: TestContext;
  let recruiter: Agent;
  let candidate: Agent;
  let jobId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Case Candidate', email: 'case@example.com', password: 'candidate-pass-123' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@globex.example', 'Hank HR');
    recruiter = rec.agent;

    const company = await recruiter
      .post('/api/v1/companies')
      .send({ name: 'Globex', industry: 'Software', location: 'Berlin' })
      .expect(201);
    expect(company.body.company.slug).toBe('globex');

    const job = await recruiter
      .post('/api/v1/jobs')
      .send({
        companyId: company.body.company.id,
        title: 'Backend Engineer',
        location: 'Remote',
        remote: true,
        tags: ['Node.js', 'PostgreSQL'], description: 'Build backend services',
      })
      .expect(201);
    jobId = job.body.job.id as string;
    await recruiter.post('/api/v1/jobs/' + jobId + '/publish').expect(200);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('lists the employer-posted job in the public feed', async () => {
    const res = await request(ctx.created.app).get('/api/v1/jobs?q=Backend').expect(200);
    expect(res.body.jobs.some((j: { id: string }) => j.id === jobId)).toBe(true);
  });

  it('candidate applies and the recruiter is notified', async () => {
    const created = await candidate.post('/api/v1/applications').send({ jobId }).expect(201);
    expect(created.body.created).toBe(true);
    expect(created.body.application.stage).toBe('applied');

    const again = await candidate.post('/api/v1/applications').send({ jobId }).expect(200);
    expect(again.body.created).toBe(false);

    await drainQueue(ctx);
    const notifications = await recruiter.get('/api/v1/notifications?unread=true').expect(200);
    expect(notifications.body.unreadCount).toBeGreaterThanOrEqual(1);
    expect(notifications.body.notifications.some((n: { type: string }) => n.type === 'application.submitted')).toBe(true);
  });

  it('recruiter advances the stage and the candidate is notified', async () => {
    const apps = await recruiter.get('/api/v1/recruiters/applications').expect(200);
    const applicationId = apps.body.applications[0].id as string;
    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'under_review' })
      .expect(200);

    await drainQueue(ctx);
    const notifications = await candidate.get('/api/v1/notifications').expect(200);
    const stageNote = notifications.body.notifications.find(
      (n: { type: string }) => n.type === 'application.status_changed',
    );
    expect(stageNote).toBeTruthy();
  });

  it('saved jobs are isolated per user', async () => {
    await candidate.post(`/api/v1/jobs/${jobId}/save`).expect(201);
    const saved = await candidate.get('/api/v1/saved').expect(200);
    expect(saved.body.jobs).toHaveLength(1);
    const recruiterSaved = await recruiter.get('/api/v1/saved').expect(200);
    expect(recruiterSaved.body.jobs).toHaveLength(0);
  });

  it('supports text resume save/read for the owner only', async () => {
    await candidate
      .put('/api/v1/resume')
      .send({ title: 'Case Resume', summary: 'Backend dev', bullets: 'Built APIs' })
      .expect(200);
    const own = await candidate.get('/api/v1/resume').expect(200);
    expect(own.body.resume.title).toBe('Case Resume');
    const other = await recruiter.get('/api/v1/resume').expect(200);
    expect(other.body.resume.title).toBe('');
  });
});
