import { loadEnv, requireDatabaseUrl } from './config/env';
import { createDb } from './infra/db/client';
import { createEmailProvider } from './infra/email';
import { createLogger } from './infra/logger';
import { PgQueue } from './infra/queue';
import { createStorageFromEnv } from './infra/storage';
import { createHandlers, processNext } from './infra/worker';
import { JobsRepository } from './modules/jobs/repository';
import { JobsService } from './modules/jobs/service';
import { CompaniesRepository } from './modules/companies/repository';
import { CompaniesService } from './modules/companies/service';
import { NotificationsRepository } from './modules/notifications/repository';
import { EmailService } from './modules/notifications/email-service';
import { ResumesRepository } from './modules/resumes/repository';
import { ResumesService } from './modules/resumes/service';
import { UsersRepository } from './modules/users/repository';

/**
 * Background worker entry point (`pnpm --filter @inthub/api worker`).
 * Polls the PostgreSQL queue; safe to run multiple replicas because
 * claiming uses FOR UPDATE SKIP LOCKED.
 */
export async function startWorker(pollMs = 2000): Promise<() => void> {
  const env = loadEnv();
  const log = createLogger(env.logLevel);
  const { pool, db } = createDb(requireDatabaseUrl(env), 10, { logger: log });
  const queue = new PgQueue(db);
  const emailProvider = createEmailProvider(env, log);
  const email = new EmailService(db, queue, emailProvider, {
    appBaseUrl: env.appBaseUrl,
    emailFrom: env.emailFrom,
  }, log);
  const usersRepo = new UsersRepository(db);
  const companies = new CompaniesService(new CompaniesRepository(db), db, email, env.appBaseUrl);
  const jobs = new JobsService(env, new JobsRepository(db), companies, db, queue, email, usersRepo);
  const resumes = new ResumesService(
    new ResumesRepository(db),
    createStorageFromEnv(env, log),
    queue,
    db,
    env.authSecret,
    async () => false,
  );
  const handlers = createHandlers(
    {
      jobs,
      resumes,
      notifications: new NotificationsRepository(db),
      email,
    },
    log,
  );
  let stopped = false;
  const loop = async () => {
    while (!stopped) {
      try {
        const didWork = await processNext(queue, handlers, log);
        if (!didWork) await new Promise((r) => setTimeout(r, pollMs));
      } catch (err) {
        log.error({ err }, 'worker loop error');
        await new Promise((r) => setTimeout(r, pollMs));
      }
    }
    await pool.end();
  };
  void loop();
  return () => {
    stopped = true;
  };
}

const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const stop = await startWorker();
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, () => {
      stop();
      process.exit(0);
    });
  }
}
