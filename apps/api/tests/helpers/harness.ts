import request from 'supertest';
import { loadEnv } from '../../src/config/env';
import { createApp, type CreatedApp } from '../../src/app';
import { createDb, type DbHandle } from '../../src/infra/db/client';
import { createLogger } from '../../src/infra/logger';
import { runMigrations } from '../../src/infra/db/migrate';
import { MockEmailProvider } from '../../src/infra/email';

export const testDatabaseUrl = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
export const hasTestDb = Boolean(testDatabaseUrl);

const ALL_TABLES = [
  'email_deliveries',
  'auth_tokens',
  'audit_logs',
  'application_status_history',
  'company_invitations',
  'candidate_certifications',
  'candidate_experience',
  'candidate_education',
  'notifications',
  'applications',
  'saved_jobs',
  'candidate_skills',
  'company_members',
  'background_jobs',
  'ingestion_runs',
  'job_skills',
  'resumes',
  'jobs',
  'companies',
  'skills',
  'candidate_profiles',
  'recruiter_profiles',
  'user_settings',
  'sessions',
  'users',
];

export async function resetDb(handle: DbHandle): Promise<void> {
  await handle.pool.query(`TRUNCATE TABLE ${ALL_TABLES.join(', ')} RESTART IDENTITY CASCADE`);
}

export interface TestContext {
  created: CreatedApp;
  mockEmail: MockEmailProvider;
  handle: DbHandle;
  agent: ReturnType<typeof request.agent>;
  raw: typeof request;
  close: () => Promise<void>;
}

export async function createTestContext(
  opts: { authRateLimitMax?: number; enableDemo?: boolean; requireEmailVerification?: boolean; storage?: import("../../src/infra/storage").ObjectStorage; emailProvider?: import("../../src/infra/email").EmailProvider } = {},
): Promise<TestContext> {
  if (!testDatabaseUrl) throw new Error('DATABASE_URL / DATABASE_URL_TEST is not set.');
  const handle = createDb(testDatabaseUrl);
  await runMigrations(handle.pool);
  await resetDb(handle);
  const env = loadEnv({
    databaseUrl: testDatabaseUrl,
    nodeEnv: 'test',
    webOrigin: 'http://127.0.0.1:5173',
    authRateLimitMax: opts.authRateLimitMax ?? 10_000,
    apiRateLimitMax: 100_000,
    enableDemo: opts.enableDemo ?? true,
    demoPassword: 'demo-test-password-1234',
    adminEmails: ['admin@inthub.app'],
    emailProvider: 'mock',
    appBaseUrl: 'http://127.0.0.1:5173',
    requireEmailVerification: opts.requireEmailVerification ?? false,
  });
  const mockEmail = new MockEmailProvider();
  const created = createApp({ env, dbHandle: handle, log: createLogger('silent'), emailProvider: opts.emailProvider ?? mockEmail, storage: opts.storage });
  return {
    created,
    mockEmail,
    handle,
    agent: request.agent(created.app),
    raw: request,
    close: async () => {
      await handle.pool.end();
    },
  };
}

/** Drain queued background jobs using the real worker handlers (notifications etc.). */
export async function drainQueue(ctx: TestContext): Promise<number> {
  const { PgQueue } = await import('../../src/infra/queue');
  const { createHandlers, processNext } = await import('../../src/infra/worker');
  const { CompaniesRepository } = await import('../../src/modules/companies/repository');
  const { CompaniesService } = await import('../../src/modules/companies/service');
  const { JobsRepository } = await import('../../src/modules/jobs/repository');
  const { JobsService } = await import('../../src/modules/jobs/service');
  const { NotificationsRepository } = await import('../../src/modules/notifications/repository');
  const { ResumesRepository } = await import('../../src/modules/resumes/repository');
  const { ResumesService } = await import('../../src/modules/resumes/service');
  const { UsersRepository } = await import('../../src/modules/users/repository');
  const queue = new PgQueue(ctx.created.db);
  const companies = new CompaniesService(new CompaniesRepository(ctx.created.db), ctx.created.db, ctx.created.email, ctx.created.env.appBaseUrl);
  const handlers = createHandlers({
    jobs: new JobsService(ctx.created.env, new JobsRepository(ctx.created.db), companies, ctx.created.db, queue, ctx.created.email, new UsersRepository(ctx.created.db)),
    resumes: new ResumesService(
      new ResumesRepository(ctx.created.db),
      ctx.created.storage,
      queue,
      ctx.created.db,
      ctx.created.env.authSecret,
      async () => false,
    ),
    notifications: new NotificationsRepository(ctx.created.db),
    email: ctx.created.email,
  });
  let processed = 0;
  // Bound the loop; email.send jobs dead-letter after retries via PgQueue backoff (run_after future) so they won't spin here.
  for (let i = 0; i < 50; i += 1) {
    if (!(await processNext(queue, handlers))) break;
    processed += 1;
  }
  return processed;
}

export async function registerCandidate(
  ctx: TestContext,
  email: string,
  name = 'Test Candidate',
): Promise<{ id: string; cookie: string }> {
  const res = await ctx.agent
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'candidate-pass-123' })
    .expect(201);
  const cookie = (res.headers['set-cookie'] ?? [])[0] ?? '';
  return { id: (res.body.user as { id: string }).id, cookie };
}

export async function registerRecruiter(
  ctx: TestContext,
  email: string,
  name = 'Test Recruiter',
): Promise<{ agent: ReturnType<typeof request.agent>; id: string }> {
  const agent = request.agent(ctx.created.app);
  const res = await agent
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'recruiter-pass-123', role: 'recruiter' })
    .expect(201);
  return { agent, id: (res.body.user as { id: string }).id };
}
