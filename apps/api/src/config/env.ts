import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)); // .../src/config

export interface Env {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  host: string;
  databaseUrl: string | undefined;
  webOrigin: string;
  /** Jobs are re-fetched when the cache is older than this. Remotive allows about 4 calls a day. */
  jobCacheMs: number;
  sessionDays: number;
  /**
   * Session-cookie SameSite. 'lax' (default) for same-site subdomain hosting
   * (app.<domain> + api.<domain>); 'none' only for cross-site hosting
   * (e.g. *.vercel.app + *.onrender.com) — requires Secure (production-like).
   */
  sessionCookieSameSite: 'lax' | 'none';
  /** Opt-in demo account. The password comes from the environment, never from source. */
  enableDemo: boolean;
  demoPassword: string | undefined;
  adminEmails: string[];
  storageDir: string;
  redisUrl: string | undefined;
  logLevel: string;
  authRateLimitMax: number;
  apiRateLimitMax: number;
  /** HMAC secret for signed resume-download tokens. Required (>=32 chars) in production. */
  authSecret: string;
  emailConfigured: boolean;
  /** auto (Resend when RESEND_API_KEY set, else mock) | resend | mock */
  emailProvider: 'auto' | 'resend' | 'mock';
  resendApiKey: string | undefined;
  emailFrom: string;
  /** Base URL used in emailed links (verification/reset/invites). */
  appBaseUrl: string;
  requireEmailVerification: boolean;
  /** S3-compatible storage (empty bucket = local filesystem storage). */
  s3Bucket: string | undefined;
  s3Region: string;
  s3Endpoint: string | undefined;
  s3PublicBaseUrl: string | undefined;
}

export function loadEnv(overrides: Partial<Env> = {}): Env {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'staging', 'production'].includes(nodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV="${nodeEnv}". Expected development, test, staging, or production.`,
    );
  }
  const rawPort =
    overrides.port ??
    Number(
      process.env.INTHUB_PORT ??
        (nodeEnv === 'production' || nodeEnv === 'staging' ? (process.env.PORT ?? '4000') : '4000'),
    );
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    throw new Error(`Invalid port "${String(rawPort)}". Expected an integer in 1..65535.`);
  }
  // Staging is production-like for every security-sensitive default
  // (Secure cookies, mandatory AUTH_SECRET, no mock email, no dev fallbacks).
  const productionLike = nodeEnv === 'production' || nodeEnv === 'staging';
  const sameSiteRaw = (
    overrides.sessionCookieSameSite ??
    (process.env.SESSION_COOKIE_SAMESITE as 'lax' | 'none' | undefined) ??
    'lax'
  ).toLowerCase();
  if (sameSiteRaw !== 'lax' && sameSiteRaw !== 'none') {
    throw new Error(`Invalid SESSION_COOKIE_SAMESITE="${sameSiteRaw}". Expected lax or none.`);
  }
  if (sameSiteRaw === 'none' && !productionLike) {
    throw new Error('SESSION_COOKIE_SAMESITE=none requires NODE_ENV=staging or production (Secure cookies).');
  }
  const effectiveSecret = overrides.authSecret ?? process.env.AUTH_SECRET;
  if (productionLike && (!effectiveSecret || effectiveSecret.length < 32)) {
    throw new Error('AUTH_SECRET (>= 32 chars) is required when NODE_ENV is staging or production.');
  }
  return {
    nodeEnv,
    isProduction: productionLike,
    port: rawPort,
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    databaseUrl: overrides.databaseUrl ?? process.env.DATABASE_URL,
    webOrigin: overrides.webOrigin ?? process.env.WEB_ORIGIN ?? 'http://127.0.0.1:5173',
    jobCacheMs: overrides.jobCacheMs ?? 6 * 60 * 60 * 1000,
    sessionDays: overrides.sessionDays ?? 30,
    sessionCookieSameSite: sameSiteRaw,
    enableDemo: overrides.enableDemo ?? process.env.ENABLE_DEMO_ACCOUNT === 'true',
    demoPassword: overrides.demoPassword ?? process.env.DEMO_PASSWORD,
    adminEmails:
      overrides.adminEmails ??
      (process.env.ADMIN_EMAILS ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    storageDir:
      overrides.storageDir ??
      process.env.STORAGE_DIR ??
      resolve(here, '../../data/uploads'),
    redisUrl: overrides.redisUrl ?? process.env.REDIS_URL,
    logLevel: overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info',
    authRateLimitMax: overrides.authRateLimitMax ?? Number(process.env.AUTH_RATE_LIMIT_MAX ?? 20),
    apiRateLimitMax: overrides.apiRateLimitMax ?? Number(process.env.API_RATE_LIMIT_MAX ?? 300),
    authSecret:
      overrides.authSecret ??
      process.env.AUTH_SECRET ??
      'dev-only-insecure-secret-change-me-please-1234567890',
    emailConfigured:
      overrides.emailConfigured ?? Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
    emailProvider:
      overrides.emailProvider ??
      ((process.env.EMAIL_PROVIDER as 'auto' | 'resend' | 'mock' | undefined) ?? 'auto'),
    resendApiKey: overrides.resendApiKey ?? process.env.RESEND_API_KEY,
    emailFrom: overrides.emailFrom ?? process.env.EMAIL_FROM ?? 'IntHub <no-reply@inthub.app>',
    appBaseUrl:
      overrides.appBaseUrl ??
      process.env.APP_BASE_URL ??
      process.env.WEB_ORIGIN ??
      'http://127.0.0.1:5173',
    requireEmailVerification:
      overrides.requireEmailVerification ?? process.env.REQUIRE_EMAIL_VERIFICATION === 'true',
    s3Bucket: overrides.s3Bucket ?? (process.env.S3_BUCKET || undefined),
    s3Region: overrides.s3Region ?? process.env.S3_REGION ?? process.env.AWS_REGION ?? 'us-east-1',
    s3Endpoint: overrides.s3Endpoint ?? (process.env.S3_ENDPOINT || undefined),
    s3PublicBaseUrl: overrides.s3PublicBaseUrl ?? (process.env.S3_PUBLIC_BASE_URL || undefined),
    ...overrides,
  };
}

/** Fail-fast validation used by `server.ts` / `worker.ts` entry points (not by unit tests). */
export function requireDatabaseUrl(env: Env): string {
  if (!env.databaseUrl) {
    throw new Error(
      'DATABASE_URL is required. PostgreSQL is the authoritative store in P1; copy .env.example to .env and set it.',
    );
  }
  if (env.isProduction && env.databaseUrl.includes('localhost') === false && env.databaseUrl.startsWith('postgres') === false) {
    throw new Error('DATABASE_URL must be a postgresql:// connection string.');
  }
  if (env.isProduction && (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32)) {
    throw new Error('AUTH_SECRET (>= 32 chars) is required in production.');
  }
  return env.databaseUrl;
}

export const env = loadEnv();
