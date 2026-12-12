/**
 * Cache abstraction (Redis-ready). The in-memory implementation serves
 * single-instance deployments and tests; a Redis implementation can be
 * dropped in behind this interface when `REDIS_URL` is provisioned
 * (ADR-002). The cache is never authoritative — PostgreSQL is.
 */
export interface Cache {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class MemoryCache implements Cache {
  private store = new Map<string, { value: string; expiresAt: number }>();

  async get(key: string): Promise<string | undefined> {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return hit.value;
  }

  async set(key: string, value: string, ttlSeconds = 60): Promise<void> {
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export function createCache(): Cache {
  // REDIS_URL is reserved for the P2 Redis implementation; until then the
  // memory cache is used and the choice is logged at startup by the caller.
  return new MemoryCache();
}
