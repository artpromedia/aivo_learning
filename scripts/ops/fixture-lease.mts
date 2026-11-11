/**
 * fixture-lease.mts — exclusive, expiring ownership of the MUTABLE E2E fixture
 * identities (AIVO-DR-0021-C · mobile E2E fixture lifecycle).
 * =============================================================================
 * WHY THIS EXISTS
 *
 * Serializing the Android and iOS jobs prevented concurrent WRITES, but it
 * never reconverged the state between consumers: an Android flow that saved a
 * Pro subject left that selection behind, and the next lane inherited it. And
 * serialization does not survive sharding — parallel shards on the SAME
 * platform share one staging identity with nothing arbitrating between them.
 *
 * A lease fixes both: a lane acquires EXCLUSIVE ownership of a mutable
 * resource, reconverges it to the canonical state, runs, and releases. Two
 * lanes can never hold the same resource at the same time, however they are
 * scheduled.
 *
 * THE FIVE PROPERTIES (each proven by scripts/__tests__/fixture-lease.test.mjs):
 *
 *   1. UNIQUE OWNER      — `${repo}/${runId}/${attempt}#${lane}` plus a random
 *                          nonce, so a re-run, a re-attempt, and two shards of
 *                          one job are all distinct owners.
 *   2. EXPIRY            — every lease carries an absolute expiry; a lane that
 *                          dies never wedges the plane.
 *   3. ATOMIC ACQUISITION— acquisition goes through a single compare-and-set
 *                          on the store (`putIfAbsentOrPredicate`). There is no
 *                          read-then-write window: the store either accepts the
 *                          record against the exact version the caller read, or
 *                          rejects it and the caller loses the race.
 *   4. IDEMPOTENT RELEASE— releasing a lease you do not hold, or releasing
 *                          twice, succeeds and reports what it found. Release
 *                          NEVER removes another owner's live lease.
 *   5. STALE RECOVERY    — an EXPIRED lease is taken over by the next acquirer
 *                          (recorded as a takeover, never a silent overwrite).
 *
 * TENANT SAFETY: every lease record carries the tenant it was minted under, and
 * acquisition against a record from a DIFFERENT tenant is refused outright —
 * even when that record is expired. A staging tenant mix-up must fail loudly
 * rather than hand one tenant's fixture identity to another tenant's lane.
 *
 * The store is injected. `InMemoryLeaseStore` backs the unit tests,
 * `FileLeaseStore` backs local/self-hosted runs on a shared filesystem (its
 * atomicity is the kernel's: `open(..., O_CREAT|O_EXCL)` plus an atomic
 * rename), and `createRouteLeaseStore` speaks to the staging fixture-lease
 * route so hosted CI lanes arbitrate through the one store every runner shares.
 */
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

// ─────────────────────────────────────────────────────────────────────────────
// Records
// ─────────────────────────────────────────────────────────────────────────────

export interface LeaseRecord {
  /** Logical resource, e.g. `subjects:learner.alpha`. Never a raw identifier. */
  resource: string;
  /** `${repo}/${runId}/${attempt}#${lane}` — the lane that holds it. */
  owner: string;
  /** Random per-acquisition nonce: two acquisitions by one lane are still distinct. */
  leaseId: string;
  /** Tenant the lease was minted under. Cross-tenant acquisition is refused. */
  tenantId: string;
  acquiredAt: string; // ISO-8601
  expiresAt: string; // ISO-8601
}

export type LeaseOutcome =
  /** The lease is held by this caller (fresh, re-entrant, or a stale takeover). */
  | { acquired: true; lease: LeaseRecord; reason: "fresh" | "reentrant" | "stale-takeover" }
  /**
   * Another live owner holds it, or the record belongs to another tenant.
   *
   * `readers` (exclusive acquisition only): this caller now owns the
   * exclusive INTENT record — which already bars NEW readers — but live
   * SHARED holders from other lanes are still reading the resource, so the
   * caller must not mutate yet. Retry (a bounded wait) until they drain; a
   * caller that gives up releases the intent (releaseAll).
   */
  | { acquired: false; heldBy: LeaseRecord; reason: "held" | "cross-tenant" | "readers"; detail: string };

