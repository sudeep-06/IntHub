import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { clearServerCache } from '@/lib/offline-cache';

function fakeResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearServerCache();
});

describe('api client (node environment)', () => {
  it('parses the standardized error envelope into ApiError with a stable code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        fakeResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Sign in to continue.' }, requestId: 'r1' }),
      ),
    );
    await expect(api.login('ada@example.com', 'password-123')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Sign in to continue.',
    });
  });

  it('falls back to the legacy string error shape', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => fakeResponse(404, { error: 'Not found' })));
    const error = await api.job('missing').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Not found');
  });

  it('serves cached jobs only when the network request itself fails', async () => {
    const payload = { jobs: [], total: 0, skillsUsed: 0, meta: { page: 1, limit: 60, total: 0, totalPages: 1 } };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(fakeResponse(200, payload))
      .mockRejectedValueOnce(new TypeError('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const fresh = await api.jobs({ q: 'cache-probe-unique' });
    expect(fresh.fromCache).toBeUndefined();

    const cached = await api.jobs({ q: 'cache-probe-unique' });
    expect(cached.fromCache).toBe(true);
    expect(cached.total).toBe(0);
  });

  it('does not hide HTTP errors behind the cache', async () => {
    const payload = { jobs: [], total: 0, skillsUsed: 0 };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(fakeResponse(200, payload))
      .mockResolvedValueOnce(fakeResponse(500, { error: { code: 'INTERNAL', message: 'boom' } }));
    vi.stubGlobal('fetch', fetchMock);

    await api.jobs({ q: 'cache-probe-http' });
    await expect(api.jobs({ q: 'cache-probe-http' })).rejects.toMatchObject({ status: 500, code: 'INTERNAL' });
  });
});
