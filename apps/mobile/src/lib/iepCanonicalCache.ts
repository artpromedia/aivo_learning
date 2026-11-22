/**
 * Durable last-read cache for the canonical IEP plane's read models.
 *
 * Offline law (design_handoff_iep_agent 08-acceptance-checklist.md
 * "Offline mobile is read-only, labeled with its data timestamp, and never
 * presents an agentic answer"): when a canonical fetch fails offline, the
 * screen falls back to the MOST RECENT successfully-read snapshot, rendered
 * read-only with the exact moment it was cached (`cachedAt`) — never a
 * silent re-fetch that could look fresh, never an interpolated/guessed
 * value, and never a route into the agent (a cached answer presented as a
 * live agent turn would be exactly the dishonest state this cache exists to
 * prevent).
 *
 * Pure + storage-injected — no React, no native imports, no path aliases —
 * so this is unit-tested under plain `node --test` the same way
 * src/lib/assessmentSubmitOutbox.ts is. The device adapter
 * (src/lib/secureStorage.ts, expo-secure-store) plugs in at the app layer.
 *
 * One entry per (learnerId, kind): a fresh successful read REPLACES the
 * prior snapshot for that key — this is a last-known-good cache, not a
 * history log.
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

/** Which canonical read model a cached entry holds. */
export type CanonicalSummaryKind = "learner_overview" | "family_overview";

export interface CachedCanonicalSummary<T = unknown> {
  learnerId: string;
  kind: CanonicalSummaryKind;
  /**
   * Opaque identity/authority scope (actor, tenant, role, learner, purpose)
   * the snapshot was read under. A read under any other scope is a miss, and
   * writing under a new scope drops every snapshot from other scopes.
   */
  scope?: string;
  /** The last successfully-fetched Result<T> payload, opaque to this cache. */
  payload: T;
  /** Device clock time this snapshot was cached — the ONLY timestamp the
   *  offline banner is allowed to show as "data as of". Never confused with
   *  a server-authoritative field (e.g. envelope.dataFreshAsOf) inside the
   *  payload itself, which describes when the SERVER computed the read, not
   *  when this device last reached it. */
  cachedAt: number;
  /** Epoch ms when this offline snapshot expires and must be purged (24h max or earlier server-provided expiry). */
  expiresAt: number;
}

const DEFAULT_KEY = "@aivo/iep-canonical-cache";

/** Maximum offline lifetime for a cached canonical IEP snapshot (24 hours). */
export const DEFAULT_IEP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Secure-store key for the mobile IEP create wizard draft (scope-stamped; purged on sign-out). */
export const IEP_CREATE_DRAFT_KEY = "aivo.iep.createDraft";

function resolveExpiry(
  cachedAt: number,
  explicit?: number | string | null,
  ttlMs: number = DEFAULT_IEP_CACHE_TTL_MS,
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

function entryExpiresAt(entry: Partial<CachedCanonicalSummary> & { cachedAt: number }): number {
  return typeof entry.expiresAt === "number" && Number.isFinite(entry.expiresAt)
    ? entry.expiresAt
    : entry.cachedAt + DEFAULT_IEP_CACHE_TTL_MS;
}

export class IepCanonicalCache {
  private readonly store: KeyValueStore;
  private readonly key: string;

  constructor(store: KeyValueStore, key: string = DEFAULT_KEY) {
    this.store = store;
    this.key = key;
  }

  private all(): Promise<CachedCanonicalSummary[]> {
    return readJson<CachedCanonicalSummary[]>(this.store, this.key, []);
  }

  /** Replace the cached snapshot for (learnerId, kind). `now` is injectable for deterministic tests. */
  async put<T>(
    entry: {
      learnerId: string;
      kind: CanonicalSummaryKind;
      payload: T;
      scope?: string;
      expiresAt?: number | string | null;
      ttlMs?: number;
    },
    now: () => number = Date.now,
  ): Promise<void> {
    const cachedAt = now();
    const expiresAt = resolveExpiry(cachedAt, entry.expiresAt, entry.ttlMs);
    const entries = await this.all();
    const next = entries.filter(
      (e) =>
        (e.scope ?? null) === (entry.scope ?? null) &&
        !(e.learnerId === entry.learnerId && e.kind === entry.kind) &&
        entryExpiresAt(e) > cachedAt,
    );
    if (expiresAt > cachedAt) {
      next.push({
        learnerId: entry.learnerId,
        kind: entry.kind,
        ...(entry.scope !== undefined ? { scope: entry.scope } : {}),
        payload: entry.payload,
        cachedAt,
        expiresAt,
      });
    }
    if (next.length === 0) await this.store.removeItem(this.key);
    else await writeJson(this.store, this.key, next);
  }

  /**
   * The last-cached non-expired snapshot for (learnerId, kind), or null on a
   * miss or expiry. Expired entries are automatically purged from storage so
   * stale protected IEP data never lingers on device.
   */
  async get<T>(
    learnerId: string,
    kind: CanonicalSummaryKind,
    scope?: string,
    now: () => number = Date.now,
  ): Promise<CachedCanonicalSummary<T> | null> {
    const currentNow = now();
    const entries = await this.all();
    const live = entries.filter((e) => entryExpiresAt(e) > currentNow);
    if (live.length !== entries.length) {
      if (live.length === 0) await this.store.removeItem(this.key);
      else await writeJson(this.store, this.key, live);
    }
    const found = live.find(
      (e) => e.learnerId === learnerId && e.kind === kind && (e.scope ?? null) === (scope ?? null),
    );
    if (!found) return null;
    return {
      ...(found as CachedCanonicalSummary<T>),
      expiresAt: entryExpiresAt(found),
    };
  }

  /** Drop one learner's cached snapshots (e.g. learner switch or revoked access). */
  async removeLearner(learnerId: string): Promise<void> {
    const entries = await this.all();
    const next = entries.filter((e) => e.learnerId !== learnerId);
    if (next.length === entries.length) return;
    if (next.length === 0) await this.store.removeItem(this.key);
    else await writeJson(this.store, this.key, next);
  }

  /** Drop everything (sign-out / role-switch / 403 hygiene — a cached IEP summary must not survive an authority change). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.key);
  }
}