/**
 * SHARED (reader) leases — the other half of the lock (mobile E2E P06).
 *
 * WHY: exclusive leases alone only serialize WRITERS. Nightly 35815707186
 * showed the gap: android shard 2's language flows saved العربية to the
 * canonical parent's account while shard 3's deeplink-parent-curriculum-tab
 * — which leased nothing, being "read-only" — signed in as the same parent
 * and rendered the learner-detail tabs in Arabic (04:34:41–04:36:41, inside
 * language-settings-restart-later's 04:34:23–04:37:06 window). A lane that
 * CONSUMES state must participate in the lock too.
 *
 * Model (writer-priority readers/writer lock over the same single-record
 * compare-and-set store — no new server primitive):
 *   - a reader takes one of `readerSlots` slot records
 *     (`<resource>:r<i>`), then re-reads the exclusive record: a live writer
 *     of another lane there means the reader backs out of its slot;
 *   - a writer takes the exclusive record FIRST (the intent bars new
 *     readers), then may mutate only once no live slot of ANOTHER lane
 *     remains (`reason: "readers"` until then).
 * Both sides WRITE their own record before READING the other's, so however
 * two lanes interleave, at least one of them observes the other (the store
 * is linearizable per record: a single-statement compare-and-set). A lane's
 * own slot never blocks its own writer — the same shard reads first and
 * upgrades for its exclusive segment. Slots carry the same TTL / stale
 * takeover / tenant rules as exclusive records, so a dead reader cannot
 * wedge a writer past its expiry.
 */
export const DEFAULT_READER_SLOTS = 12;

/** The slot record key for reader `i` of `resource` (route-safe alphabet). */
export function readerSlotResource(resource: string, index: number): string {
  return `${resource}:r${index}`;
}

export type ReleaseOutcome =
  | { released: true; reason: "released" }
  /**
   * `not-held` — nothing to release (already released, or never acquired): the
   *   caller's goal is satisfied, so this is an idempotent success.
   * `held-by-other` — another owner's record is there; we left it alone.
   * `contended` — we own it but every compare-and-set lost the race. This is a
   *   genuine FAILURE to release and must never be reported as "nothing to do":
   *   the lease is still out there and will hold the resource until it expires.
   * `store-error` — the store itself failed (HTTP error, 429, network): the
   *   lease may still stand, exactly like `contended`, but for a different cause.
   */
  | { released: false; reason: "not-held" | "held-by-other" | "contended" | "store-error"; heldBy?: LeaseRecord; detail?: string };

/**
 * A versioned snapshot. `version` is opaque to the manager: it is whatever the
 * store needs to detect that the slot changed under it (a counter, an mtime, a
 * content hash, an ETag). `null` means the slot is empty.
 */
export interface LeaseSnapshot {
  record: LeaseRecord | null;
  version: string | null;
}

/**
 * The ONE primitive every store must provide atomically: write `record` only if
 * the slot is still at `expectedVersion` (with `null` meaning "still empty").
 * Returns false when the slot moved — the caller lost the race and must not
 * retry blindly.
 */
export interface LeaseStore {
  read(resource: string): Promise<LeaseSnapshot>;
  /**
   * OPTIONAL batch read: the snapshots of `resources`, in the same order. A
   * store that has it reads a writer's or reader's reader-slot set in one
   * round trip instead of `readerSlots` (the hosted route store: one request
   * instead of twelve, against family-svc's per-caller rate limit). It is a
   * READ only: every write stays one compare-and-set per record, and the
   * protocol's write-then-read ordering is unchanged.
   */
  readMany?(resources: string[]): Promise<LeaseSnapshot[]>;
  /** Atomic compare-and-set. MUST be all-or-nothing against concurrent callers. */
  compareAndSet(resource: string, expectedVersion: string | null, record: LeaseRecord | null): Promise<boolean>;
}

