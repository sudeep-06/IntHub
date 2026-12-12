import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { PgQueue } from '../src/infra/queue';
import { backgroundJobs, emailDeliveries } from '../src/infra/db/schema';
import { createTestContext, drainQueue, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('queue hardening & observability (P4)', () => {
  let ctx: TestContext;
  let admin: Agent;
  let candidate: Agent;
  let recruiter: Agent;
  let jobId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = request.agent(ctx.created.app);
    await admin
      .post('/api/v1/auth/register')
      .send({ name: 'Root Admin', email: 'admin@inthub.app', password: 'admin-password-123' })
      .expect(201);
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Case Candidate', email: 'case@example.com', password: 'candidate-pass-123' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@obs.example', 'Hank HR');
    recruiter = rec.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'ObsCo' }).expect(201);
    const job = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId: company.body.company.id, title: 'Observable Role', description: 'A role', tags: ['TypeScript'] })
      .expect(201);
    jobId = job.body.job.id as string;
    await recruiter.post(`/api/v1/jobs/${jobId}/publish`).expect(200);
    await drainQueue(ctx);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('reclaims jobs stranded in processing after a worker crash', async () => {
    const queue = new PgQueue(ctx.created.db);
    const id = await queue.enqueue('application.notification', {
      userId: 'nobody', type: 'test.reclaim', title: 'reclaim probe',
    }, { idempotencyKey: 'reclaim-probe-1' });
    const claimed = await queue.claimNext();
    expect(claimed?.id).toBe(id);
    // Simulate crash: job stays processing with an old updated_at.
    await ctx.created.db
      .update(backgroundJobs)
      .set({ updatedAt: new Date(Date.now() - 30 * 60_000) })
      .where(eq(backgroundJobs.id, id));
    const reclaimed = await queue.claimNext();
    expect(reclaimed?.id).toBe(id);
    expect(reclaimed?.attempts).toBe(2);
    await queue.complete(id);
  });

  it('application events produce tracked email deliveries (submitted + shortlisted)', async () => {
    const applied = await candidate.post('/api/v1/applications').send({ jobId }).expect(201);
    const applicationId = applied.body.application.id as string;
    await drainQueue(ctx);

    const rows = await ctx.created.db.select().from(emailDeliveries);
    const submitted = rows.find((r) => r.template === 'application_submitted');
    expect(submitted?.status).toBe('sent');
    expect(submitted?.provider).toBe('mock');

    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'under_review' })
      .expect(200);
    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'shortlisted' })
      .expect(200);
    await drainQueue(ctx);

    const all = await ctx.created.db.select().from(emailDeliveries);
    const shortlisted = all.find((r) => r.template === 'application_shortlisted');
    expect(shortlisted?.status).toBe('sent');
    expect(shortlisted?.toEmail).toBe('case@example.com');
  });

  it('withdrawal notifies recruiters in-app and by email', async () => {
    const apps = await recruiter.get('/api/v1/recruiters/applications').expect(200);
    const applicationId = apps.body.applications[0].id as string;
    await candidate.post(`/api/v1/applications/${applicationId}/withdraw`).expect(200);
    await drainQueue(ctx);

    const notifs = await recruiter.get('/api/v1/notifications').expect(200);
    expect(notifs.body.notifications.some((n: { type: string }) => n.type === 'application.withdrawn')).toBe(true);
    const rows = await ctx.created.db.select().from(emailDeliveries);
    expect(rows.some((r) => r.template === 'application_withdrawn' && r.status === 'sent')).toBe(true);
  });

  it('admin integrations health reflects provider, storage, and queue state', async () => {
    const health = await admin.get('/api/v1/admin/integrations/health').expect(200);
    expect(health.body.email.provider).toBe('mock');
    expect(health.body.email.configured).toBe(true);
    expect(health.body.storage.kind).toBe('local');
    expect(health.body.email.deliveriesByStatus.sent).toBeGreaterThanOrEqual(1);

    await candidate.get('/api/v1/admin/integrations/health').expect(403);
  });

  it('failed jobs are visible and retryable by admins only', async () => {
    const queue = new PgQueue(ctx.created.db);
    const jobRowId = await queue.enqueue('resume.process', { resumeId: 'does-not-exist' }, {
      idempotencyKey: 'admin-retry-probe',
      maxAttempts: 1,
    });
    await drainQueue(ctx); // will fail (resume missing) and dead-letter

    const listed = await admin.get('/api/v1/admin/background-jobs?status=failed').expect(200);
    const found = listed.body.jobs.find((j: { id: string }) => j.id === jobRowId);
    expect(found).toBeTruthy();
    expect(found.type).toBe('resume.process');

    await candidate.post(`/api/v1/admin/background-jobs/${jobRowId}/retry`).send({}).expect(403);

    const retried = await admin.post(`/api/v1/admin/background-jobs/${jobRowId}/retry`).send({}).expect(200);
    expect(retried.body.ok).toBe(true);
    const [row] = await ctx.created.db.select().from(backgroundJobs).where(eq(backgroundJobs.id, jobRowId));
    expect(row?.status).toBe('pending');
    expect(row?.attempts).toBe(0);
  });

  it('email delivery enqueue is idempotent (one delivery, one provider send)', async () => {
    const before = ctx.mockEmail.sent.filter((m) => m.idempotencyKey === 'dedupe-probe-1').length;
    const first = await ctx.created.email.enqueue({
      to: 'dedupe@example.com', template: 'password_reset',
      data: { resetUrl: 'http://127.0.0.1/reset-password?token=x' },
      idempotencyKey: 'dedupe-probe-1',
    });
    const second = await ctx.created.email.enqueue({
      to: 'dedupe@example.com', template: 'password_reset',
      data: { resetUrl: 'http://127.0.0.1/reset-password?token=x' },
      idempotencyKey: 'dedupe-probe-1',
    });
    expect(second.id).toBe(first.id);
    await drainQueue(ctx);
    const after = ctx.mockEmail.sent.filter((m) => m.idempotencyKey === 'dedupe-probe-1').length;
    expect(after - before).toBe(1);
  });
});
