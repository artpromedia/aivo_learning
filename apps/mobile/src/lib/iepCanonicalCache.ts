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
}

const DEFAULT_KEY = "@aivo/iep-canonical-cache";

/** Secure-store key for the mobile IEP create wizard draft (scope-stamped; purged on sign-out). */
export const IEP_CREATE_DRAFT_KEY = "aivo.iep.createDraft";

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
    entry: { learnerId: string; kind: CanonicalSummaryKind; payload: T; scope?: string },
    now: () => number = Date.now,
  ): Promise<void> {
    const entries = await this.all();
    const next = entries.filter(
      (e) => (e.scope ?? null) === (entry.scope ?? null) && !(e.learnerId === entry.learnerId && e.kind === entry.kind),
    );
    next.push({ ...entry, cachedAt: now() });
    await writeJson(this.store, this.key, next);
  }

  /** The last-cached snapshot for (learnerId, kind), or null on a miss. Never expires on its own — staleness is surfaced honestly via `cachedAt`, not hidden by silently dropping old data. */
  async get<T>(learnerId: string, kind: CanonicalSummaryKind, scope?: string): Promise<CachedCanonicalSummary<T> | null> {
    const entries = await this.all();
    return (entries.find((e) => e.learnerId === learnerId && e.kind === kind && (e.scope ?? null) === (scope ?? null)) as CachedCanonicalSummary<T> | undefined) ?? null;
  }

  /** Drop everything (sign-out hygiene — a cached IEP summary must not survive a session switch on a shared device). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.key);
  }
}
