import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import {
  companies,
  companyInvitations,
  companyMembers,
  type CompanyInvitationRow,
  type CompanyRow,
} from '../../infra/db/schema';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export class CompaniesRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<CompanyRow | undefined> {
    const [row] = await this.db
      .select()
      .from(companies)
      .where(and(eq(companies.id, id), isNull(companies.deletedAt)))
      .limit(1);
    return row;
  }

  async findBySlug(slug: string): Promise<CompanyRow | undefined> {
    const [row] = await this.db.select().from(companies).where(eq(companies.slug, slug)).limit(1);
    return row;
  }

  async create(input: {
    name: string;
    website?: string;
    description?: string;
    industry?: string;
    size?: string;
    location?: string;
    logoUrl?: string;
  }, ownerUserId: string): Promise<CompanyRow> {
    return this.db.transaction(async (tx) => {
      const base = slugify(input.name) || 'company';
      let slug = base;
      let attempt = 0;
      // Unique slug with suffix fallback.
      for (;;) {
        const [taken] = await tx.select({ id: companies.id }).from(companies).where(eq(companies.slug, slug)).limit(1);
        if (!taken) break;
        attempt += 1;
        slug = `${base}-${attempt}`;
      }
      const [company] = await tx
        .insert(companies)
        .values({
          name: input.name,
          slug,
          website: input.website ?? '',
          description: input.description ?? '',
          industry: input.industry ?? '',
          size: input.size ?? '',
          location: input.location ?? '',
          logoUrl: input.logoUrl ?? '',
        })
        .returning();
      if (!company) throw new Error('Company insert failed.');
      await tx.insert(companyMembers).values({ companyId: company.id, userId: ownerUserId, role: 'owner' });
      return company;
    });
  }

  async update(
    id: string,
    patch: Partial<{
      name: string;
      website: string;
      logoUrl: string;
      logoKey: string | null;
      description: string;
      industry: string;
      size: string;
      location: string;
      headquarters: string;
    }>,
  ): Promise<CompanyRow | undefined> {
    const [row] = await this.db.update(companies).set(patch).where(eq(companies.id, id)).returning();
    return row;
  }

  async membership(companyId: string, userId: string) {
    const [row] = await this.db
      .select()
      .from(companyMembers)
      .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, userId)))
      .limit(1);
    return row;
  }

  async companiesForUser(userId: string): Promise<Array<{ company: CompanyRow; role: string }>> {
    const rows = await this.db
      .select({ company: companies, role: companyMembers.role })
      .from(companyMembers)
      .innerJoin(companies, eq(companyMembers.companyId, companies.id))
      .where(eq(companyMembers.userId, userId));
    return rows.filter((r) => !r.company.deletedAt);
  }

  async companyIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.companiesForUser(userId);
    return rows.map((r) => r.company.id);
  }

  async membersOf(companyId: string) {
    return this.db.select().from(companyMembers).where(eq(companyMembers.companyId, companyId));
  }

  async addMember(companyId: string, userId: string, role: string): Promise<void> {
    await this.db
      .insert(companyMembers)
      .values({ companyId, userId, role })
      .onConflictDoUpdate({
        target: [companyMembers.companyId, companyMembers.userId],
        set: { role },
      });
  }

  async userIdsOfCompany(companyId: string): Promise<string[]> {
    const rows = await this.membersOf(companyId);
    return rows.map((r) => r.userId);
  }

  async setVerification(
    id: string,
    input: { status: string; verifiedAt?: Date | null; note?: string },
  ): Promise<CompanyRow | undefined> {
    const [row] = await this.db
      .update(companies)
      .set({ verificationStatus: input.status, verifiedAt: input.verifiedAt ?? null, verificationNote: input.note ?? '' })
      .where(eq(companies.id, id))
      .returning();
    return row;
  }

  async listAll(input: { page: number; limit: number; verificationStatus?: string; q?: string }) {
    const conditions = [isNull(companies.deletedAt)];
    if (input.verificationStatus) conditions.push(eq(companies.verificationStatus, input.verificationStatus));
    const rows = await this.db
      .select()
      .from(companies)
      .where(and(...conditions))
      .orderBy(desc(companies.createdAt))
      .limit(input.limit)
      .offset((input.page - 1) * input.limit);
    const all = await this.db.select({ id: companies.id }).from(companies).where(and(...conditions));
    return { rows, total: all.length };
  }

  // Invitations ---------------------------------------------------------------
  async createInvitation(input: {
    companyId: string;
    email: string;
    role: string;
    tokenHash: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<CompanyInvitationRow> {
    const [row] = await this.db.insert(companyInvitations).values(input).returning();
    if (!row) throw new Error('Invitation insert failed.');
    return row;
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<CompanyInvitationRow | undefined> {
    const [row] = await this.db
      .select()
      .from(companyInvitations)
      .where(eq(companyInvitations.tokenHash, tokenHash))
      .limit(1);
    return row;
  }

  async listInvitations(companyId: string): Promise<CompanyInvitationRow[]> {
    return this.db
      .select()
      .from(companyInvitations)
      .where(eq(companyInvitations.companyId, companyId))
      .orderBy(desc(companyInvitations.createdAt));
  }

  async setInvitationStatus(id: string, status: string): Promise<void> {
    await this.db.update(companyInvitations).set({ status }).where(eq(companyInvitations.id, id));
  }

  async revokePendingInvitation(id: string, companyId: string): Promise<boolean> {
    const rows = await this.db
      .update(companyInvitations)
      .set({ status: 'revoked' })
      .where(and(eq(companyInvitations.id, id), eq(companyInvitations.companyId, companyId), eq(companyInvitations.status, 'pending')))
      .returning({ id: companyInvitations.id });
    return rows.length > 0;
  }
}