/** Read several records: one batch when the store supports it, else one by one (same result). */
export async function readSnapshots(store: LeaseStore, resources: string[]): Promise<LeaseSnapshot[]> {
  if (resources.length === 0) return [];
  if (store.readMany) {
    const snaps = await store.readMany(resources);
    if (!Array.isArray(snaps) || snaps.length !== resources.length) {
      throw new Error(`lease store readMany answered ${Array.isArray(snaps) ? snaps.length : "no"} snapshot(s) for ${resources.length} resource(s)`);
    }
    return snaps;
  }
  const out: LeaseSnapshot[] = [];
  for (const r of resources) out.push(await store.read(r));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixture families
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A fixture FAMILY is one parent account and everything converged under it
 * (learners, caregiver, teacher, therapist, invitations), in its own tenant.
 * Two lanes that use different families share no mutable staging state, so
 * they need not wait for each other: that is what lets the Android and iOS
 * device phases of one run overlap.
 *
 * The lease store is keyed by the logical resource name alone, and a record
 * minted under another tenant is refused even after it expires (TENANT
 * SAFETY above). A second family that used the same names would therefore be
 * refused by the first family's records forever. A named family gets its own
 * key space instead: every record it reads or writes is stored under
 * `<family>::<resource>`. Inside one family nothing changes (same exclusion,
 * same tenant refusal, same stale takeover); between families nothing is
 * shared. The unnamed family keeps the bare names, so an existing deployment
 * keeps the records it already has.
 *
 * The separator is two colons because the deployed lease route accepts only
 * `[A-Za-z0-9:._-]` (family-svc test-helpers LEASE_RESOURCE_RE), and no
 * logical resource name or reader-slot suffix (`:r<i>`) contains `::`. A
 * resource that did is refused here, so a scoped key can never collide with
 * a bare one or with another family's.
 */
export const FIXTURE_FAMILY_RE = /^[a-z][a-z0-9-]{0,15}$/;
export const FAMILY_SEPARATOR = "::";

/** The family named by the environment (FIXTURE_FAMILY), or null for the unnamed family. Throws on a malformed name. */
export function fixtureFamilyFromEnv(env: Record<string, string | undefined>): string | null {
  const raw = (env.FIXTURE_FAMILY ?? "").trim();
  if (!raw) return null;
  if (!FIXTURE_FAMILY_RE.test(raw)) {
    throw new Error("FIXTURE_FAMILY must be 1 to 16 characters of a-z, 0-9 and '-', starting with a letter");
  }
  return raw;
}

/** `store`, with every record of `family` kept under its own keys. A null family returns `store` unchanged. */
export function scopedLeaseStore(store: LeaseStore, family: string | null): LeaseStore {
  if (family === null) return store;
  if (!FIXTURE_FAMILY_RE.test(family)) throw new Error(`invalid fixture family "${family}"`);
  const prefix = `${family}${FAMILY_SEPARATOR}`;
  const key = (resource: string): string => {
    if (resource.includes(FAMILY_SEPARATOR)) throw new Error(`lease resource "${resource}" must not contain "${FAMILY_SEPARATOR}"`);
    return `${prefix}${resource}`;
  };
  // The manager compares and reports the LOGICAL name, so a record goes out
  // under the scoped name and comes back under the logical one.
  const outward = (record: LeaseRecord | null): LeaseRecord | null => (record ? { ...record, resource: key(record.resource) } : null);
  const inward = (snapshot: LeaseSnapshot): LeaseSnapshot => {
    const record = snapshot.record;
    if (!record) return snapshot;
    if (!record.resource.startsWith(prefix)) {
      throw new Error(`lease store returned a record outside fixture family "${family}"`);
    }
    return { ...snapshot, record: { ...record, resource: record.resource.slice(prefix.length) } };
  };
  const scoped: LeaseStore = {
    read: async (resource) => inward(await store.read(key(resource))),
    compareAndSet: (resource, expectedVersion, record) => store.compareAndSet(key(resource), expectedVersion, outward(record)),
  };
  if (store.readMany) {
    const readMany = store.readMany.bind(store);
    scoped.readMany = async (resources) => (await readMany(resources.map(key))).map(inward);
  }
  return scoped;
}

// ─────────────────────────────────────────────────────────────────────────────
// Owner identity
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A lane-unique owner string. The lane label distinguishes shards of one job
 * (`android-shard2`) and platforms of one run (`ios-preflight`); the run id and
 * attempt distinguish runs and re-attempts; `local:<user>` covers operators.
 * Contains no address, token, or identifier — it is safe in a manifest.
 */
export function leaseOwner(lane: string, env: Record<string, string | undefined>): string {
  const laneLabel = sanitizeLane(lane);
  if (env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID) {
    return `${env.GITHUB_REPOSITORY}/${env.GITHUB_RUN_ID}/${env.GITHUB_RUN_ATTEMPT ?? "1"}#${laneLabel}`;
  }
  const who = (env.USER ?? env.USERNAME ?? "operator").toLowerCase().replace(/[^a-z0-9-]/g, "-");
  return `local:${who}#${laneLabel}`;
}

/** Lane labels are manifest-visible: keep them to a short, safe alphabet. */
export function sanitizeLane(lane: string): string {
  const cleaned = (lane || "lane").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/-+/g, "-");
  return (cleaned.replace(/^-|-$/g, "") || "lane").slice(0, 64);
}

// ─────────────────────────────────────────────────────────────────────────────
// The manager
// ─────────────────────────────────────────────────────────────────────────────

export interface LeaseManagerOptions {
  store: LeaseStore;
  owner: string;
  tenantId: string;
  ttlMinutes: number;
  /** Whether an EXPIRED lease may be taken over (required-state `mutableLeases.staleTakeover`). */
  staleTakeover?: boolean;
  now?: () => Date;
  /** Retries for a lost compare-and-set race (the winner is never disturbed). */
  maxAttempts?: number;
  /** Reader slots per resource (shared leases); DEFAULT_READER_SLOTS when absent. */
  readerSlots?: number;
}

