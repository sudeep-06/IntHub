import { Router, type Request } from 'express';
import { z } from 'zod';
import { clearSessionCookie, requireAuth, setSessionCookie } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rateLimit';
import { asyncHandler, parseBody } from '../../shared/http';
import type { Env } from '../../config/env';
import type { UsersService } from '../users/service';
import type { AuthService } from './service';

const strongPassword = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(200)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
    message: 'Password must contain at least one letter and one digit',
  });

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  // Login stays permissive for legacy short passwords; verifyPassword decides.
  password: z.string().min(1).max(200),
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: strongPassword,
  name: z.string().trim().min(1).max(80),
  // Admin is deliberately not registrable; it is granted via ADMIN_EMAILS or an admin.
  role: z.enum(['candidate', 'recruiter']).optional(),
});

function meta(req: Request) {
  return { ip: req.ip ?? '', userAgent: req.headers['user-agent'] ?? '', requestId: req.requestId };
}

export function authRoutes(service: AuthService, env: Env, usersService: UsersService): Router {
  const router = Router();
  const limiter = authRateLimiter(env.authRateLimitMax);
  const maxAge = env.sessionDays * 86_400;

  router.post(
    '/auth/register',
    limiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(registerSchema, req.body);
      const result = await service.register(body, meta(req));
      setSessionCookie(res, result.token, maxAge, env.isProduction, env.sessionCookieSameSite);
      res.status(201).json({ user: result.user });
    }),
  );

  router.post(
    '/auth/login',
    limiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(credentials, req.body);
      const result = await service.login(body.email, body.password, meta(req));
      setSessionCookie(res, result.token, maxAge, env.isProduction, env.sessionCookieSameSite);
      res.json({ user: result.user });
    }),
  );

  router.post(
    '/auth/logout',
    asyncHandler(async (req, res) => {
      await service.logout(req.sessionTokenHash);
      clearSessionCookie(res, env.sessionCookieSameSite);
      res.json({ ok: true });
    }),
  );

  router.post(
    '/auth/demo',
    limiter,
    asyncHandler(async (req, res) => {
      const result = await service.demoLogin(meta(req));
      setSessionCookie(res, result.token, maxAge, env.isProduction, env.sessionCookieSameSite);
      res.json({ user: result.user });
    }),
  );

  router.post(
    '/auth/verify-email',
    limiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(z.object({ token: z.string().min(16).max(200) }), req.body);
      await service.verifyEmailToken(body.token);
      res.json({ ok: true });
    }),
  );

  router.post(
    '/auth/resend-verification',
    limiter,
    requireAuth,
    asyncHandler(async (req, res) => {
      await service.resendVerification(req.user!.id, req.requestId);
      res.json({ ok: true });
    }),
  );

  router.post(
    '/auth/forgot-password',
    limiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(z.object({ email: z.string().trim().toLowerCase().email().max(200) }), req.body);
      await service.forgotPassword(body.email, req.requestId);
      // Generic response regardless of whether the account exists.
      res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
    }),
  );

  router.post(
    '/auth/reset-password',
    limiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(
        z.object({
          token: z.string().min(16).max(200),
          newPassword: strongPassword,
        }),
        req.body,
      );
      await service.resetPassword(body.token, body.newPassword);
      res.json({ ok: true });
    }),
  );

  router.get(
    '/auth/me',
    asyncHandler(async (req, res) => {
      if (!req.user) {
        res.json({ user: null });
        return;
      }
      res.json({ user: await usersService.getPublicUser(req.user.id) });
    }),
  );

  return router;
}
