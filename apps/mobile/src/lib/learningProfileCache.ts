/**
 * Durable last-synced cache for the family learning-profile (D01 native
 * offline state). When a family-view fetch fails offline, the native screen
 * falls back to the MOST RECENT successfully-read projection, rendered
 * read-only with the exact moment it was cached (`cachedAt`) — never a silent
 * re-fetch that could look fresh, and never a guessed value.
 *
 * Offline data cannot prove current authorization, so it is only ever labelled
 * "last synced" and acknowledge-now is disabled offline (the ack is queued,
 * pinned to the cached revision). The cache is cleared on any 401/403 and at
 * sign-out (see src/lib/offline.ts).
 *
 * Owner-scoped (P04): a projection is shown only to the account that cached it.
 * The payload is a MINIMAL projection (header facts + coverage count + the
 * governance the offline surface renders), never the whole view — SecureStore
 * caps each value at ~2KB, and offline honesty needs only what it shows.
 *
 * Pure + storage-injected — no React, no native imports, no path aliases — so
 * it is unit-tested under plain `node --test`, exactly like iepCanonicalCache.
 */

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

async function readJson<T>(store: KeyValueStore, key: string, fallback: T): Promise<T> {
  const raw = await store.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback; // corrupt cache degrades to a miss, never crashes
  }
}

async function writeJson<T>(store: KeyValueStore, key: string, value: T): Promise<void> {
  await store.setItem(key, JSON.stringify(value));
}

/** The minimal projection the offline surface renders (never the whole view). */
export interface LearningProfileProjection {
  revisionId: string;
  profileVersion: number;
  exactEnrolledGrade: string | null;
  targetCurriculumGrade: string | null;
  /** Areas with usable evidence (counted states), or null when not all four
   *  were reported — never fabricated. */
  coverageCount: number | null;
  effectiveAt: string;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
}

export interface CachedLearningProfile {
  learnerId: string;
  /** P04: the account that cached it (device-local; never sent). */
  accountId?: string;
  projection: LearningProfileProjection;
  /** Device clock time this snapshot was cached — the ONLY timestamp the
   *  offline banner shows as "last synced". */
  cachedAt: number;
  /** Epoch ms when this offline snapshot expires and must be purged (24h max or earlier server-provided expiry). */
  expiresAt: number;
}

export interface LearningProfileCacheOptions {
  accountScope?: () => string | null;
}

const DEFAULT_KEY = "@aivo/learning-profile-cache";

/** Maximum offline lifetime for a cached learning-profile projection (24 hours). */
export const DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function resolveExpiry(
  cachedAt: number,
  explicit?: number | string | null,
  ttlMs: number = DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS,
): number {
  const maxExpiry = cachedAt + Math.max(0, ttlMs);
  if (typeof explicit === "number" && Number.isFinite(explicit)) {
    return Math.min(explicit, maxExpiry);
  }
  if (typeof explicit === "string" && explicit.trim()) {
    const parsed = Date.parse(explicit);
    if (Number.isFinite(parsed)) return Math.min(parsed, maxExpiry);
  }
  return maxExpiry;
}

function entryExpiresAt(entry: Partial<CachedLearningProfile> & { cachedAt: number }): number {
  return typeof entry.expiresAt === "number" && Number.isFinite(entry.expiresAt)
    ? entry.expiresAt
    : entry.cachedAt + DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS;
}

export class LearningProfileCache {
  private readonly store: KeyValueStore;
  private readonly key: string;
  private readonly accountScope: (() => string | null) | undefined;

  constructor(store: KeyValueStore, key: string = DEFAULT_KEY, options: LearningProfileCacheOptions = {}) {
    this.store = store;
    this.key = key;
    this.accountScope = options.accountScope;
  }

  private owner(): string | null | undefined {
    return this.accountScope ? (this.accountScope() ?? null) : undefined;
  }

  private static ownedBy(entry: { accountId?: string }, owner: string | null | undefined): boolean {
    if (owner === undefined) return true;
    return owner !== null && entry.accountId === owner;
  }

  private all(): Promise<CachedLearningProfile[]> {
    return readJson<CachedLearningProfile[]>(this.store, this.key, []);
  }

  /** Replace the cached snapshot for one learner (one entry per learner). */
  async put(
    entry: {
      learnerId: string;
      projection: LearningProfileProjection;
      expiresAt?: number | string | null;
      ttlMs?: number;
    },
    now: () => number = Date.now,
  ): Promise<void> {
    const owner = this.owner();
    const cachedAt = now();
    const expiresAt = resolveExpiry(cachedAt, entry.expiresAt, entry.ttlMs);
    const entries = await this.all();
    const next = entries.filter((e) => e.learnerId !== entry.learnerId && entryExpiresAt(e) > cachedAt);
    if (expiresAt > cachedAt) {
      next.push({
        learnerId: entry.learnerId,
        ...(owner ? { accountId: owner } : {}),
        projection: entry.projection,
        cachedAt,
        expiresAt,
      });
    }
    try {
      if (next.length === 0) await this.store.removeItem(this.key);
      else await writeJson(this.store, this.key, next);
    } catch {
      /* a failed write degrades to "no offline copy" — never crashes a render */
    }
  }

  /**
   * The last-cached non-expired snapshot for one learner (current account only),
   * or null on miss/expiry. Expired entries are automatically purged.
   */
  async get(learnerId: string, now: () => number = Date.now): Promise<CachedLearningProfile | null> {
    const owner = this.owner();
    const currentNow = now();
    const entries = await this.all();
    const live = entries.filter((e) => entryExpiresAt(e) > currentNow);
    if (live.length !== entries.length) {
      try {
        if (live.length === 0) await this.store.removeItem(this.key);
        else await writeJson(this.store, this.key, live);
      } catch {
        /* ignore purge write failure */
      }
    }
    const found = live.find((e) => e.learnerId === learnerId && LearningProfileCache.ownedBy(e, owner));
    if (!found) return null;
    return { ...found, expiresAt: entryExpiresAt(found) };
  }

  /** Drop one learner's cached snapshot (any 401/403, or a child switch). */
  async remove(learnerId: string): Promise<void> {
    const entries = await this.all();
    const next = entries.filter((e) => e.learnerId !== learnerId);
    if (next.length === entries.length) return;
    if (next.length === 0) await this.store.removeItem(this.key);
    else await writeJson(this.store, this.key, next);
  }

  /** Drop everything (sign-out / account switch / role switch hygiene). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.key);
  }
}
