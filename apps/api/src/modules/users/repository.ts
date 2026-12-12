import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import {
  candidateProfiles,
  recruiterProfiles,
  userSettings,
  users,
  type Role,
  type UserRow,
} from '../../infra/db/schema';

export interface AccountView {
  user: UserRow;
  candidateProfile: typeof candidateProfiles.$inferSelect | undefined;
  recruiterProfile: typeof recruiterProfiles.$inferSelect | undefined;
  settings: typeof userSettings.$inferSelect | undefined;
}

export class UsersRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row;
  }

  async findActiveById(id: string): Promise<UserRow | undefined> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt), eq(users.status, 'active')))
      .limit(1);
    return row;
  }

  async findByEmail(email: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
    return row;
  }

  async viewById(id: string): Promise<AccountView | undefined> {
    const user = await this.findById(id);
    if (!user) return undefined;
    const [candidateProfile] = await this.db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, id))
      .limit(1);
    const [recruiterProfile] = await this.db
      .select()
      .from(recruiterProfiles)
      .where(eq(recruiterProfiles.userId, id))
      .limit(1);
    const [settings] = await this.db.select().from(userSettings).where(eq(userSettings.userId, id)).limit(1);
    return { user, candidateProfile, recruiterProfile, settings };
  }

  async create(input: {
    email: string;
    name: string;
    passwordHash: string;
    role: Role;
  }): Promise<UserRow> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: input.email.toLowerCase(),
          name: input.name,
          passwordHash: input.passwordHash,
          role: input.role,
        })
        .returning();
      if (!user) throw new Error('User insert failed.');
      if (input.role === 'recruiter') {
        await tx.insert(recruiterProfiles).values({ userId: user.id });
      } else {
        await tx.insert(candidateProfiles).values({ userId: user.id });
      }
      await tx.insert(userSettings).values({ userId: user.id });
      return user;
    });
  }

  async updateName(id: string, name: string): Promise<void> {
    await this.db.update(users).set({ name }).where(eq(users.id, id));
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));
  }

  async setEmailVerified(id: string, at: Date): Promise<void> {
    await this.db.update(users).set({ emailVerifiedAt: at }).where(eq(users.id, id));
  }

  async setRoleAndStatus(id: string, patch: { role?: Role; status?: 'active' | 'disabled' }): Promise<void> {
    await this.db.update(users).set(patch).where(eq(users.id, id));
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(users).set({ deletedAt: new Date(), status: 'disabled' }).where(eq(users.id, id));
  }

  async list(input: {
    page: number;
    limit: number;
    role?: Role;
    q?: string;
  }): Promise<{ rows: UserRow[]; total: number }> {
    const conditions = [isNull(users.deletedAt)];
    if (input.role) conditions.push(eq(users.role, input.role));
    if (input.q) {
      const pattern = `%${input.q}%`;
      conditions.push(or(ilike(users.email, pattern), ilike(users.name, pattern))!);
    }
    const where = and(...conditions);
    const [rows, totalRow] = await Promise.all([
      this.db
        .select()
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(input.limit)
        .offset((input.page - 1) * input.limit),
      this.db.select({ n: count() }).from(users).where(where),
    ]);
    return { rows, total: totalRow[0]?.n ?? 0 };
  }

  async countAdmins(): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.role, 'admin'), isNull(users.deletedAt)));
    return row?.n ?? 0;
  }
}