export function isExpired(record: LeaseRecord, now: Date): boolean {
  const at = Date.parse(record.expiresAt);
  return !Number.isFinite(at) || at <= now.getTime();
}

export class FixtureLeaseManager {
  private readonly store: LeaseStore;
  private readonly owner: string;
  private readonly tenantId: string;
  private readonly ttlMs: number;
  private readonly staleTakeover: boolean;
  private readonly now: () => Date;
  private readonly maxAttempts: number;
  private readonly readerSlots: number;
  /** Leases this manager currently believes it holds (for release + reporting). */
  private readonly held = new Map<string, LeaseRecord>();
  /** SHARED leases: logical resource → the slot record this manager holds. */
  private readonly heldShared = new Map<string, LeaseRecord>();

  constructor(opts: LeaseManagerOptions) {
    this.store = opts.store;
    this.owner = opts.owner;
    this.tenantId = opts.tenantId;
    this.ttlMs = Math.max(1, opts.ttlMinutes) * 60_000;
    this.staleTakeover = opts.staleTakeover !== false;
    this.now = opts.now ?? (() => new Date());
    this.maxAttempts = opts.maxAttempts ?? 3;
    this.readerSlots = Math.max(1, Math.floor(opts.readerSlots ?? DEFAULT_READER_SLOTS));
  }

  /** Leases this manager holds, in acquisition order. */
  heldLeases(): LeaseRecord[] {
    return [...this.held.values()];
  }

  /** Shared (reader) leases this manager holds, keyed by the LOGICAL resource. */
  heldSharedLeases(): Array<{ resource: string; slot: LeaseRecord }> {
    return [...this.heldShared.entries()].map(([resource, slot]) => ({ resource, slot }));
  }

  /** True when `record` is a live lease of ANOTHER lane (expired records never block). */
  private liveForeign(record: LeaseRecord | null, now: Date): boolean {
    return !!record && record.owner !== this.owner && !isExpired(record, now);
  }

