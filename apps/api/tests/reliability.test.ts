import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { createApp } from '../src/app';
import { loadEnv } from '../src/config/env';
import { createDb } from '../src/infra/db/client';
import { createLogger } from '../src/infra/logger';
import { UnconfiguredEmailProvider } from '../src/infra/email';
import { backgroundJobs, emailDeliveries } from '../src/infra/db/schema';
import { createTestContext, drainQueue, hasTestDb, type TestContext } from './helpers/harness';
import type { ObjectStorage } from '../src/infra/storage';

const suite = hasTestDb ? describe : describe.skip;

class FailingStorage implements ObjectStorage {
  readonly kind = 'local' as const;
  async put(): Promise<{ key: string; size: number }> { throw new Error('storage unavailable'); }
  async get(): Promise<Buffer> { throw new Error('storage unavailable'); }
  async delete(): Promise<void> { /* noop */ }
  async head(): Promise<undefined> { return undefined; }
  async presignedGetUrl(): Promise<undefined> { return undefined; }
  async ping(): Promise<boolean> { return false; }
}

suite('migration failure rolls back atomically (P6.1)', () => {
  it('a broken migration rejects and leaves no partial schema or ledger row', async () => {
    const { mkdtemp, writeFile } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { runMigrations } = await import('../src/infra/db/migrate');
    const { Pool } = await import('pg');
    const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL required');
    const dir = await mkdtemp(join(tmpdir(), 'inthub-bad-migration-'));
    await writeFile(join(dir, '0001_bad.sql'), 'CREATE TABLE mig_probe_should_not_exist (id int);\nTHIS IS NOT SQL;\n');
    const pool = new Pool({ connectionString: url });
    // Isolate: run against a scratch schema database copy via a temp schema search_path is
    // complex; migrations ledger table is shared in test DB — use a dedicated probe table name check.
    try {
      await expect(runMigrations(pool, dir)).rejects.toThrow(/rolled back/);
      const probe = await pool.query("SELECT to_regclass('public.mig_probe_should_not_exist') AS t");
      expect(probe.rows[0].t).toBeNull();
      const ledger = await pool.query("SELECT count(*)::int AS n FROM schema_migrations WHERE name = '0001_bad.sql'");
      expect(ledger.rows[0].n).toBe(0);
    } finally {
      await pool.end();
    }
  });

  it('storage ping reports reachability honestly (local + fake S3)', async () => {
    const { LocalFsStorage, S3Storage } = await import('../src/infra/storage');
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'inthub-storage-ping-'));
    expect(await new LocalFsStorage(dir).ping()).toBe(true);

    const okS3 = new S3Storage({ send: async () => ({}) }, 'b');
    expect(await okS3.ping()).toBe(true);
    const downS3 = new S3Storage({ send: async () => { throw new Error('endpoint unreachable'); } }, 'b');
    expect(await downS3.ping()).toBe(false);
  });

  it('invalid email credentials never produce a sent delivery', async () => {
    const { ResendProvider } = await import('../src/infra/email');
    const { EmailService } = await import('../src/modules/notifications/email-service');
    const { MemoryQueue } = await import('../src/infra/queue');
    const { emailDeliveries: deliveriesTable } = await import('../src/infra/db/schema');
    const { eq: eqOp } = await import('drizzle-orm');
    const { createDb: makeDb } = await import('../src/infra/db/client');
    const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL required');
    const handle = makeDb(url);
    try {
      const provider = new ResendProvider('re_invalid_key', (async () =>
        ({ ok: false, status: 401, json: async () => ({}), text: async () => 'invalid api key' }) as Response) as never);
      const service = new EmailService(handle.db, new MemoryQueue(), provider, {
        appBaseUrl: 'http://127.0.0.1:5173',
        emailFrom: 'IntHub <no-reply@inthub.app>',
      });
      const delivery = await service.enqueue({
        to: 'badcreds@example.com',
        template: 'password_reset',
        data: { resetUrl: 'http://127.0.0.1/reset-password?token=x' },
        idempotencyKey: 'p61-invalid-creds-1',
      });
      await expect(service.deliver(delivery.id)).rejects.toThrow(/401/);
      const [row] = await handle.db
        .select()
        .from(deliveriesTable)
        .where(eqOp(deliveriesTable.id, delivery.id));
      expect(row?.status).toBe('failed');
      expect(row?.providerMessageId).toBe('');
      expect(row?.provider).toBe('resend');
    } finally {
      await handle.pool.end();
    }
  });
});

