export class LRUCache {
  private _cache = new Map<string, unknown>();
  max: number;

  constructor(options: { max?: number } = {}) {
    this.max = options.max ?? 4096;
  }

  get(key: string) {
    return this._cache.get(key);
  }

  set(key: string, value: unknown) {
    this._cache.set(key, value);
    return this;
  }

  has(key: string) {
    return this._cache.has(key);
  }

  delete(key: string) {
    return this._cache.delete(key);
  }

  clear() {
    this._cache.clear();
  }

  get size() {
    return this._cache.size;
  }

  keys() {
    return this._cache.keys();
  }

  values() {
    return this._cache.values();
  }

  entries() {
    return this._cache.entries();
  }

  forEach(callback: (value: unknown, key: string, map: Map<string, unknown>) => void) {
    this._cache.forEach((value, key) => callback(value, key, this._cache));
  }
}

export default LRUCache;
