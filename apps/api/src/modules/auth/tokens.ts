import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { authTokens, type AuthTokenPurpose } from '../../infra/db/schema';
import { badRequest } from '../../shared/errors';
import { hashToken } from './password';

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/**
 * Single-use auth tokens (email verification, password reset).
 * Only SHA-256 hashes are stored; issuing a new token invalidates prior
 * unused tokens for the same user+purpose.
 */
export async function issueAuthToken(
  db: Db,
  userId: string,
  purpose: AuthTokenPurpose,
): Promise<string> {
  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
      ),
    );
  const token = randomBytes(32).toString('hex');
  await db.insert(authTokens).values({
    userId,
    purpose,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + (purpose === 'verify_email' ? VERIFY_EMAIL_TTL_MS : PASSWORD_RESET_TTL_MS)),
  });
  return token;
}

export async function consumeAuthToken(
  db: Db,
  token: string,
  purpose: AuthTokenPurpose,
): Promise<string> {
  const [row] = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row) {
    throw badRequest(
      purpose === 'verify_email'
        ? 'This verification link is invalid or expired. Request a new one.'
        : 'This reset link is invalid or expired. Request a new one.',
    );
  }
  await db.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, row.id));
  return row.userId;
}
