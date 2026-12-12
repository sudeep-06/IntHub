import { rateLimit } from 'express-rate-limit';
import { ErrorCodes } from '../shared/errors';

/**
 * In-memory rate limiting (single API instance). When the API is scaled
 * horizontally this moves behind the cache abstraction (Redis store) —
 * see ADR-002. Limits are configurable per app instance for tests.
 */
export function apiRateLimiter(max: number) {
  return rateLimit({
    windowMs: 60_000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: ErrorCodes.RATE_LIMITED, message: 'Too many requests. Slow down and retry shortly.' },
      });
    },
  });
}

export function authRateLimiter(max: number) {
  return rateLimit({
    windowMs: 15 * 60_000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: ErrorCodes.RATE_LIMITED, message: 'Too many attempts. Wait a few minutes and retry.' },
      });
    },
  });
}
