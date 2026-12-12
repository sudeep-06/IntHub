import type { Db } from './db/client';
import { auditLogs } from './db/schema';

/** Append-only audit trail for sensitive operations (admin actions, verification, moderation, downloads). */
export async function recordAudit(
  db: Db,
  input: {
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? '',
    metadata: input.metadata ?? {},
  });
}