suite('reliability failure scenarios (P5)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('database unavailable: liveness 200, readiness 503 (no false success)', async () => {
    const handle = createDb('postgres://inthub:secret@127.0.0.1:1/nope');
    const env = loadEnv({ databaseUrl: 'postgres://inthub:secret@127.0.0.1:1/nope', nodeEnv: 'test' });
    const app = createApp({ env, dbHandle: handle, log: createLogger('silent') }).app;
    try {
      const live = await request(app).get('/api/v1/health').expect(200);
      expect(live.body.ok).toBe(true);
      const ready = await request(app).get('/api/v1/health/ready').expect(503);
      expect(ready.body).toMatchObject({ ok: false, db: 'down' });
    } finally {
      await handle.pool.end();
    }
  });

  it('duplicate email job execution does not re-send (idempotent delivery)', async () => {
    const agent = request.agent(ctx.created.app);
    await agent
      .post('/api/v1/auth/register')
      .send({ name: 'Dana Dedupe', email: 'dana@example.com', password: 'dana-pass-1234' })
      .expect(201);
    await drainQueue(ctx);
    const before = ctx.mockEmail.sent.filter((m) => m.to === 'dana@example.com').length;
    expect(before).toBe(1);

    // Re-deliver the same delivery directly: provider must not be called again.
    const [delivery] = await ctx.created.db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.toEmail, 'dana@example.com'));
    await ctx.created.email.deliver(delivery!.id);
    const after = ctx.mockEmail.sent.filter((m) => m.to === 'dana@example.com').length;
    expect(after).toBe(before);
  });
});

suite('storage unavailable: uploads fail honestly without partial state', () => {
  let failingCtx: TestContext;

  beforeAll(async () => {
    failingCtx = await createTestContext({ storage: new FailingStorage() });
  });

  afterAll(async () => {
    await failingCtx.close();
  });

  it('resume upload returns 500 envelope and persists no resume row', async () => {
    const agent = request.agent(failingCtx.created.app);
    await agent
      .post('/api/v1/auth/register')
      .send({ name: 'Eve Upload', email: 'eve@example.com', password: 'eve-pass-12345' })
      .expect(201);
    const res = await agent
      .post('/api/v1/resumes/file')
      .attach('file', Buffer.from('%PDF-1.4 x'), { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    const list = await agent.get('/api/v1/resumes').expect(200);
    expect(list.body.resumes).toHaveLength(0);
  });
});

suite('email provider unavailable: deliveries dead-letter, never fake-sent', () => {
  let failingCtx: TestContext;

  beforeAll(async () => {
    failingCtx = await createTestContext({ emailProvider: new UnconfiguredEmailProvider() });
  });

  afterAll(async () => {
    await failingCtx.close();
  });

  it('registration queues verification; delivery retries then dead-letters', async () => {
    const agent = request.agent(failingCtx.created.app);
    await agent
      .post('/api/v1/auth/register')
      .send({ name: 'Frank Mail', email: 'frank@example.com', password: 'frank-pass-123' })
      .expect(201);

    const loadDelivery = async () => {
      const [row] = await failingCtx.created.db
        .select()
        .from(emailDeliveries)
        .where(eq(emailDeliveries.toEmail, 'frank@example.com'));
      return row;
    };

    await drainQueue(failingCtx);
    let delivery = await loadDelivery();
    expect(delivery?.status).toBe('failed');
    expect(delivery?.providerMessageId).toBe('');

    // Backdate the retry so the queue can attempt again; repeat to exhaustion.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await failingCtx.created.db
        .update(backgroundJobs)
        .set({ runAfter: new Date(Date.now() - 1000) })
        .where(eq(backgroundJobs.type, 'email.send'));
      await drainQueue(failingCtx);
      delivery = await loadDelivery();
      if (delivery?.status === 'dead') break;
    }
    expect(delivery?.status).toBe('dead');
    expect(delivery?.provider).toBe('unconfigured');
  });
});
