import { describe, expect, it } from 'vitest';
import { loadEnv, requireDatabaseUrl } from '../src/config/env';

const LONG_SECRET = '0123456789abcdef0123456789abcdef01234567';

describe('environment semantics (P6.1)', () => {
  it('treats staging as production-like for security defaults', () => {
    const env = loadEnv({ nodeEnv: 'staging', authSecret: LONG_SECRET });
    expect(env.isProduction).toBe(true);
    expect(env.nodeEnv).toBe('staging');
  });

  it('fails fast when staging/production has no AUTH_SECRET', () => {
    expect(() => loadEnv({ nodeEnv: 'staging', authSecret: undefined })).toThrow(/AUTH_SECRET/);
    expect(() => loadEnv({ nodeEnv: 'production', authSecret: 'short' })).toThrow(/AUTH_SECRET/);
  });

  it('rejects unknown NODE_ENV values instead of silently defaulting', () => {
    expect(() => loadEnv({ nodeEnv: 'prodution' })).toThrow(/Invalid NODE_ENV/);
  });

  it('rejects invalid ports at load time', () => {
    expect(() => loadEnv({ nodeEnv: 'test', port: Number.NaN })).toThrow(/Invalid port/);
    expect(() => loadEnv({ nodeEnv: 'test', port: 70000 })).toThrow(/Invalid port/);
  });

  it('requireDatabaseUrl enforces AUTH_SECRET in staging too', () => {
    const previous = process.env.AUTH_SECRET;
    delete process.env.AUTH_SECRET;
    try {
      const env = loadEnv({
        nodeEnv: 'staging',
        authSecret: LONG_SECRET,
        databaseUrl: 'postgres://u:p@db:5432/inthub',
      });
      expect(() => requireDatabaseUrl(env)).toThrow(/AUTH_SECRET/);
    } finally {
      if (previous !== undefined) process.env.AUTH_SECRET = previous;
    }
  });
});
