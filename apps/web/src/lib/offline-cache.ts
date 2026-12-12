/**
 * Optional client-side cache (Dexie/IndexedDB). This layer is NEVER
 * authoritative: PostgreSQL via the API is the source of truth (ADR-001).
 * Cached read payloads are only shown when the network request itself
 * fails, are cleared on every mutation/sign-out/session expiry, and carry
 * no credentials or private writes. Sync never overwrites server data —
 * the server response always wins on the next successful fetch.
 * Dexie is imported lazily so it stays out of the critical bundle path
 * and absent in non-browser (test) environments.
 */
interface CachedEntry {
  key: string;
  payload: string;
  savedAt: number;
}

interface CacheDb {
  entries: {
    get(key: string): Promise<CachedEntry | undefined>;
    put(value: CachedEntry): Promise<unknown>;
    clear(): Promise<unknown>;
  };
}

let dbPromise: Promise<CacheDb | null> | null = null;
const memoryFallback = new Map<string, string>();

function canUseIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

async function store(): Promise<CacheDb | null> {
  if (!canUseIndexedDb()) return null;
  dbPromise ??= (async () => {
    const { default: Dexie } = await import('dexie');
    class ServerCacheDB extends Dexie {
      entries!: CacheDb['entries'];

      constructor() {
        super('inthub-cache');
        this.version(1).stores({ entries: 'key' });
      }
    }
    return new ServerCacheDB() as unknown as CacheDb;
  })();
  return dbPromise;
}

export function jobsCacheKey(params: { q?: string; remote?: boolean; limit?: number }): string {
  return `jobs:${params.q ?? ''}|${params.remote ? '1' : '0'}|${params.limit ?? 60}`;
}

export async function getCachedJobs(key: string): Promise<unknown | undefined> {
  try {
    const cache = await store();
    if (!cache) {
      const raw = memoryFallback.get(key);
      return raw ? (JSON.parse(raw) as unknown) : undefined;
    }
    const row = await cache.entries.get(key);
    return row ? (JSON.parse(row.payload) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

export async function setCachedJobs(key: string, payload: unknown): Promise<void> {
  const serialized = JSON.stringify(payload);
  try {
    const cache = await store();
    if (!cache) {
      memoryFallback.set(key, serialized);
      return;
    }
    await cache.entries.put({ key, payload: serialized, savedAt: Date.now() });
  } catch {
    memoryFallback.set(key, serialized);
  }
}

export async function clearServerCache(): Promise<void> {
  memoryFallback.clear();
  try {
    const cache = await store();
    await cache?.entries.clear();
  } catch {
    // Cache eviction failures must never break sign-out or mutations.
  }
}
