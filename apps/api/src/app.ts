import express, { Router, type Express } from 'express';
import { loadEnv, type Env } from './config/env';
import { createDb, type Db, type DbHandle } from './infra/db/client';
import { createLogger, type Logger } from './infra/logger';
import { PgQueue, type JobQueue } from './infra/queue';
import { createStorageFromEnv, type ObjectStorage } from './infra/storage';
import { createEmailProvider, type EmailProvider } from './infra/email';
import { MetricsRegistry, poolStats } from './infra/metrics';
import { metricsMiddleware } from './middleware/metrics';
import { EmailService } from './modules/notifications/email-service';
import { attachUser } from './middleware/auth';
import { apiRateLimiter } from './middleware/rateLimit';
import { requestContext } from './middleware/requestContext';
import { corsMiddleware, originGuard, securityHeaders } from './middleware/security';
import { errorHandler, notFoundHandler } from './shared/errors';
import { SessionsRepository } from './modules/auth/repository';
import { AuthService } from './modules/auth/service';
import { authRoutes } from './modules/auth/routes';
import { UsersRepository } from './modules/users/repository';
import { UsersService } from './modules/users/service';
import { userRoutes } from './modules/users/routes';
import { SkillsRepository } from './modules/skills/repository';
import { skillRoutes } from './modules/skills/routes';
import { CompaniesRepository } from './modules/companies/repository';
import { CompaniesService } from './modules/companies/service';
import { companyRoutes } from './modules/companies/routes';
import { JobsRepository } from './modules/jobs/repository';
import { JobsService } from './modules/jobs/service';
import { jobRoutes } from './modules/jobs/routes';
import { searchRoutes } from './modules/searches/routes';
import { ApplicationsRepository } from './modules/applications/repository';
import { ApplicationsService } from './modules/applications/service';
import { applicationRoutes } from './modules/applications/routes';
import { ResumesRepository } from './modules/resumes/repository';
import { ResumesService } from './modules/resumes/service';
import { resumeRoutes } from './modules/resumes/routes';
import { NotificationsRepository } from './modules/notifications/repository';
import { notificationRoutes } from './modules/notifications/routes';
import { CandidatesService } from './modules/candidates/service';
import { CandidateRecordsRepository } from './modules/candidates/repository';
import { candidateRoutes } from './modules/candidates/routes';
import { RecruitersService } from './modules/recruiters/service';
import { recruiterRoutes } from './modules/recruiters/routes';
import { AdminService } from './modules/admin/service';
import { adminRoutes } from './modules/admin/routes';
import { healthRoutes } from './modules/health/routes';

export interface CreatedApp {
  app: Express;
  env: Env;
  db: Db;
  queue: JobQueue;
  storage: ObjectStorage;
  email: EmailService;
  emailProvider: EmailProvider;
  metrics: MetricsRegistry;
  log: Logger;
  close: () => Promise<void>;
}

export interface CreateAppOptions {
  env?: Env;
  dbHandle?: DbHandle;
  queue?: JobQueue;
  storage?: ObjectStorage;
  log?: Logger;
  emailProvider?: EmailProvider;
}

