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
}

export interface LearningProfileCacheOptions {
  accountScope?: () => string | null;
}

const DEFAULT_KEY = "@aivo/learning-profile-cache";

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
    entry: { learnerId: string; projection: LearningProfileProjection },
    now: () => number = Date.now,
  ): Promise<void> {
    const owner = this.owner();
    const entries = await this.all();
    const next = entries.filter((e) => e.learnerId !== entry.learnerId);
    next.push({
      learnerId: entry.learnerId,
      ...(owner ? { accountId: owner } : {}),
      projection: entry.projection,
      cachedAt: now(),
    });
    try {
      await writeJson(this.store, this.key, next);
    } catch {
      /* a failed write degrades to "no offline copy" — never crashes a render */
    }
  }

  /** The last-cached snapshot for one learner (current account only), or null. */
  async get(learnerId: string): Promise<CachedLearningProfile | null> {
    const owner = this.owner();
    const entries = await this.all();
    return entries.find((e) => e.learnerId === learnerId && LearningProfileCache.ownedBy(e, owner)) ?? null;
  }

  /** Drop one learner's cached snapshot (any 401/403, or a child switch). */
  async remove(learnerId: string): Promise<void> {
    const entries = await this.all();
    const next = entries.filter((e) => e.learnerId !== learnerId);
    if (next.length !== entries.length) await writeJson(this.store, this.key, next);
  }

  /** Drop everything (sign-out / account switch hygiene). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.key);
  }
}