  private newRecord(resource: string, now: Date): LeaseRecord {
    return {
      resource,
      owner: this.owner,
      leaseId: randomUUID(),
      tenantId: this.tenantId,
      acquiredAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.ttlMs).toISOString(),
    };
  }

  /**
   * Live reader slots of `resource` held by OTHER lanes. A slot minted under
   * another tenant counts as occupied: it is never ours to judge or take.
   */
  private slotResources(resource: string): string[] {
    return Array.from({ length: this.readerSlots }, (_, i) => readerSlotResource(resource, i));
  }

  private async foreignReaders(resource: string): Promise<LeaseRecord[]> {
    const now = this.now();
    const snaps = await readSnapshots(this.store, this.slotResources(resource));
    return snaps.map((s) => s.record).filter((record): record is LeaseRecord => this.liveForeign(record, now));
  }

  /**
   * Acquire `resource` exclusively. Atomic by construction: the decision and
   * the write are one compare-and-set against the exact version read, so of two
   * lanes racing for a free (or newly stale) resource, exactly one wins.
   *
   * Re-entrant for the same owner: re-acquiring extends the expiry rather than
   * failing, so an interrupted run can repair itself without dropping its own
   * lease.
   */
  async acquire(resource: string): Promise<LeaseOutcome> {
    let last: LeaseOutcome | null = null;
    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      const now = this.now();
      const snapshot = await this.store.read(resource);
      const current = snapshot.record;

      if (current) {
        // Cross-tenant refusal comes BEFORE the expiry check: a record minted
        // under another tenant is never ours to take over, stale or not.
        if (current.tenantId && this.tenantId && current.tenantId !== this.tenantId) {
          return {
            acquired: false,
            heldBy: current,
            reason: "cross-tenant",
            detail:
              `lease "${resource}" was minted under a DIFFERENT tenant (${short(current.tenantId)} ≠ ${short(this.tenantId)}) — ` +
              "refusing to take it over: a fixture identity must never cross a tenant boundary",
          };
        }
        const expired = isExpired(current, now);
        if (!expired && current.owner !== this.owner) {
          return {
            acquired: false,
            heldBy: current,
            reason: "held",
            detail: `lease "${resource}" is held by ${current.owner} until ${current.expiresAt}`,
          };
        }
        if (expired && !this.staleTakeover && current.owner !== this.owner) {
          return {
            acquired: false,
            heldBy: current,
            reason: "held",
            detail: `lease "${resource}" expired at ${current.expiresAt} but staleTakeover is disabled in required-state.yaml`,
          };
        }
      }

      const reason: "fresh" | "reentrant" | "stale-takeover" = !current
        ? "fresh"
        : current.owner === this.owner && !isExpired(current, now)
          ? "reentrant"
          : "stale-takeover";
      const record: LeaseRecord = {
        resource,
        owner: this.owner,
        // A takeover or renewal always mints a NEW leaseId: the previous holder's
        // id can never be mistaken for the live one in a manifest or an audit line.
        leaseId: randomUUID(),
        tenantId: this.tenantId,
        acquiredAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + this.ttlMs).toISOString(),
      };
      const won = await this.store.compareAndSet(resource, snapshot.version, record);
      if (won) {
        this.held.set(resource, record);
        // Writer priority: the exclusive record now bars NEW readers, but a
        // reader that got in first is still consuming the resource. Mutation
        // must wait until every OTHER lane's reader slot is gone or expired
        // (this lane's own slot is compatible — the upgrade case).
        const readers = await this.foreignReaders(resource);
        if (readers.length > 0) {
          return {
            acquired: false,
            heldBy: readers[0],
            reason: "readers",
            detail:
              `lease "${resource}": ${readers.length} live reader(s) of another lane still consume it ` +
              `(e.g. ${readers[0].owner} until ${readers[0].expiresAt}) — the exclusive intent is recorded, ` +
              "so no new reader can enter; waiting for these to drain",
          };
        }
        return { acquired: true, lease: record, reason };
      }
      // Lost the race — someone wrote between our read and our write. Re-read
      // and decide again; we never overwrite a winner.
      last = {
        acquired: false,
        heldBy: (await this.store.read(resource)).record ?? record,
        reason: "held",
        detail: `lease "${resource}" was taken by a concurrent acquirer (compare-and-set rejected)`,
      };
    }
    return (
      last ?? {
        acquired: false,
        heldBy: {
          resource,
          owner: "unknown",
          leaseId: "",
          tenantId: this.tenantId,
          acquiredAt: this.now().toISOString(),
          expiresAt: this.now().toISOString(),
        },
        reason: "held",
        detail: `lease "${resource}" could not be acquired after ${this.maxAttempts} attempt(s)`,
      }
    );
  }

  /**
   * Release `resource`. IDEMPOTENT: releasing an empty slot, or releasing twice,
   * reports `not-held` and succeeds from the caller's point of view. A lease
   * held by ANOTHER live owner is left strictly alone.
   */
  async release(resource: string): Promise<ReleaseOutcome> {
    let last: LeaseRecord | null = null;
    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      const snapshot = await this.store.read(resource);
      const current = snapshot.record;
      if (!current) {
        this.held.delete(resource);
        return { released: false, reason: "not-held" };
      }
      if (current.owner !== this.owner) {
        // Another owner's EXPIRED record is not ours to delete either — the next
        // acquirer takes it over atomically, which keeps the audit trail intact.
        this.held.delete(resource);
        return { released: false, reason: "held-by-other", heldBy: current };
      }
      last = current;
      if (await this.store.compareAndSet(resource, snapshot.version, null)) {
        this.held.delete(resource);
        return { released: true, reason: "released" };
      }
      // Lost the compare-and-set: the record moved under us. Re-read and retry.
    }
    // Every attempt lost. The lease is still OURS and still out there — say so,
    // rather than reporting the "nothing to release" success that would let a
    // cleanup step claim it tidied up when it did not. `held` keeps the entry so
    // releaseAll and the manifest still name it.
    return { released: false, reason: "contended", ...(last ? { heldBy: last } : {}) };
  }

  /**
   * Acquire `resource` SHARED — a reader's participation in the lock.
   *
   * Many lanes may read at once; none may while another lane holds (or is
   * waiting to take) the exclusive record. Re-entrant for the same owner
   * (the expiry is extended). Refusals:
   *   `held`         — a live writer of another lane holds or awaits the
   *                    exclusive record, or every reader slot is occupied;
   *   `cross-tenant` — the exclusive record was minted under another tenant.
   * A reader that loses to a writer that arrived between its slot write and
   * its re-check backs its slot out before returning, so it never keeps a
   * slot the writer would then wait on.
   */
  async acquireShared(resource: string): Promise<LeaseOutcome> {
    const writerCheck = async (): Promise<LeaseOutcome | null> => {
      const now = this.now();
      const { record } = await this.store.read(resource);
      if (!record) return null;
      if (record.tenantId && this.tenantId && record.tenantId !== this.tenantId) {
        return {
          acquired: false,
          heldBy: record,
          reason: "cross-tenant",
          detail:
            `lease "${resource}" was minted under a DIFFERENT tenant (${short(record.tenantId)} ≠ ${short(this.tenantId)}) — ` +
            "refusing to read under it: a fixture identity must never cross a tenant boundary",
        };
      }
      if (this.liveForeign(record, now)) {
        return {
          acquired: false,
          heldBy: record,
          reason: "held",
          detail: `lease "${resource}" is held EXCLUSIVELY by ${record.owner} until ${record.expiresAt} — a writer is (or is about to be) mutating it`,
        };
      }
      return null;
    };

    // 1. A live writer of another lane refuses the read outright.
    const early = await writerCheck();
    if (early) return early;

    // 2. Claim a slot: our own live slot (re-entrant) first, else the first
    //    free or expired one. Every write is a compare-and-set against the
    //    exact version read.
    let claimed: { slotResource: string; record: LeaseRecord; reason: "fresh" | "reentrant" | "stale-takeover" } | null = null;
    let occupiedBy: LeaseRecord | null = null;
    for (let pass = 0; pass < this.maxAttempts && !claimed; pass++) {
      const now = this.now();
      const slotResources = this.slotResources(resource);
      const snaps = (await readSnapshots(this.store, slotResources)).map((snap, i) => ({
        slotResource: slotResources[i],
        record: snap.record,
        version: snap.version,
      }));
      const mine = snaps.find((s) => s.record && s.record.owner === this.owner);
      const ordered = mine ? [mine] : snaps;
      for (const s of ordered) {
        const rec = s.record;
        let reason: "fresh" | "reentrant" | "stale-takeover";
        if (!rec) reason = "fresh";
        else if (rec.owner === this.owner) reason = isExpired(rec, now) ? "stale-takeover" : "reentrant";
        else if (rec.tenantId && this.tenantId && rec.tenantId !== this.tenantId) {
          occupiedBy = occupiedBy ?? rec; // another tenant's slot: never ours
          continue;
        } else if (!isExpired(rec, now)) {
          occupiedBy = occupiedBy ?? rec;
          continue;
        } else if (!this.staleTakeover) {
          occupiedBy = occupiedBy ?? rec;
          continue;
        } else reason = "stale-takeover";
        const record = this.newRecord(s.slotResource, now);
        if (await this.store.compareAndSet(s.slotResource, s.version, record)) {
          claimed = { slotResource: s.slotResource, record, reason };
          break;
        }
        // Lost this slot to a concurrent reader — try the next one.
      }
    }
    if (!claimed) {
      const heldBy = occupiedBy ?? this.newRecord(readerSlotResource(resource, 0), this.now());
      return {
        acquired: false,
        heldBy,
        reason: "held",
        detail: `lease "${resource}": all ${this.readerSlots} reader slot(s) are occupied by live lanes — retry when one drains`,
      };
    }

    // The slot is written: record it NOW, so a store failure in the re-check
    // below still leaves releaseAll() knowing about it (a slot nobody tracks
    // refuses every writer of the resource until its TTL expires).
    this.heldShared.set(resource, claimed.record);

    // 3. Re-check the writer AFTER our slot is visible: a writer that took the
    //    exclusive record in between will see our slot and wait; we must see
    //    it and back out, or both would proceed. A throw here propagates with
    //    the slot still tracked for release.
    const late = await writerCheck();
    if (late) {
      const snap = await this.store.read(claimed.slotResource);
      if (snap.record && snap.record.leaseId === claimed.record.leaseId) {
        await this.store.compareAndSet(claimed.slotResource, snap.version, null);
      }
      this.heldShared.delete(resource);
      return late;
    }
    return { acquired: true, lease: claimed.record, reason: claimed.reason };
  }

  /**
   * Release this lane's SHARED lease on `resource` (every slot it owns there).
   * Idempotent like `release`: nothing held → `not-held`; another lane's
   * slots are never touched.
   */
  async releaseShared(resource: string): Promise<ReleaseOutcome> {
    let released = false;
    let contended = false;
    // One batch read of every slot; only a slot that is OURS is then touched
    // (and re-read on its own after a lost compare-and-set).
    const slotResources = this.slotResources(resource);
    const initial = await readSnapshots(this.store, slotResources);
    for (let i = 0; i < slotResources.length; i++) {
      const slotResource = slotResources[i];
      let done = false;
      for (let attempt = 0; attempt < this.maxAttempts && !done; attempt++) {
        const snap = attempt === 0 ? initial[i] : await this.store.read(slotResource);
        if (!snap.record || snap.record.owner !== this.owner) {
          done = true;
          break;
        }
        if (await this.store.compareAndSet(slotResource, snap.version, null)) {
          released = true;
          done = true;
        }
      }
      if (!done) contended = true;
    }
    this.heldShared.delete(resource);
    if (contended) return { released: false, reason: "contended" };
    return released ? { released: true, reason: "released" } : { released: false, reason: "not-held" };
  }

  /** Release every lease this manager holds; never throws (cleanup must not mask the real failure). */
  async releaseAll(): Promise<Array<{ resource: string; outcome: ReleaseOutcome; mode: "exclusive" | "shared" }>> {
    const out: Array<{ resource: string; outcome: ReleaseOutcome; mode: "exclusive" | "shared" }> = [];
    for (const resource of [...this.heldShared.keys()]) {
      try {
        out.push({ resource, mode: "shared", outcome: await this.releaseShared(resource) });
      } catch (err) {
        this.heldShared.delete(resource);
        out.push({ resource, mode: "shared", outcome: { released: false, reason: "store-error", detail: errorText(err) } });
      }
    }
    for (const resource of [...this.held.keys()]) {
      try {
        const outcome = await this.release(resource);
        // A contended release leaves the entry in `held` (it really is still
        // ours); drop it here so releaseAll cannot loop on the same resource.
        this.held.delete(resource);
        out.push({ resource, mode: "exclusive", outcome });
      } catch (err) {
        this.held.delete(resource);
        out.push({
          resource,
          mode: "exclusive",
          outcome: { released: false, reason: "store-error", detail: errorText(err) },
        });
      }
    }
    return out;
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function short(id: string): string {
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}

// ─────────────────────────────────────────────────────────────────────────────
// Stores
// ─────────────────────────────────────────────────────────────────────────────

/** Process-local store. Atomic because a JS turn is: the tests race real promises against it. */
export class InMemoryLeaseStore implements LeaseStore {
  private readonly slots = new Map<string, { record: LeaseRecord; version: string }>();
  private counter = 0;

  async read(resource: string): Promise<LeaseSnapshot> {
    const slot = this.slots.get(resource);
    return slot ? { record: { ...slot.record }, version: slot.version } : { record: null, version: null };
  }

  async compareAndSet(resource: string, expectedVersion: string | null, record: LeaseRecord | null): Promise<boolean> {
    const slot = this.slots.get(resource);
    const actual = slot?.version ?? null;
    if (actual !== expectedVersion) return false;
    if (record === null) this.slots.delete(resource);
    else this.slots.set(resource, { record: { ...record }, version: `v${++this.counter}` });
    return true;
  }
}

/**
 * Filesystem store for local and self-hosted runs that share a directory.
 * Atomicity is the kernel's:
 *   - claiming an EMPTY slot uses `open(O_CREAT|O_EXCL)`, which exactly one
 *     racer can win,
 *   - replacing an existing record writes a temp file and `rename()`s it into
 *     place, which is atomic within a filesystem,
 *   - the version is the content hash, so a replace whose content moved under
 *     the caller is rejected.
 */
export class FileLeaseStore implements LeaseStore {
  /**
   * A lock held longer than this is assumed abandoned by a dead process. It is
   * deliberately far shorter than any lease TTL: the lock covers one compare
   * and one rename, never the lease itself.
   */
  static readonly LOCK_STALE_MS = 30_000;

  private readonly dir: string;

  // Declared explicitly (not as a constructor parameter property): the whole
  // fixture toolchain runs under node's strip-only type stripping, which has
  // no way to synthesize the assignment a parameter property implies.
  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
  }

  private file(resource: string): string {
    // Resource names carry a colon (`subjects:learner.alpha`) — hash to keep the
    // filename portable, and keep the readable prefix for a human debugging it.
    const safe = resource.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 48);
    const digest = createHash("sha256").update(resource).digest("hex").slice(0, 12);
    return path.join(this.dir, `${safe}.${digest}.lease.json`);
  }

  async read(resource: string): Promise<LeaseSnapshot> {
    try {
      const raw = readFileSync(this.file(resource), "utf8");
      return { record: JSON.parse(raw) as LeaseRecord, version: versionOf(raw) };
    } catch {
      return { record: null, version: null };
    }
  }

  /**
   * Run `critical` while holding an exclusive lock on `file`, or return `null`
   * when the lock cannot be taken.
   *
   * Two properties make this a real mutex, and BOTH are load-bearing:
   *   - `open(O_CREAT|O_EXCL)` is atomic across PROCESSES: exactly one racer
   *     creates the lock file.
   *   - `critical` is SYNCHRONOUS, so within one process no other JS turn can
   *     interleave between its read and its rename. An earlier version did the
   *     read/compare/rename across `await`s, which let two racers both observe
   *     the same version and both rename — two lanes each believing they held
   *     the lease. Do not make this async.
   *
   * A lock whose file is older than LOCK_STALE_MS is assumed to belong to a
   * process that died holding it and is broken exactly once, so a crash cannot
   * wedge the resource any longer than a dead LEASE does.
   */
  private withLock<T>(file: string, critical: () => T): T | null {
    const lock = `${file}.lock`;
    for (let attempt = 0; attempt < 2; attempt++) {
      let fd: number;
      try {
        fd = openSync(lock, "wx", 0o600);
      } catch {
        let age = 0;
        try {
          age = Date.now() - statSync(lock).mtimeMs;
        } catch {
          continue; // the holder released between our open and our stat — retry
        }
        if (attempt === 0 && age > FileLeaseStore.LOCK_STALE_MS) {
          try {
            rmSync(lock, { force: true });
          } catch {
            /* someone else broke it first — fine, retry */
          }
          continue;
        }
        return null; // a live holder owns the lock: we lost this race
      }
      try {
        closeSync(fd);
        return critical();
      } finally {
        try {
          rmSync(lock, { force: true });
        } catch {
          /* best effort — a leftover lock goes stale and is broken above */
        }
      }
    }
    return null;
  }

  /** Synchronous twin of `read`, for use inside the lock's critical section. */
  private readSync(resource: string): LeaseSnapshot {
    try {
      const raw = readFileSync(this.file(resource), "utf8");
      return { record: JSON.parse(raw) as LeaseRecord, version: versionOf(raw) };
    } catch {
      return { record: null, version: null };
    }
  }

  async compareAndSet(resource: string, expectedVersion: string | null, record: LeaseRecord | null): Promise<boolean> {
    const file = this.file(resource);

    // Claiming a FREE slot needs no lock: O_EXCL is itself the compare-and-set,
    // and it is the cheapest correct path for the common case.
    if (record !== null && expectedVersion === null) {
      try {
        const fd = openSync(file, "wx", 0o600);
        try {
          writeFileSync(fd, `${JSON.stringify(record, null, 2)}\n`);
        } finally {
          closeSync(fd);
        }
        return true;
      } catch {
        return false;
      }
    }

    // Every other path REPLACES or REMOVES an existing record, so it must
    // compare and write as one indivisible step.
    const won = this.withLock(file, () => {
      const current = this.readSync(resource);
      if (current.version !== expectedVersion) return false;
      if (record === null) {
        try {
          rmSync(file);
        } catch {
          /* already gone — the slot is empty either way */
        }
        return true;
      }
      const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
      renameSync(tmp, file);
      return true;
    });
    // A lock we could not take means another racer is mid-write: we lost.
    return won === true;
  }
}

