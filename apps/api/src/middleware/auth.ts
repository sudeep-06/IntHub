import type { NextFunction, Request, Response } from 'express';
import { hashToken } from '../modules/auth/password';
import type { SessionsRepository } from '../modules/auth/repository';
import type { UsersRepository } from '../modules/users/repository';
import type { Role, UserRow } from '../infra/db/schema';
import { forbidden, unauthorized } from '../shared/errors';

export const SESSION_COOKIE = 'inthub_session';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: UserRow;
      sessionTokenHash?: string;
    }
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return rest.join('=');
      }
    }
  }
  return undefined;
}

export function setSessionCookie(
  res: Response,
  token: string,
  maxAgeSeconds: number,
  isProduction: boolean,
  sameSite: 'lax' | 'none' = 'lax',
): void {
  // SameSite=None requires Secure (env validation enforces production-like mode).
  const secure = isProduction || sameSite === 'none' ? '; Secure' : '';
  const sameSiteAttr = sameSite === 'none' ? 'None' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=${sameSiteAttr}; Max-Age=${maxAgeSeconds}${secure}`,
  );
}

export function clearSessionCookie(res: Response, sameSite: 'lax' | 'none' = 'lax'): void {
  const sameSiteAttr = sameSite === 'none' ? 'None' : 'Lax';
  const secure = sameSite === 'none' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=${sameSiteAttr}; Max-Age=0${secure}`);
}

/**
 * Resolves the session cookie to an active, non-deleted user.
 * Authorization is always enforced here on the server — the frontend
 * role checks are UX only and are never trusted.
 */
export function attachUser(sessions: SessionsRepository, users: UsersRepository) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = readCookie(req, SESSION_COOKIE);
      if (!token) {
        next();
        return;
      }
      const tokenHash = hashToken(token);
      req.sessionTokenHash = tokenHash;
      const active = await sessions.findActiveByTokenHash(tokenHash);
      if (!active) {
        next();
        return;
      }
      const user = await users.findActiveById(active.userId);
      if (user) req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(unauthorized());
    return;
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(unauthorized());
      return;
    }
    if (!roles.includes(req.user.role as Role)) {
      next(forbidden('This action requires a different role.'));
      return;
    }
    next();
  };
}

export const requireCandidate = requireRole('candidate', 'admin');
export const requireRecruiter = requireRole('recruiter', 'admin');
export const requireAdmin = requireRole('admin');
