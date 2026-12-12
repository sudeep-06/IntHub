import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { sessions, type SessionRow } from '../../infra/db/schema';

export interface ActiveSession {
  session: SessionRow;
  userId: string;
}

export class SessionsRepository {
  constructor(private readonly db: Db) {}

  async create(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<SessionRow> {
    const [row] = await this.db
      .insert(sessions)
      .values({
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        ipAddress: input.ipAddress ?? '',
        userAgent: (input.userAgent ?? '').slice(0, 256),
      })
      .returning();
    if (!row) throw new Error('Session insert failed.');
    return row;
  }

  async findActiveByTokenHash(tokenHash: string): Promise<ActiveSession | undefined> {
    const [session] = await this.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (!session) return undefined;
    return { session, userId: session.userId };
  }

  async revokeByTokenHash(tokenHash: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
  }

  /** Revoke every session for a user (used on account deletion). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  async revokeAllExcept(userId: string, keepTokenHash: string): Promise<void> {
    const rows = await this.db
      .select({ tokenHash: sessions.tokenHash })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    const targets = rows.map((r) => r.tokenHash).filter((h) => h !== keepTokenHash);
    for (const tokenHash of targets) {
      await this.revokeByTokenHash(tokenHash);
    }
  }
}
