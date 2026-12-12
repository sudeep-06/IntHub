import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;

suite('API foundation: envelopes, pagination, health, rate limiting', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('serves liveness and readiness health endpoints', async () => {
    const live = await request(ctx.created.app).get('/api/v1/health').expect(200);
    expect(live.body.ok).toBe(true);
    const ready = await request(ctx.created.app).get('/api/v1/health/ready').expect(200);
    expect(ready.body.ok).toBe(true);
    expect(ready.body.db).toBe('up');
    const legacy = await request(ctx.created.app).get('/api/health').expect(200);
    expect(legacy.body.ok).toBe(true);
  });

  it('returns the standardized error envelope for unknown routes', async () => {
    const res = await request(ctx.created.app).get('/api/v1/does-not-exist').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
    expect(res.body.requestId).toBeTruthy();
  });

  it('paginates job listings with standardized meta', async () => {
    const rec = await registerRecruiter(ctx, 'jobs@acme.example');
    const company = await rec.agent.post('/api/v1/companies').send({ name: 'Pagination Co' }).expect(201);
    for (const title of ['Alpha Role', 'Beta Role', 'Gamma Role']) {
      const created = await rec.agent
        .post('/api/v1/jobs')
        .send({ companyId: company.body.company.id, title, tags: ['Ops'], description: 'Operations role' })
        .expect(201);
      await rec.agent.post('/api/v1/jobs/' + created.body.job.id + '/publish').expect(200);
    }
    const page1 = await request(ctx.created.app).get('/api/v1/jobs?page=1&limit=2').expect(200);
    expect(page1.body.jobs).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });
    const page2 = await request(ctx.created.app).get('/api/v1/jobs?page=2&limit=2').expect(200);
    expect(page2.body.jobs).toHaveLength(1);
  });

  it('rejects out-of-range pagination with VALIDATION_FAILED', async () => {
    const res = await request(ctx.created.app).get('/api/v1/jobs?limit=500').expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('rate-limits repeated authentication failures', async () => {
    const limited = await createTestContext({ authRateLimitMax: 3 });
    try {
      for (let i = 0; i < 3; i += 1) {
        await request(limited.created.app)
          .post('/api/v1/auth/login')
          .send({ email: 'nobody@example.com', password: 'bad-password-123' })
          .expect(401);
      }
      const blocked = await request(limited.created.app)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'bad-password-123' })
        .expect(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });
});
