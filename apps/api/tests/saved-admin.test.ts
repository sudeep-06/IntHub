import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('saved jobs & admin moderation (P2)', () => {
  let ctx: TestContext;
  let candidate: Agent;
  let recruiter: Agent;
  let admin: Agent;
  let jobId: string;
  let companyId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Saver', email: 'saver@example.com', password: 'candidate-pass-123' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@saved.example', 'Hank HR');
    recruiter = rec.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'SaveCo' }).expect(201);
    companyId = company.body.company.id as string;
    admin = request.agent(ctx.created.app);
    await admin
      .post('/api/v1/auth/register')
      .send({ name: 'Root Admin', email: 'admin@inthub.app', password: 'admin-password-123' })
      .expect(201);
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function publishedJob(title: string): Promise<string> {
    const created = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId, title, description: 'A saved role', tags: ['Ops'] })
      .expect(201);
    await recruiter.post(`/api/v1/jobs/${created.body.job.id}/publish`).expect(200);
    return created.body.job.id as string;
  }

  it('saved jobs paginate, dedupe, and isolate per user', async () => {
    const j1 = await publishedJob('Saved One');
    const j2 = await publishedJob('Saved Two');
    jobId = j1;
    await candidate.post(`/api/v1/jobs/${j1}/save`).expect(201);
    await candidate.post(`/api/v1/jobs/${j1}/save`).expect(201); // idempotent
    await candidate.post(`/api/v1/jobs/${j2}/save`).expect(201);

    const page1 = await candidate.get('/api/v1/saved?page=1&limit=1').expect(200);
    expect(page1.body.jobs).toHaveLength(1);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });

    const recruiterSaved = await recruiter.get('/api/v1/saved').expect(200);
    expect(recruiterSaved.body.jobs).toHaveLength(0);

    await candidate.delete(`/api/v1/jobs/${j2}/save`).expect(200);
    const after = await candidate.get('/api/v1/saved').expect(200);
    expect(after.body.jobs).toHaveLength(1);
  });

  it('admin can list companies/jobs, moderate a job, and read the audit log', async () => {
    const companies = await admin.get('/api/v1/admin/companies').expect(200);
    expect(companies.body.companies.some((c: { id: string }) => c.id === companyId)).toBe(true);

    const jobs = await admin.get('/api/v1/admin/jobs?status=published').expect(200);
    expect(jobs.body.jobs.some((j: { id: string }) => j.id === jobId)).toBe(true);

    const moderated = await admin
      .patch(`/api/v1/admin/jobs/${jobId}/moderate`)
      .send({ action: 'archive' })
      .expect(200);
    expect(moderated.body.job.status).toBe('archived');
    await request(ctx.created.app).get(`/api/v1/jobs/${jobId}`).expect(404);

    const logs = await admin.get('/api/v1/admin/audit-logs?limit=50').expect(200);
    expect(logs.body.logs.some((l: { action: string }) => l.action === 'admin.job_archive')).toBe(true);
  });

  it('non-admins cannot access moderation endpoints', async () => {
    await candidate.get('/api/v1/admin/companies').expect(403);
    await candidate.get('/api/v1/admin/jobs').expect(403);
    await candidate.get('/api/v1/admin/audit-logs').expect(403);
  });

  it('suspending a user blocks their login', async () => {
    const me = await candidate.get('/api/v1/auth/me').expect(200);
    await admin
      .patch(`/api/v1/admin/users/${me.body.user.id}`)
      .send({ status: 'disabled' })
      .expect(200);
    await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'saver@example.com', password: 'candidate-pass-123' })
      .expect(401);
    // Existing session is also rejected on next request (attachUser checks status).
    await candidate.get('/api/v1/auth/me').expect(200);
    const meAfter = await candidate.get('/api/v1/users/me').expect(401);
    expect(meAfter.body.error.code).toBe('UNAUTHORIZED');
  });
});
