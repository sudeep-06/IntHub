import type { Logger } from './logger';
import type { JobQueue, QueuedJob } from './queue';
import type { NotificationsRepository } from '../modules/notifications/repository';
import type { EmailService } from '../modules/notifications/email-service';
import type { JobsService } from '../modules/jobs/service';
import type { ResumesService } from '../modules/resumes/service';

export type JobHandler = (job: QueuedJob) => Promise<void>;

export interface WorkerDeps {
  jobs: JobsService;
  resumes: ResumesService;
  notifications: NotificationsRepository;
  email: EmailService;
}

/**
 * Background handlers. Each is idempotent: re-running a job has the same
 * effect as running it once (ingestion upserts by id, resume processing
 * only flips a status flag, notifications dedupe by key).
 * Email is deliberately not faked: until a provider is configured the
 * handler fails loudly and the job dead-letters after retries.
 */
export function createHandlers(deps: WorkerDeps, log?: Logger): Record<string, JobHandler> {
  return {
    'jobs.ingest': async () => {
      const result = await deps.jobs.refresh();
      log?.info({ inserted: result.inserted, sources: result.sources }, 'job ingestion complete');
    },
    'jobs.expire': async () => {
      const result = await deps.jobs.expireDueJobs();
      log?.info(result, 'job expiry sweep complete');
    },
    'resume.process': async (job) => {
      const resumeId = String(job.payload.resumeId ?? '');
      if (!resumeId) throw new Error('resume.process requires payload.resumeId.');
      await deps.resumes.markProcessed(resumeId);
    },
    'application.notification': async (job) => {
      const p = job.payload;
      await deps.notifications.create({
        userId: String(p.userId ?? ''),
        type: String(p.type ?? 'application.notification'),
        title: String(p.title ?? 'Notification'),
        body: String(p.body ?? ''),
        relatedJobId: typeof p.relatedJobId === 'string' ? p.relatedJobId : null,
        relatedApplicationId: typeof p.relatedApplicationId === 'string' ? p.relatedApplicationId : null,
        dedupeKey: typeof p.dedupeKey === 'string' ? p.dedupeKey : null,
      });
    },
    'email.send': async (job) => {
      const deliveryId = String(job.payload.deliveryId ?? '');
      if (!deliveryId) throw new Error('email.send requires payload.deliveryId (legacy raw jobs are not sent).');
      const templateData = (job.payload.templateData ?? {}) as Record<string, unknown>;
      await deps.email.deliver(deliveryId, templateData);
      void log;
    },
  };
}

export async function processNext(queue: JobQueue, handlers: Record<string, JobHandler>, log?: Logger): Promise<boolean> {
  const reclaimed = await queue.reclaimStale().catch(() => 0);
  if (reclaimed > 0) {
    log?.warn({ reclaimed }, 'reclaimed stale processing jobs');
  }
  const job = await queue.claimNext();
  if (!job) return false;
  const startedAt = Date.now();
  const handler = handlers[job.type];
  if (!handler) {
    await queue.complete(job.id).catch(() => undefined);
    log?.warn({ jobId: job.id, type: job.type, requestId: job.requestId }, 'unknown background job type; discarded');
    return true;
  }
  const jobLog = log?.child({ jobId: job.id, type: job.type, requestId: job.requestId, attempt: job.attempts });
  try {
    await handler(job);
    await queue.complete(job.id);
    jobLog?.info({ durationMs: Date.now() - startedAt }, 'background job done');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const result = await queue.fail(job.id, message);
    jobLog?.warn({ durationMs: Date.now() - startedAt, dead: result.dead, error: message }, 'background job failed');
  }
  return true;
}