export function createApp(options: CreateAppOptions = {}): CreatedApp {
  const env = options.env ?? loadEnv();
  const log = options.log ?? createLogger(env.logLevel);
  const ownsHandle = !options.dbHandle;
  const handle =
    options.dbHandle ??
    createDb(env.databaseUrl ?? 'postgres://invalid:invalid@127.0.0.1:1/invalid', 10, { logger: log });
  const { db, pool } = handle;
  const queue = options.queue ?? new PgQueue(db);
  const metrics = new MetricsRegistry();
  const storage = options.storage ?? createStorageFromEnv(env, log);
  const emailProvider = options.emailProvider ?? createEmailProvider(env, log);
  const emailService = new EmailService(db, queue, emailProvider, { appBaseUrl: env.appBaseUrl, emailFrom: env.emailFrom }, log);

  // Repositories (data access) -------------------------------------------------
  const usersRepo = new UsersRepository(db);
  const sessionsRepo = new SessionsRepository(db);
  const skillsRepo = new SkillsRepository(db);
  const companiesRepo = new CompaniesRepository(db);
  const jobsRepo = new JobsRepository(db);
  const applicationsRepo = new ApplicationsRepository(db);
  const resumesRepo = new ResumesRepository(db);
  const notificationsRepo = new NotificationsRepository(db);

  // Services (business logic) ---------------------------------------------------
  const usersService = new UsersService(db, usersRepo, sessionsRepo);
  const authService = new AuthService(env, usersRepo, usersService, sessionsRepo, db, emailService);
  const companiesService = new CompaniesService(companiesRepo, db, emailService, env.appBaseUrl);
  const jobsService = new JobsService(env, jobsRepo, companiesService, db, queue, emailService, usersRepo);
  const applicationsService = new ApplicationsService(applicationsRepo, jobsService, companiesService, queue, emailService, usersRepo);
  const candidateRecordsRepo = new CandidateRecordsRepository(db);
  const candidatesService = new CandidatesService(
    db,
    usersService,
    skillsRepo,
    jobsService,
    applicationsService,
    candidateRecordsRepo,
    async (userId) => Boolean(await resumesRepo.latestForOwner(userId)),
  );
  const recruitersService = new RecruitersService(db, usersService, applicationsService, candidatesService);
  const resumesService = new ResumesService(
    resumesRepo,
    storage,
    queue,
    db,
    env.authSecret,
    (candidateUserId, recruiterUserId) =>
      applicationsService.candidateAppliedToUserCompanies(candidateUserId, recruiterUserId),
  );
  const adminService = new AdminService(db, usersRepo, companiesRepo, jobsRepo, {
    emailProviderName: emailProvider.name,
    emailConfigured: emailProvider.name !== 'unconfigured',
    storageKind: storage.kind,
    storagePing: () => storage.ping(),
    metricsSnapshot: () => metrics.snapshot(poolStats(pool)),
  });

  const exportPort = {
    async buildExport(userId: string) {
      const view = await usersService.getView(userId);
      const skills = await skillsRepo.listForUser(userId);
      const applications = await applicationsRepo.listForCandidate(userId);
      const resume = await resumesRepo.latestForOwner(userId);
      return {
        exportedAt: new Date().toISOString(),
        profile: (await import('./modules/users/service')).toPublicUser(view),
        skills: skills.map((s) => ({ name: s.name, verified: s.verified })),
        saved: (await jobsRepo.savedJobIdsForUser(userId)).map((jobId) => ({ jobId })),
        applications,
        resume: resume ? { title: resume.title, summary: resume.summary, bullets: resume.bullets } : null,
      };
    },
  };

  const onRefreshRequested = async () => {
    const bucket = new Date().toISOString().slice(0, 13); // hourly dedupe bucket
    await queue.enqueue('jobs.ingest', {}, { idempotencyKey: `jobs-ingest:${bucket}` });
  };

  // HTTP layer ------------------------------------------------------------------
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestContext(log));
  app.use(metricsMiddleware(metrics));
  app.use(securityHeaders());
  app.use(corsMiddleware(env.webOrigin));
  app.use(originGuard(env.webOrigin));
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', apiRateLimiter(env.apiRateLimitMax));
  app.use(attachUser(sessionsRepo, usersRepo));

  const health = healthRoutes(pool, () => jobsRepo.countAll());
  app.use('/api/v1', health);
  app.use('/api', health);

  const v1 = Router();
  v1.use(authRoutes(authService, env, usersService));
  v1.use(userRoutes(usersService, exportPort, env.sessionCookieSameSite));
  v1.use(candidateRoutes(candidatesService, usersService, candidateRecordsRepo, storage));
  v1.use(skillRoutes(skillsRepo));
  v1.use(companyRoutes(companiesService, companiesRepo, storage));
  v1.use(recruiterRoutes(recruitersService));
  v1.use(jobRoutes(jobsService, skillsRepo, usersService, onRefreshRequested));
  v1.use(searchRoutes(db));
  v1.use(applicationRoutes(applicationsService));
  v1.use(resumeRoutes(resumesService));
  v1.use(notificationRoutes(notificationsRepo));
  v1.use(adminRoutes(adminService));

  app.use('/api/v1', v1);
  // Legacy alias: pre-P1 frontend called /api/... — kept for one release (ADR-002).
  app.use('/api', v1);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return {
    app,
    env,
    db,
    queue,
    storage,
    email: emailService,
    emailProvider,
    metrics,
    log,
    close: async () => {
      if (ownsHandle) await pool.end();
    },
  };
}
