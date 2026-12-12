import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;

suite('authentication lifecycle', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('registers a candidate, issues an HttpOnly session cookie, and resolves /auth/me', async () => {
    const res = await ctx.agent
      .post('/api/v1/auth/register')
      .send({ name: 'Ada Candidate', email: 'ada@example.com', password: 'ada-password-123' })
      .expect(201);
    expect(res.body.user.role).toBe('candidate');
    expect(res.body.user.email).toBe('ada@example.com');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(res.headers['set-cookie']?.[0]).toContain('inthub_session=');
    const me = await ctx.agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.user.email).toBe('ada@example.com');
  });

  it('rejects duplicate registration with a standardized CONFLICT error', async () => {
    const res = await ctx.agent
      .post('/api/v1/auth/register')
      .send({ name: 'Ada Again', email: 'ada@example.com', password: 'ada-password-123' })
      .expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects invalid registration payloads with VALIDATION_FAILED', async () => {
    const res = await ctx.agent
      .post('/api/v1/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('returns the same generic error for unknown email and wrong password', async () => {
    const wrong = await ctx.agent
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'wrong-password-1' })
      .expect(401);
    const unknown = await ctx.agent
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@example.com', password: 'wrong-password-1' })
      .expect(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    expect(wrong.body.error.code).toBe('UNAUTHORIZED');
  });

  it('logs out by revoking the session server-side', async () => {
    await ctx.agent.post('/api/v1/auth/logout').expect(200);
    const me = await ctx.agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.user).toBeNull();
    const skills = await ctx.agent.get('/api/v1/skills').expect(401);
    expect(skills.body.error.code).toBe('UNAUTHORIZED');
  });

  it('changing password revokes other sessions but keeps the current one', async () => {
    const first = request.agent(ctx.created.app);
    const second = request.agent(ctx.created.app);
    await first
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'ada-password-123' })
      .expect(200);
    await second
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'ada-password-123' })
      .expect(200);

    await first
      .put('/api/v1/users/me/password')
      .send({ currentPassword: 'ada-password-123', newPassword: 'ada-new-password-456' })
      .expect(200);

    const secondMe = await second.get('/api/v1/auth/me').expect(200);
    expect(secondMe.body.user).toBeNull();

    const firstMe = await first.get('/api/v1/auth/me').expect(200);
    expect(firstMe.body.user.email).toBe('ada@example.com');

    await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'ada-password-123' })
      .expect(401);
    await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'ada@example.com', password: 'ada-new-password-456' })
      .expect(200);
  });

  it('signs in the env-configured demo account', async () => {
    const agent = request.agent(ctx.created.app);
    const res = await agent.post('/api/v1/auth/demo').expect(200);
    expect(res.body.user.email).toBe('demo@inthub.app');
    expect(res.body.user.role).toBe('candidate');
  });

  it('supports the legacy /api alias for /auth/me', async () => {
    const res = await request(ctx.created.app).get('/api/auth/me').expect(200);
    expect(res.body.user).toBeNull();
  });
});