function versionOf(serialized: string): string {
  return createHash("sha256").update(serialized).digest("hex").slice(0, 16);
}

/**
 * The store hosted CI uses: the staging fixture-lease route
 * (`family-svc POST /api/__test__/fixture-lease`), which performs the
 * compare-and-set inside ONE database statement, so runners on different
 * machines still arbitrate through a single authority. `call` is injected so
 * the controller CLI owns the HTTP/auth details and the tests own neither.
 */
export function createRouteLeaseStore(
  call: (
    op: "read" | "read-many" | "cas",
    body: { resource?: string; resources?: string[]; expectedVersion?: string | null; record?: LeaseRecord | null },
  ) => Promise<{
    record?: LeaseRecord | null;
    version?: string | null;
    ok?: boolean;
    snapshots?: Array<{ resource?: string; record?: LeaseRecord | null; version?: string | null }>;
  }>,
): LeaseStore {
  // `read-many` is newer than the route: a deployment without it answers 422
  // for the unknown op. Then this store falls back to one read per record, for
  // the rest of the invocation (the same result, just more requests).
  let batch: "unknown" | "supported" | "unsupported" = "unknown";
  const readOne = async (resource: string): Promise<LeaseSnapshot> => {
    const res = await call("read", { resource });
    return { record: res.record ?? null, version: res.version ?? null };
  };
  return {
    read: readOne,
    async readMany(resources) {
      if (batch !== "unsupported") {
        let res: Awaited<ReturnType<typeof call>> | null = null;
        try {
          res = await call("read-many", { resources });
        } catch (err) {
          if (!/HTTP 422\b/.test(errorText(err))) throw err;
          // Only an op that NEVER worked is given up for the invocation; after
          // a success, a 422 is one older replica mid-rollout: fall back for
          // this call and keep batching.
          if (batch === "unknown") batch = "unsupported";
        }
        if (res) {
          const snaps = res.snapshots;
          if (!Array.isArray(snaps) || snaps.length !== resources.length || snaps.some((s, i) => s?.resource !== resources[i])) {
            throw new Error("fixture-lease read-many answered snapshots that do not match the requested resources");
          }
          batch = "supported";
          return snaps.map((s) => ({ record: s.record ?? null, version: s.version ?? null }));
        }
      }
      const out: LeaseSnapshot[] = [];
      for (const r of resources) out.push(await readOne(r));
      return out;
    },
    async compareAndSet(resource, expectedVersion, record) {
      const res = await call("cas", { resource, expectedVersion, record });
      return res.ok === true;
    },
  };
}
