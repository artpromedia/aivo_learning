/**
 * Lesson cache — stores recently-fetched lessons so the learner can start /
 * continue work offline. Bounded (LRU by cache time) and TTL-aware so stale
 * content is re-fetched when back online.
 *
 * Pairs with the offline outbox: the cache serves the lesson while offline, the
 * outbox queues the resulting mastery/session writes, and both reconcile with
 * the server on reconnect. Lives under apps/web/src/lib (the shared lib the Expo
 * app imports via `@/`) so it is typechecked + unit-tested in CI.
 *
 * Pure + storage-injected (no React / native imports) — unit-tested under Node.
 */
import { readJson, writeJson, type KeyValueStore } from "./storage";

export interface CachedLesson<T = unknown> {
  id: string;
  learnerId: string;
  /** The lesson payload as returned by the API (opaque to the cache). */
  payload: T;
  cachedAt: number;
}

export interface LessonCacheOptions {
  /** Max lessons retained; oldest (by cachedAt) evicted past this. Default 50. */
  maxEntries?: number;
  /** Time-to-live in ms; entries older than this are treated as misses. Default 7 days. */
  ttlMs?: number;
}

const DEFAULT_KEY = "@aivo/lesson_cache";
const DEFAULT_MAX_ENTRIES = 50;
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class LessonCache {
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(
    private readonly store: KeyValueStore,
    private readonly key: string = DEFAULT_KEY,
    options: LessonCacheOptions = {},
  ) {
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  }

  private all(): Promise<CachedLesson[]> {
    return readJson<CachedLesson[]>(this.store, this.key, []);
  }

  /**
   * Insert/replace a lesson, then evict the oldest beyond capacity. `now` is
   * injectable for deterministic tests.
   */
  async put<T>(
    lesson: Omit<CachedLesson<T>, "cachedAt"> & { cachedAt?: number },
    now: () => number = Date.now,
  ): Promise<void> {
    const entries = await this.all();
    const next = entries.filter((e) => e.id !== lesson.id);
    next.push({ ...lesson, cachedAt: lesson.cachedAt ?? now() });
    // Keep the newest `maxEntries` by cachedAt (LRU eviction of the oldest).
    next.sort((a, b) => b.cachedAt - a.cachedAt);
    await writeJson(this.store, this.key, next.slice(0, this.maxEntries));
  }

  /** Return a fresh (non-expired) lesson, or null on a miss/expiry. */
  async get<T>(id: string, now: () => number = Date.now): Promise<CachedLesson<T> | null> {
    const entries = await this.all();
    const hit = entries.find((e) => e.id === id) as CachedLesson<T> | undefined;
    if (!hit) return null;
    if (now() - hit.cachedAt > this.ttlMs) return null; // expired → treat as miss
    return hit;
  }

  /** All fresh lessons, optionally filtered to one learner, newest first. */
  async list<T>(learnerId?: string, now: () => number = Date.now): Promise<CachedLesson<T>[]> {
    const entries = await this.all();
    return entries
      .filter((e) => now() - e.cachedAt <= this.ttlMs)
      .filter((e) => (learnerId ? e.learnerId === learnerId : true))
      .sort((a, b) => b.cachedAt - a.cachedAt) as CachedLesson<T>[];
  }

  /** Drop expired entries; returns the number removed. */
  async prune(now: () => number = Date.now): Promise<number> {
    const entries = await this.all();
    const fresh = entries.filter((e) => now() - e.cachedAt <= this.ttlMs);
    if (fresh.length !== entries.length) {
      await writeJson(this.store, this.key, fresh);
    }
    return entries.length - fresh.length;
  }

  async clear(): Promise<void> {
    await this.store.removeItem(this.key);
  }
}
