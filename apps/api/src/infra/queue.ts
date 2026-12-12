import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { backgroundJobs, type BackgroundJobRow } from './db/schema';
import type { Db } from './db/client';

/**
 * Background-job queue abstraction. P1 ships a PostgreSQL-backed queue
 * (`background_jobs` table, `FOR UPDATE SKIP LOCKED` claiming) so the
 * worker foundation works with zero extra infrastructure. A Redis/BullMQ
 * implementation can replace it behind this interface later (ADR-002).
 */
export interface QueuedJob {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  requestId: string;
}

export interface EnqueueOptions {
  idempotencyKey?: string;
  maxAttempts?: number;
  runAfter?: Date;
  /** Correlation ID propagated from the originating HTTP request. */
  requestId?: string;
}

export interface JobQueue {
  enqueue(type: string, payload: Record<string, unknown>, opts?: EnqueueOptions): Promise<string>;
  claimNext(): Promise<QueuedJob | undefined>;
  complete(id: string): Promise<void>;
  fail(id: string, error: string): Promise<{ dead: boolean; attempts: number }>;
  /** Return jobs stranded in `processing` (worker crashed mid-handler) to pending. */
  reclaimStale(staleMs?: number): Promise<number>;
}

export type { BackgroundJobRow };

export class PgQueue implements JobQueue {
  constructor(private readonly db: Db) {}

  async enqueue(
    type: string,
    payload: Record<string, unknown>,
    opts: EnqueueOptions = {},
  ): Promise<string> {
    const [row] = await this.db
      .insert(backgroundJobs)
      .values({
        type,
        payload,
        idempotencyKey: opts.idempotencyKey ?? null,
        requestId: opts.requestId ?? '',
        maxAttempts: opts.maxAttempts ?? 3,
        runAfter: opts.runAfter ?? new Date(),
      })
      .onConflictDoNothing({ target: backgroundJobs.idempotencyKey })
      .returning({ id: backgroundJobs.id });
    if (row) return row.id;
    // Idempotent re-enqueue: return the existing job id.
    if (opts.idempotencyKey) {
      const [existing] = await this.db
        .select({ id: backgroundJobs.id })
        .from(backgroundJobs)
        .where(eq(backgroundJobs.idempotencyKey, opts.idempotencyKey))
        .limit(1);
      if (existing) return existing.id;
    }
    throw new Error('Failed to enqueue background job.');
  }

  /** Jobs stranded in `processing` by a crashed worker return to pending. */
  async reclaimStale(staleMs = 5 * 60_000): Promise<number> {
    const cutoff = new Date(Date.now() - staleMs);
    const rows = await this.db
      .update(backgroundJobs)
      .set({ status: 'pending', runAfter: new Date(), updatedAt: new Date() })
      .where(and(eq(backgroundJobs.status, 'processing'), lte(backgroundJobs.updatedAt, cutoff)))
      .returning({ id: backgroundJobs.id });
    return rows.length;
  }

  async claimNext(): Promise<QueuedJob | undefined> {
    await this.reclaimStale().catch(() => 0);
    const [row] = await this.db
      .select()
      .from(backgroundJobs)
      .where(and(eq(backgroundJobs.status, 'pending'), lte(backgroundJobs.runAfter, new Date())))
      .orderBy(asc(backgroundJobs.runAfter), asc(backgroundJobs.createdAt))
      .limit(1)
      .for('update', { skipLocked: true });
    if (!row) return undefined;
    await this.db
      .update(backgroundJobs)
      .set({ status: 'processing', attempts: row.attempts + 1, updatedAt: new Date() })
      .where(eq(backgroundJobs.id, row.id));
    return {
      id: row.id,
      type: row.type,
      payload: (row.payload ?? {}) as Record<string, unknown>,
      attempts: row.attempts + 1,
      maxAttempts: row.maxAttempts,
      requestId: row.requestId ?? '',
    };
  }

  async complete(id: string): Promise<void> {
    await this.db
      .update(backgroundJobs)
      .set({ status: 'done', completedAt: new Date(), updatedAt: new Date() })
      .where(eq(backgroundJobs.id, id));
  }

  async fail(id: string, error: string): Promise<{ dead: boolean; attempts: number }> {
    const [row] = await this.db.select().from(backgroundJobs).where(eq(backgroundJobs.id, id)).limit(1);
    if (!row) return { dead: true, attempts: 0 };
    const dead = row.attempts >= row.maxAttempts;
    const backoffMs = Math.min(60_000, 1000 * 2 ** row.attempts);
    await this.db
      .update(backgroundJobs)
      .set({
        status: dead ? 'failed' : 'pending',
        lastError: error.slice(0, 2000),
        runAfter: new Date(Date.now() + backoffMs),
        updatedAt: new Date(),
      })
      .where(eq(backgroundJobs.id, id));
    return { dead, attempts: row.attempts };
  }
}

/** In-memory queue for unit tests of worker retry logic. */
export class MemoryQueue implements JobQueue {
  private jobs: Array<QueuedJob & { status: string; runAfter: number }> = [];
  private seq = 0;

  async enqueue(type: string, payload: Record<string, unknown>, opts: EnqueueOptions = {}): Promise<string> {
    if (opts.idempotencyKey) {
      const existing = this.jobs.find((j) => j.id === opts.idempotencyKey);
      if (existing) return existing.id;
    }
    const id = opts.idempotencyKey ?? `job-${++this.seq}`;
    this.jobs.push({
      id, type, payload, attempts: 0, maxAttempts: opts.maxAttempts ?? 3,
      status: 'pending', runAfter: opts.runAfter?.getTime() ?? Date.now(),
      requestId: opts.requestId ?? '',
    });
    return id;
  }

  async reclaimStale(): Promise<number> {
    let count = 0;
    for (const job of this.jobs) {
      if (job.status === 'processing') { job.status = 'pending'; count += 1; }
    }
    return count;
  }

  async claimNext(): Promise<QueuedJob | undefined> {
    const job = this.jobs.find((j) => j.status === 'pending' && j.runAfter <= Date.now());
    if (!job) return undefined;
    job.status = 'processing';
    job.attempts += 1;
    return {
      id: job.id, type: job.type, payload: job.payload,
      attempts: job.attempts, maxAttempts: job.maxAttempts, requestId: job.requestId,
    };
  }

  async complete(id: string): Promise<void> {
    const job = this.jobs.find((j) => j.id === id);
    if (job) job.status = 'done';
  }

  async fail(id: string, _error: string): Promise<{ dead: boolean; attempts: number }> {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return { dead: true, attempts: 0 };
    const dead = job.attempts >= job.maxAttempts;
    job.status = dead ? 'failed' : 'pending';
    job.runAfter = Date.now();
    return { dead, attempts: job.attempts };
  }

  list(): Array<{ id: string; type: string; status: string; attempts: number }> {
    return this.jobs.map((j) => ({ id: j.id, type: j.type, status: j.status, attempts: j.attempts }));
  }
}

export { sql };
