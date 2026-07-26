/**
 * Cache layer (P5). A small pluggable cache for read-heavy, tenant-scoped computations. Default is
 * an in-process TTL+LRU store (zero infra); set REDIS_URL to share a cache across instances. Ported
 * from the legacy prompt/response caching pattern (see the `aivo_llm_cache_hit_total` SLO).
 *
 * The `ioredis` client is imported lazily (only when REDIS_URL is set), but with a LITERAL
 * specifier: it is a real dependency of this app, and hiding it behind a non-literal import
 * kept it out of the traced standalone build entirely. To enable: set REDIS_URL.
 *
 * Test safety: under vitest, `cached()` bypasses the store (always runs the loader) UNLESS a test
 * injects a store via `_setCacheStore`. This prevents a tenant-keyed entry from one test bleeding
 * into the next (each test builds a fresh DB but reuses the demo tenant id).
 */
export interface CacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
  clear(): Promise<void>;
}

interface Entry {
  value: string;
  expiresAt: number;
}

/** In-process TTL store with simple LRU eviction (Map keeps insertion/recency order). */
export class MemoryCache implements CacheStore {
  private map = new Map<string, Entry>();
  private max = Number(process.env.CACHE_MAX_ENTRIES ?? 5000);

  async get(key: string): Promise<string | null> {
    const e = this.map.get(key);
    if (!e) return null;
    if (Date.now() >= e.expiresAt) {
      this.map.delete(key);
      return null;
    }
    // refresh recency
    this.map.delete(key);
    this.map.set(key, e);
    return e.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (!this.map.has(key) && this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async del(key: string): Promise<void> {
    this.map.delete(key);
  }

  async clear(): Promise<void> {
    this.map.clear();
  }
}

class RedisCache implements CacheStore {
  constructor(private client: { get(k: string): Promise<string | null>; set(k: string, v: string, mode: string, ttl: number): Promise<unknown>; del(k: string): Promise<unknown> }) {}
  async get(key: string) {
    return (await this.client.get(key)) ?? null;
  }
  async set(key: string, value: string, ttlMs: number) {
    await this.client.set(key, value, "PX", ttlMs);
  }
  async del(key: string) {
    await this.client.del(key);
  }
  async clear() {
    /* no global FLUSH — destructive on a shared Redis; rely on per-key TTL + del. */
  }
}

/**
 * Literal specifier so Next's file tracer can see the dependency — the former
 * `new Function(...)` indirection made it invisible, so `output: "standalone"`
 * shipped without ioredis and this resolveStore() always hit the catch below.
 * Unlike the rate limiter (which fails CLOSED and therefore 500'd every
 * authenticated request), this one fails OPEN: production silently ran a
 * per-pod MemoryCache instead of the shared Redis cache. Still wrong — a
 * per-replica cache voids the cross-instance hit-rate the SLO assumes.
 */
async function loadIoredis(): Promise<unknown> {
  return import("ioredis");
}

async function resolveStore(): Promise<CacheStore> {
  const url = process.env.REDIS_URL;
  if (!url) return new MemoryCache();
  try {
    const mod = (await loadIoredis()) as { default?: new (u: string) => never } & (new (u: string) => never);
    const Ctor = (mod.default ?? mod) as new (u: string) => RedisCache["client" & never];
    return new RedisCache(new Ctor(url) as never);
  } catch (err) {
    console.error("[cache] REDIS_URL set but client init failed; using in-process cache:", err);
    return new MemoryCache();
  }
}

let override: CacheStore | null = null;
let storePromise: Promise<CacheStore> | null = null;

async function getStore(): Promise<CacheStore> {
  if (override) return override;
  if (!storePromise) storePromise = resolveStore();
  return storePromise;
}

let hits = 0;
let misses = 0;

/** True when caching should be skipped (test default, no injected store). */
function bypass(): boolean {
  return !override && !!process.env.VITEST;
}

/** Memoize an async computation under `key` for `ttlMs`. Counts hit/miss; loader runs on miss. */
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  if (bypass()) return loader();
  const store = await getStore();
  const raw = await store.get(key);
  if (raw !== null) {
    hits += 1;
    try {
      return JSON.parse(raw) as T;
    } catch {
      /* corrupt entry → fall through to recompute */
    }
  }
  misses += 1;
  const value = await loader();
  try {
    await store.set(key, JSON.stringify(value), ttlMs);
  } catch (err) {
    console.error(`[cache] set failed for ${key}:`, err);
  }
  return value;
}

export async function cacheDel(key: string): Promise<void> {
  try {
    await (await getStore()).del(key);
  } catch (err) {
    console.error(`[cache] del failed for ${key}:`, err);
  }
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
}
export function getCacheStats(): CacheStats {
  const total = hits + misses;
  return { hits, misses, hitRate: total ? Math.round((hits / total) * 1000) / 1000 : 0 };
}

/** Test hooks. */
export function _setCacheStore(store: CacheStore | null): void {
  override = store;
  storePromise = null;
}
export function _resetCache(): void {
  hits = 0;
  misses = 0;
  override = new MemoryCache();
  storePromise = null;
}
