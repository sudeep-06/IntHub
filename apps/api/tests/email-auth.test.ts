import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ResendProvider } from '../src/infra/email';
import { createTestContext, drainQueue, hasTestDb, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

function extractToken(html: string): string {
  const match = html.match(/token=([a-f0-9]{64})/);
  if (!match) throw new Error(`No token found in email html: ${html.slice(0, 200)}`);
  return match[1]!;
}

suite('email verification & password reset (mock provider)', () => {
  let ctx: TestContext;
  let agent: Agent;

  beforeAll(async () => {
    ctx = await createTestContext();
    agent = request.agent(ctx.created.app);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('registration queues a verification email and the token verifies the account', async () => {
    const res = await agent
      .post('/api/v1/auth/register')
      .send({ name: 'Vera Verify', email: 'vera@example.com', password: 'vera-pass-12345' })
      .expect(201);
    expect(res.body.user.emailVerified).toBe(false);

    await drainQueue(ctx);
    const verification = ctx.mockEmail.sent.find((m) => m.to === 'vera@example.com' && m.subject.includes('Verify'));
    expect(verification).toBeTruthy();

    const token = extractToken(verification!.html);
    await agent.post('/api/v1/auth/verify-email').send({ token }).expect(200);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.user.emailVerified).toBe(true);

    // Single-use: replaying the token fails.
    await agent.post('/api/v1/auth/verify-email').send({ token }).expect(400);
  });

  it('resend issues a fresh token and invalidates the previous one', async () => {
    const second = request.agent(ctx.created.app);
    await second
      .post('/api/v1/auth/register')
      .send({ name: 'Rex Resend', email: 'rex@example.com', password: 'rex-pass-12345' })
      .expect(201);
    await drainQueue(ctx);
    const firstMail = ctx.mockEmail.sent.filter((m) => m.to === 'rex@example.com').at(-1)!;
    const firstToken = extractToken(firstMail.html);

    await second.post('/api/v1/auth/resend-verification').send({}).expect(200);
    await drainQueue(ctx);
    const secondMail = ctx.mockEmail.sent.filter((m) => m.to === 'rex@example.com').at(-1)!;
    const secondToken = extractToken(secondMail.html);
    expect(secondToken).not.toBe(firstToken);

    await second.post('/api/v1/auth/verify-email').send({ token: firstToken }).expect(400);
    await second.post('/api/v1/auth/verify-email').send({ token: secondToken }).expect(200);
  });

  it('forgot-password is generic for unknown emails and resets + revokes sessions for known ones', async () => {
    const unknown = await request(ctx.created.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ghost@nowhere.example' })
      .expect(200);
    expect(unknown.body.ok).toBe(true);
    await drainQueue(ctx);
    expect(ctx.mockEmail.sent.some((m) => m.to === 'ghost@nowhere.example')).toBe(false);

    const sessionAgent = request.agent(ctx.created.app);
    await sessionAgent
      .post('/api/v1/auth/login')
      .send({ email: 'vera@example.com', password: 'vera-pass-12345' })
      .expect(200);

    await request(ctx.created.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'vera@example.com' })
      .expect(200);
    await drainQueue(ctx);
    const mail = ctx.mockEmail.sent.filter((m) => m.to === 'vera@example.com' && m.subject.includes('Reset')).at(-1)!;
    const token = extractToken(mail.html);

    await request(ctx.created.app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'vera-new-pass-67890' })
      .expect(200);

    // Reset revokes all existing sessions.
    const meAfter = await sessionAgent.get('/api/v1/auth/me').expect(200);
    expect(meAfter.body.user).toBeNull();
    // Old password rejected, new password works.
    await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'vera@example.com', password: 'vera-pass-12345' })
      .expect(401);
    await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'vera@example.com', password: 'vera-new-pass-67890' })
      .expect(200);
    // Token is single-use.
    await request(ctx.created.app)
      .post('/api/v1/auth/reset-password')
      .send({ token, newPassword: 'vera-third-pass-111' })
      .expect(400);
  });
});

suite('Resend provider (mocked fetch — live delivery UNVERIFIED)', () => {
  it('sends with bearer auth + idempotency header and returns the provider id', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const provider = new ResendProvider('re_test_key', async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ id: 'email_123' }), text: async () => '{}' } as Response;
    });
    const result = await provider.send({
      to: 'a@example.com', from: 'IntHub <no-reply@inthub.app>', subject: 'Hi', html: '<p>x</p>', text: 'x',
      idempotencyKey: 'key-1',
    });
    expect(result.providerMessageId).toBe('email_123');
    expect(calls[0]?.url).toBe('https://api.resend.com/emails');
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer re_test_key');
    expect(headers['idempotency-key']).toBe('key-1');
  });

  it('throws on non-2xx provider responses (never fakes delivery)', async () => {
    const provider = new ResendProvider('re_test_key', async () =>
      ({ ok: false, status: 422, json: async () => ({}), text: async () => 'validation failed' }) as Response);
    await expect(
      provider.send({ to: 'a@example.com', from: 'f@x', subject: 's', html: 'h', text: 't', idempotencyKey: 'k' }),
    ).rejects.toThrow(/422/);
  });

  it('surfaces provider timeouts as errors (never a fake success)', async () => {
    const provider = new ResendProvider('re_test_key', (async () => {
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    }) as never);
    await expect(
      provider.send({ to: 'a@example.com', from: 'f@x', subject: 's', html: 'h', text: 't', idempotencyKey: 'k' }),
    ).rejects.toThrow(/timed out/);
  });

  it('throws when the provider response has no message id', async () => {
    const provider = new ResendProvider('re_test_key', async () =>
      ({ ok: true, status: 200, json: async () => ({}), text: async () => '{}' }) as Response);
    await expect(
      provider.send({ to: 'a@example.com', from: 'f@x', subject: 's', html: 'h', text: 't', idempotencyKey: 'k' }),
    ).rejects.toThrow(/missing message id/);
  });
});

// Live Resend test — only runs when real credentials are present in the
// environment. Skipped (clearly labeled UNVERIFIED) otherwise.
const liveSuite = process.env.RESEND_API_KEY && process.env.RESEND_TEST_TO ? describe : describe.skip;
liveSuite('LIVE Resend delivery (requires RESEND_API_KEY + RESEND_TEST_TO)', () => {
  it('delivers a real message and returns a provider id', async () => {
    const provider = new ResendProvider(process.env.RESEND_API_KEY!);
    const result = await provider.send({
      to: process.env.RESEND_TEST_TO!,
      from: process.env.EMAIL_FROM ?? 'IntHub <no-reply@inthub.app>',
      subject: 'IntHub P4 integration probe',
      html: '<p>probe</p>',
      text: 'probe',
      idempotencyKey: `p4-probe-${Date.now()}`,
    });
    expect(result.providerMessageId).toBeTruthy();
  });
});
