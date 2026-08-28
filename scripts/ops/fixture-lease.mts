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
  /** Another live owner holds it, or the record belongs to another tenant. */
  | { acquired: false; heldBy: LeaseRecord; reason: "held" | "cross-tenant"; detail: string };

export type ReleaseOutcome =
  | { released: true; reason: "released" }
  /**
   * `not-held` — nothing to release (already released, or never acquired): the
   *   caller's goal is satisfied, so this is an idempotent success.
   * `held-by-other` — another owner's record is there; we left it alone.
   * `contended` — we own it but every compare-and-set lost the race. This is a
   *   genuine FAILURE to release and must never be reported as "nothing to do":
   *   the lease is still out there and will hold the resource until it expires.
   */
  | { released: false; reason: "not-held" | "held-by-other" | "contended"; heldBy?: LeaseRecord };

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
  /** Atomic compare-and-set. MUST be all-or-nothing against concurrent callers. */
  compareAndSet(resource: string, expectedVersion: string | null, record: LeaseRecord | null): Promise<boolean>;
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
  /** Leases this manager currently believes it holds (for release + reporting). */
  private readonly held = new Map<string, LeaseRecord>();

  constructor(opts: LeaseManagerOptions) {
    this.store = opts.store;
    this.owner = opts.owner;
    this.tenantId = opts.tenantId;
    this.ttlMs = Math.max(1, opts.ttlMinutes) * 60_000;
    this.staleTakeover = opts.staleTakeover !== false;
    this.now = opts.now ?? (() => new Date());
    this.maxAttempts = opts.maxAttempts ?? 3;
  }

  /** Leases this manager holds, in acquisition order. */
  heldLeases(): LeaseRecord[] {
    return [...this.held.values()];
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

  /** Release every lease this manager holds; never throws (cleanup must not mask the real failure). */
  async releaseAll(): Promise<Array<{ resource: string; outcome: ReleaseOutcome }>> {
    const out: Array<{ resource: string; outcome: ReleaseOutcome }> = [];
    for (const resource of [...this.held.keys()]) {
      try {
        const outcome = await this.release(resource);
        // A contended release leaves the entry in `held` (it really is still
        // ours); drop it here so releaseAll cannot loop on the same resource.
        this.held.delete(resource);
        out.push({ resource, outcome });
      } catch (err) {
        this.held.delete(resource);
        out.push({
          resource,
          outcome: { released: false, reason: "contended" },
        });
      }
    }
    return out;
  }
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
    op: "read" | "cas",
    body: { resource: string; expectedVersion?: string | null; record?: LeaseRecord | null },
  ) => Promise<{ record?: LeaseRecord | null; version?: string | null; ok?: boolean }>,
): LeaseStore {
  return {
    async read(resource) {
      const res = await call("read", { resource });
      return { record: res.record ?? null, version: res.version ?? null };
    },
    async compareAndSet(resource, expectedVersion, record) {
      const res = await call("cas", { resource, expectedVersion, record });
      return res.ok === true;
    },
  };
}
