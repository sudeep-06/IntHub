import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../src/infra/logger';
import { MemoryQueue, PgQueue } from '../src/infra/queue';
import { createStorage } from '../src/infra/storage';
import { createHandlers, processNext } from '../src/infra/worker';
import { ResumesRepository } from '../src/modules/resumes/repository';
import { ResumesService } from '../src/modules/resumes/service';
import { UsersRepository } from '../src/modules/users/repository';
import { NotificationsRepository } from '../src/modules/notifications/repository';
import { JobsService } from '../src/modules/jobs/service';
import { JobsRepository } from '../src/modules/jobs/repository';
import { CompaniesRepository } from '../src/modules/companies/repository';
import { CompaniesService } from '../src/modules/companies/service';
import { loadEnv } from '../src/config/env';
import { createTestContext, hasTestDb, type TestContext } from './helpers/harness';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const suite = hasTestDb ? describe : describe.skip;

suite('background worker foundation', () => {
  let ctx: TestContext;
  let queue: PgQueue;
  let resumes: ResumesService;
  let notifications: NotificationsRepository;
  let storage: ReturnType<typeof createStorage>;
  let userId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    queue = new PgQueue(ctx.created.db);
    const dir = await mkdtemp(join(tmpdir(), 'inthub-worker-test-'));
    storage = createStorage(dir);
    resumes = new ResumesService(
      new ResumesRepository(ctx.created.db),
      storage,
      queue,
      ctx.created.db,
      'test-secret-test-secret-test-secret-1234',
      async () => false,
    );
    notifications = new NotificationsRepository(ctx.created.db);
    const users = new UsersRepository(ctx.created.db);
    const user = await users.create({
      email: 'worker@example.com',
      name: 'Wanda Worker',
      passwordHash: 'x:y',
      role: 'candidate',
    });
    userId = user.id;
  });

  afterAll(async () => {
    await ctx.close();
  });

  function handlers() {
    const env = loadEnv({ databaseUrl: process.env.DATABASE_URL, jobCacheMs: 1 });
    const companies = new CompaniesService(new CompaniesRepository(ctx.created.db), ctx.created.db, ctx.created.email, env.appBaseUrl);
    return createHandlers(
      {
        jobs: new JobsService(env, new JobsRepository(ctx.created.db), companies, ctx.created.db, queue, ctx.created.email, new UsersRepository(ctx.created.db)),
        resumes,
        notifications,
        email: ctx.created.email,
      },
      createLogger('silent'),
    );
  }

  it('processes resume.process and marks the upload ready', async () => {
    const resume = await resumes.uploadFile(userId, {
      buffer: Buffer.from('%PDF-1.4 test'),
      originalname: 'cv.pdf',
      mimetype: 'application/pdf',
      size: 13,
    });
    expect(resume.processingStatus).toBe('pending');
    const didWork = await processNext(queue, handlers());
    expect(didWork).toBe(true);
    const after = await resumes.list(userId);
    expect(after[0]?.processingStatus).toBe('ready');
  });

  it('dedupes notifications by key across re-runs', async () => {
    const payload = {
      userId,
      type: 'application.notification',
      title: 'Hello',
      body: 'World',
      dedupeKey: 'worker-test:1',
    };
    await queue.enqueue('application.notification', payload, { idempotencyKey: 'notif-job-1' });
    await queue.enqueue('application.notification', payload, { idempotencyKey: 'notif-job-2' });
    expect(await processNext(queue, handlers())).toBe(true);
    expect(await processNext(queue, handlers())).toBe(true);
    const rows = await notifications.listForUser(userId);
    expect(rows).toHaveLength(1);
  });

  it('enqueue is idempotent by idempotency key', async () => {
    const a = await queue.enqueue('resume.process', { resumeId: 'x' }, { idempotencyKey: 'dup-key' });
    const b = await queue.enqueue('resume.process', { resumeId: 'x' }, { idempotencyKey: 'dup-key' });
    expect(a).toBe(b);
  });

  it('failing email provider retries then dead-letters the delivery (memory queue)', async () => {
    const { UnconfiguredEmailProvider } = await import('../src/infra/email');
    const { EmailService } = await import('../src/modules/notifications/email-service');
    const memory = new MemoryQueue();
    const failingEmail = new EmailService(ctx.created.db, memory, new UnconfiguredEmailProvider(), { appBaseUrl: 'http://127.0.0.1:5173', emailFrom: 'no-reply@inthub.app' });
    const delivery = await failingEmail.enqueue({
      to: 'a@example.com', template: 'password_reset', data: { resetUrl: 'http://x/reset' },
      idempotencyKey: 'worker-test-unconfigured-1',
    });
    const h = createHandlers({ jobs: {} as never, resumes: {} as never, notifications: {} as never, email: failingEmail });
    // attempts 1..3 (queue maxAttempts=3): pending -> pending -> failed(dead job); delivery dead.
    expect(await processNext(memory, h)).toBe(true);
    expect(await processNext(memory, h)).toBe(true);
    expect(await processNext(memory, h)).toBe(true);
    expect(memory.list()[0]?.status).toBe('failed');
    const { emailDeliveries } = await import('../src/infra/db/schema');
    const { eq } = await import('drizzle-orm');
    const [row] = await ctx.created.db.select().from(emailDeliveries).where(eq(emailDeliveries.id, delivery.id));
    expect(row?.status).toBe('dead');
  });
});
