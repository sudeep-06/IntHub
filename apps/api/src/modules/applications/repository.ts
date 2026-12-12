import { and, asc, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import {
  applications,
  applicationStatusHistory,
  jobs,
  users,
  type ApplicationHistoryRow,
  type ApplicationRow,
} from '../../infra/db/schema';
import { conflict } from '../../shared/errors';

export class ApplicationsRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<ApplicationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(applications)
      .where(and(eq(applications.id, id), isNull(applications.deletedAt)))
      .limit(1);
    return row;
  }

  async findByCandidateAndJob(candidateUserId: string, jobId: string): Promise<ApplicationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(applications)
      .where(
        and(
          eq(applications.candidateUserId, candidateUserId),
          eq(applications.jobId, jobId),
          isNull(applications.deletedAt),
        ),
      )
      .limit(1);
    return row;
  }

  async findByIdempotencyKey(candidateUserId: string, key: string): Promise<ApplicationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(applications)
      .where(and(eq(applications.candidateUserId, candidateUserId), eq(applications.idempotencyKey, key)))
      .limit(1);
    return row;
  }

  async createWithHistory(input: {
    candidateUserId: string;
    jobId: string;
    resumeId?: string | null;
    title: string;
    company: string;
    url: string;
    location: string;
    stage: string;
    coverNote?: string;
    idempotencyKey?: string | null;
  }): Promise<ApplicationRow> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(applications).values(input).returning();
      if (!row) throw new Error('Application insert failed.');
      await tx.insert(applicationStatusHistory).values({
        applicationId: row.id,
        fromStage: null,
        toStage: row.stage,
        actorUserId: row.candidateUserId,
        note: 'Application submitted',
      });
      return row;
    });
  }

  async listForCandidate(candidateUserId: string): Promise<ApplicationRow[]> {
    return this.db
      .select()
      .from(applications)
      .where(and(eq(applications.candidateUserId, candidateUserId), isNull(applications.deletedAt)))
      .orderBy(desc(applications.updatedAt));
  }

  async listForCompanyIds(
    companyIds: string[],
    filters: { stage?: string; q?: string; sort?: 'newest' | 'oldest' } = {},
  ): Promise<Array<ApplicationRow & { candidateName: string; candidateEmail: string }>> {
    if (companyIds.length === 0) return [];
    const conditions = [inArray(jobs.companyId, companyIds), isNull(applications.deletedAt)];
    if (filters.stage) conditions.push(eq(applications.stage, filters.stage));
    if (filters.q) {
      const pattern = `%${filters.q}%`;
      conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
    }
    const rows = await this.db
      .select({ application: applications, candidateName: users.name, candidateEmail: users.email })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .innerJoin(users, eq(applications.candidateUserId, users.id))
      .where(and(...conditions))
      .orderBy(filters.sort === 'oldest' ? asc(applications.createdAt) : desc(applications.createdAt))
      .limit(200);
    return rows.map((r) => ({ ...r.application, candidateName: r.candidateName, candidateEmail: r.candidateEmail }));
  }

  async hasApplicationToCompany(candidateUserId: string, companyIds: string[]): Promise<boolean> {
    if (companyIds.length === 0) return false;
    const rows = await this.listForCompanyIds(companyIds);
    return rows.some((r) => r.candidateUserId === candidateUserId);
  }

  async updateWithHistory(
    id: string,
    patch: { stage?: string; notes?: string; internalNotes?: string; resumeId?: string | null; coverNote?: string; withdrawnAt?: Date | null },
    actorUserId: string,
    note = '',
    expectedStage?: string,
  ): Promise<ApplicationRow | undefined> {
    return this.db.transaction(async (tx) => {
      // FOR UPDATE serializes concurrent transitions on this row: a racing
      // writer blocks here, then re-reads the winner's stage and the
      // optimistic-concurrency check below rejects it with 409.
      const [current] = await tx
        .select()
        .from(applications)
        .where(eq(applications.id, id))
        .limit(1)
        .for('update');
      if (!current) return undefined;
      // Optimistic concurrency: the caller validated against the stage it
      // observed; if a concurrent writer already moved it, fail with 409
      // instead of silently overwriting (P8 race fix).
      if (expectedStage !== undefined && patch.stage && patch.stage !== current.stage && current.stage !== expectedStage) {
        throw conflict('This application was updated concurrently. Refresh and retry.');
      }
      const [row] = await tx
        .update(applications)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(applications.id, id))
        .returning();
      if (!row) return undefined;
      if (patch.stage && patch.stage !== current.stage) {
        await tx.insert(applicationStatusHistory).values({
          applicationId: row.id,
          fromStage: current.stage,
          toStage: patch.stage,
          actorUserId,
          note,
        });
      }
      return row;
    });
  }

  async historyFor(applicationId: string): Promise<ApplicationHistoryRow[]> {
    return this.db
      .select()
      .from(applicationStatusHistory)
      .where(eq(applicationStatusHistory.applicationId, applicationId))
      .orderBy(asc(applicationStatusHistory.seq));
  }

  async softDelete(id: string): Promise<void> {
    await this.db
      .update(applications)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(applications.id, id));
  }
}

export { jobs as _jobsTable };
