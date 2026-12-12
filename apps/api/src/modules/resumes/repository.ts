import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { resumes, type ResumeRow } from '../../infra/db/schema';

export class ResumesRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<ResumeRow | undefined> {
    const [row] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.id, id), isNull(resumes.deletedAt)))
      .limit(1);
    return row;
  }

  async latestForOwner(ownerUserId: string): Promise<ResumeRow | undefined> {
    const [row] = await this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.ownerUserId, ownerUserId), isNull(resumes.deletedAt)))
      .orderBy(desc(resumes.updatedAt))
      .limit(1);
    return row;
  }

  async listForOwner(ownerUserId: string): Promise<ResumeRow[]> {
    return this.db
      .select()
      .from(resumes)
      .where(and(eq(resumes.ownerUserId, ownerUserId), isNull(resumes.deletedAt)))
      .orderBy(desc(resumes.updatedAt));
  }

  /** Legacy single-resume semantics: update the latest text resume or create one. */
  async upsertText(ownerUserId: string, input: { title: string; summary: string; bullets: string }): Promise<ResumeRow> {
    const latest = await this.latestForOwner(ownerUserId);
    if (latest && !latest.fileKey) {
      const [row] = await this.db
        .update(resumes)
        .set({ ...input, processingStatus: 'ready' })
        .where(eq(resumes.id, latest.id))
        .returning();
      if (row) return row;
    }
    const [row] = await this.db
      .insert(resumes)
      .values({ ownerUserId, ...input, processingStatus: 'ready' })
      .returning();
    if (!row) throw new Error('Resume insert failed.');
    return row;
  }

  async createFile(input: {
    ownerUserId: string;
    fileKey: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<ResumeRow> {
    const [row] = await this.db
      .insert(resumes)
      .values({ ...input, processingStatus: 'pending' })
      .returning();
    if (!row) throw new Error('Resume insert failed.');
    return row;
  }

  async setProcessingStatus(id: string, status: 'pending' | 'ready' | 'failed'): Promise<void> {
    await this.db.update(resumes).set({ processingStatus: status }).where(eq(resumes.id, id));
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(resumes).set({ deletedAt: new Date() }).where(eq(resumes.id, id));
  }
}
