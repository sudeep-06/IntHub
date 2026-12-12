import { and, count, eq, isNull } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { notifications, type NotificationRow } from '../../infra/db/schema';

export class NotificationsRepository {
  constructor(private readonly db: Db) {}

  async create(input: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    relatedJobId?: string | null;
    relatedApplicationId?: string | null;
    dedupeKey?: string | null;
  }): Promise<NotificationRow | undefined> {
    try {
      const [row] = await this.db
        .insert(notifications)
        .values({
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body ?? '',
          relatedJobId: input.relatedJobId ?? null,
          relatedApplicationId: input.relatedApplicationId ?? null,
          dedupeKey: input.dedupeKey ?? null,
        })
        .returning();
      return row;
    } catch (err) {
      // Partial unique index on dedupe_key: a duplicate means this
      // notification was already delivered — treat as a successful no-op.
      const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
      if (code === '23505') return undefined;
      throw err;
    }
  }

  async listForUser(userId: string, unreadOnly = false): Promise<NotificationRow[]> {
    const conditions = [eq(notifications.userId, userId)];
    if (unreadOnly) conditions.push(isNull(notifications.readAt));
    return this.db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(notifications.createdAt)
      .limit(100);
  }

  async countUnread(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.n ?? 0;
  }

  async markRead(id: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    return rows.length > 0;
  }

  async markAllRead(userId: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  }
}
