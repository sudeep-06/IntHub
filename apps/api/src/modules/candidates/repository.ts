import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import {
  candidateCertifications,
  candidateEducation,
  candidateExperience,
} from '../../infra/db/schema';

export class CandidateRecordsRepository {
  constructor(private readonly db: Db) {}

  // Education ---------------------------------------------------------------
  async listEducation(userId: string) {
    return this.db
      .select()
      .from(candidateEducation)
      .where(eq(candidateEducation.userId, userId))
      .orderBy(asc(candidateEducation.startYear));
  }

  async addEducation(userId: string, input: {
    school: string; degree?: string; fieldOfStudy?: string;
    startYear?: number | null; endYear?: number | null; description?: string;
  }) {
    const [row] = await this.db.insert(candidateEducation).values({ userId, ...input }).returning();
    return row;
  }

  async updateEducation(id: string, userId: string, input: Partial<{
    school: string; degree: string; fieldOfStudy: string;
    startYear: number | null; endYear: number | null; description: string;
  }>) {
    const [row] = await this.db
      .update(candidateEducation)
      .set(input)
      .where(and(eq(candidateEducation.id, id), eq(candidateEducation.userId, userId)))
      .returning();
    return row;
  }

  async deleteEducation(id: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .delete(candidateEducation)
      .where(and(eq(candidateEducation.id, id), eq(candidateEducation.userId, userId)))
      .returning({ id: candidateEducation.id });
    return rows.length > 0;
  }

  // Experience --------------------------------------------------------------
  async listExperience(userId: string) {
    return this.db
      .select()
      .from(candidateExperience)
      .where(eq(candidateExperience.userId, userId))
      .orderBy(asc(candidateExperience.startDate));
  }

  async addExperience(userId: string, input: {
    title: string; company?: string; location?: string;
    startDate?: string; endDate?: string; isCurrent?: boolean; description?: string;
  }) {
    const [row] = await this.db.insert(candidateExperience).values({ userId, ...input }).returning();
    return row;
  }

  async updateExperience(id: string, userId: string, input: Partial<{
    title: string; company: string; location: string;
    startDate: string; endDate: string; isCurrent: boolean; description: string;
  }>) {
    const [row] = await this.db
      .update(candidateExperience)
      .set(input)
      .where(and(eq(candidateExperience.id, id), eq(candidateExperience.userId, userId)))
      .returning();
    return row;
  }

  async deleteExperience(id: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .delete(candidateExperience)
      .where(and(eq(candidateExperience.id, id), eq(candidateExperience.userId, userId)))
      .returning({ id: candidateExperience.id });
    return rows.length > 0;
  }

  // Certifications ------------------------------------------------------------
  async listCertifications(userId: string) {
    return this.db
      .select()
      .from(candidateCertifications)
      .where(eq(candidateCertifications.userId, userId))
      .orderBy(asc(candidateCertifications.issueYear));
  }

  async addCertification(userId: string, input: {
    name: string; issuer?: string; issueYear?: number | null; credentialUrl?: string;
  }) {
    const [row] = await this.db.insert(candidateCertifications).values({ userId, ...input }).returning();
    return row;
  }

  async deleteCertification(id: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .delete(candidateCertifications)
      .where(and(eq(candidateCertifications.id, id), eq(candidateCertifications.userId, userId)))
      .returning({ id: candidateCertifications.id });
    return rows.length > 0;
  }
}
