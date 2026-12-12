import cors from 'cors';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../shared/errors';

/** Security headers. CSP is tuned for the API (JSON only); the web shell carries its own policy. */
export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
}

/**
 * CSP for the web shell served by this same process (server.ts static dist).
 * The API-wide `default-src 'none'` would block the shell's same-origin API
 * fetches (no connect-src), so non-API responses override it with this policy.
 * Mirrors the vite preview PROD_CSP; HSTS (not upgrade-insecure-requests)
 * handles transport upgrade behind the proxy.
 */
export const WEB_SHELL_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function corsMiddleware(webOrigin: string) {
  return cors({
    origin: webOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'x-request-id'],
  });
}

/**
 * CSRF defense-in-depth for cookie authentication: mutating requests that carry an
 * Origin header must come from the configured web origin. Requests without an
 * Origin (non-browser clients, tests) are allowed; SameSite=Lax remains the
 * primary browser control.
 */
export function originGuard(webOrigin: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (origin && origin !== webOrigin) {
      next(forbidden('Cross-origin requests are not allowed.'));
      return;
    }
    next();
  };
}
