import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { candidateSkills, skills, type SkillRow } from '../../infra/db/schema';
import { canonicalSkillName } from './canonical';

export interface CandidateSkillView {
  id: string;
  name: string;
  verified: boolean;
  createdAt: Date;
}

export class SkillsRepository {
  constructor(private readonly db: Db) {}

  async ensureSkill(name: string): Promise<SkillRow> {
    const canonicalName = canonicalSkillName(name);
    const [existing] = await this.db.select().from(skills).where(eq(skills.canonicalName, canonicalName)).limit(1);
    if (existing) return existing;
    const [created] = await this.db
      .insert(skills)
      .values({ name: name.trim(), canonicalName })
      .onConflictDoNothing({ target: skills.canonicalName })
      .returning();
    if (created) return created;
    const [again] = await this.db.select().from(skills).where(eq(skills.canonicalName, canonicalName)).limit(1);
    if (!again) throw new Error(`Failed to create skill '${name}'.`);
    return again;
  }

  async listForUser(userId: string): Promise<CandidateSkillView[]> {
    const rows = await this.db
      .select({
        id: skills.id,
        name: skills.name,
        verified: candidateSkills.verified,
        createdAt: candidateSkills.createdAt,
      })
      .from(candidateSkills)
      .innerJoin(skills, eq(candidateSkills.skillId, skills.id))
      .where(eq(candidateSkills.userId, userId))
      .orderBy(asc(candidateSkills.createdAt));
    return rows;
  }

  async namesForUser(userId: string): Promise<string[]> {
    const rows = await this.listForUser(userId);
    return rows.map((r) => r.name);
  }

  async findForUser(userId: string, skillId: string): Promise<{ skillId: string } | undefined> {
    const [row] = await this.db
      .select({ skillId: candidateSkills.skillId })
      .from(candidateSkills)
      .where(and(eq(candidateSkills.userId, userId), eq(candidateSkills.skillId, skillId)))
      .limit(1);
    return row;
  }

  async add(userId: string, skillId: string): Promise<void> {
    await this.db
      .insert(candidateSkills)
      .values({ userId, skillId })
      .onConflictDoNothing({ target: [candidateSkills.userId, candidateSkills.skillId] });
  }

  async remove(userId: string, skillId: string): Promise<void> {
    await this.db
      .delete(candidateSkills)
      .where(and(eq(candidateSkills.userId, userId), eq(candidateSkills.skillId, skillId)));
  }
}
