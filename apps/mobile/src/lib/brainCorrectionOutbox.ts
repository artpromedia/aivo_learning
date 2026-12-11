/**
 * Durable queue for brain-profile corrections submitted while the device is
 * offline (Virtual Brain Control Center, design AIVO-TR-004).
 *
 * Same construction as the sibling AssessmentSubmitOutbox: the shared
 * OfflineOutbox (apps/web/src/lib/offline/offlineOutbox.ts) has a CLOSED
 * OutboxKind union owned by the web workspace — "brain.correction" is not a
 * member — so corrections get their own small, purpose-built durable queue
 * over the SAME secureKeyValueStore adapter (see src/lib/offline.ts for the
 * composition).
 *
 * Semantics:
 *  - Durable      — persists through the injected KeyValueStore (SecureStore
 *                   on device), so a queued correction survives app kills.
 *  - Idempotent   — one entry per learner+fieldPath; re-queueing the same
 *                   field refreshes the values instead of stacking duplicate
 *                   review requests for one field.
 *  - Honest       — a queued correction is only ever shown as DEVICE-PENDING
 *                   ("will sync"); it never counts as under review (the
 *                   server has not seen it) and NEVER as the new value —
 *                   corrections are review requests, not edits.
 *  - Self-healing — transient failures (offline, 5xx, 408, 429) stay queued
 *                   for the next flush; permanent 4xx responses dead-letter
 *                   after maxAttempts so one poison entry can't wedge the
 *                   queue.
 *  - Owner-scoped — P04: with an `accountScope`, every entry records the
 *                   account that queued it; pending reads and flushes see ONLY
 *                   the current account's entries (nothing while signed out),
 *                   so a correction one account queued is never shown to, or
 *                   replayed under the bearer token of, another account on the
 *                   same device (the iOS Keychain outlives sign-out, reinstall
 *                   and Maestro clearState).
 *  - Kept across sign-out — "will sync" is a promise: sign-out
 *                   (purgeForSignOut) keeps an account's UNDELIVERED entries
 *                   (encrypted at rest in SecureStore, owner-scoped) and they
 *                   are sent when that account signs in again; only entries no
 *                   account owns and the account's dead letters (permanently
 *                   refused, never re-sent) are dropped.
 *
 * Pure + storage-injected: no React, no native imports, no path aliases — the
 * KeyValueStore interface is structurally identical to the shared one in
 * apps/web/src/lib/offline/storage.ts, so the device adapter plugs straight
 * in and the class is unit-tested under plain `node --test`.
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
    return fallback; // corrupt offline state degrades, never crashes
  }
}

async function writeJson<T>(store: KeyValueStore, key: string, value: T): Promise<void> {
  await store.setItem(key, JSON.stringify(value));
}

export interface QueuedBrainCorrection {
  /** The learner whose profile the correction addresses. */
  learnerId: string;
  /** Older queue records predate revision checks. Preserve the reviewed version when known. */
  brainProfileId?: string;
  profileRevision?: number;
  /** P04: the signed-in account that queued it (device-local; never sent). */
  accountId?: string;
  /** Dotted correctable field path (closed list — see brainProfileControl). */
  fieldPath: string;
  correctedValue: string;
  /** The value the parent saw, so review keeps the before→after pair. */
  originalValue?: string;
  note?: string;
  queuedAt: number;
  attempts: number;
}

export interface BrainCorrectionDeadLetter extends QueuedBrainCorrection {
  error: string;
  deadLetteredAt: number;
}

export interface BrainCorrectionFlushDeps {
  fetchFn: typeof fetch;
  /** Absolute API origin (apiUrl("")). */
  apiBase: string;
  /** Optional Authorization header value ("Bearer <token>"). */
  authHeader?: string;
  now?: () => number;
  /** Attempts before a permanent 4xx entry is dead-lettered. Default 5. */
  maxAttempts?: number;
  /**
   * P04: the account whose credential `authHeader` is. When given (or when
   * the outbox has an `accountScope`), ONLY that account's entries are sent;
   * every other entry is kept untouched. null (signed out) sends nothing.
   */
  accountId?: string | null;
}

export interface BrainCorrectionOutboxOptions {
  /** P04: the signed-in account (see "Owner-scoped" above). */
  accountScope?: () => string | null;
}

export interface BrainCorrectionFlushResult {
  sent: number;
  kept: number;
  deadLettered: number;
}

const DEFAULT_QUEUE_KEY = "@aivo/brain-correction-outbox";
const DEFAULT_DLQ_KEY = "@aivo/brain-correction-outbox_dlq";
const DEFAULT_MAX_ATTEMPTS = 5;

/** A 4xx other than 408 (timeout) / 429 (rate-limited) is a permanent client error. */
function isPermanentClientError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export class BrainCorrectionOutbox {
  // Explicit fields (no TS parameter properties) so the module loads under
  // `node --experimental-strip-types` in the test runner.
  private readonly store: KeyValueStore;
  private readonly queueKey: string;
  private readonly dlqKey: string;
  private readonly accountScope: (() => string | null) | undefined;

  constructor(
    store: KeyValueStore,
    queueKey: string = DEFAULT_QUEUE_KEY,
    dlqKey: string = DEFAULT_DLQ_KEY,
    options: BrainCorrectionOutboxOptions = {},
  ) {
    this.store = store;
    this.queueKey = queueKey;
    this.dlqKey = dlqKey;
    this.accountScope = options.accountScope;
  }

  /** The current owner under scoping (null = signed out); undefined when unscoped. */
  private owner(): string | null | undefined {
    return this.accountScope ? (this.accountScope() ?? null) : undefined;
  }

  /** Does `entry` belong to `owner`? Unscoped (undefined) sees everything. */
  private static ownedBy(entry: { accountId?: string }, owner: string | null | undefined): boolean {
    if (owner === undefined) return true;
    return owner !== null && entry.accountId === owner;
  }

  /**
   * Queue a correction for later delivery. Idempotent per learner+fieldPath:
   * re-queueing the same field refreshes the corrected value/note but never
   * creates a second entry (one pending review request per field).
   */
  async enqueue(input: {
    learnerId: string;
    brainProfileId?: string;
    profileRevision?: number;
    fieldPath: string;
    correctedValue: string;
    originalValue?: string;
    note?: string;
  }): Promise<QueuedBrainCorrection> {
    const owner = this.owner();
    const queue = await this.list();
    const existing = queue.find(
      (q) =>
        q.learnerId === input.learnerId &&
        q.fieldPath === input.fieldPath &&
        (owner === undefined || (q.accountId ?? null) === owner),
    );
    if (existing) {
      if (input.brainProfileId !== existing.brainProfileId || input.profileRevision !== existing.profileRevision) {
        existing.brainProfileId = input.brainProfileId;
        existing.profileRevision = input.profileRevision;
        existing.attempts = 0;
        existing.queuedAt = Date.now();
        delete existing.originalValue;
        delete existing.note;
      }
      existing.correctedValue = input.correctedValue;
      if (input.originalValue) existing.originalValue = input.originalValue;
      if (input.note) existing.note = input.note;
      await writeJson(this.store, this.queueKey, queue);
      return existing;
    }
    const entry: QueuedBrainCorrection = {
      learnerId: input.learnerId,
      brainProfileId: input.brainProfileId,
      profileRevision: input.profileRevision,
      ...(owner ? { accountId: owner } : {}),
      fieldPath: input.fieldPath,
      correctedValue: input.correctedValue,
      ...(input.originalValue ? { originalValue: input.originalValue } : {}),
      ...(input.note ? { note: input.note } : {}),
      queuedAt: Date.now(),
      attempts: 0,
    };
    queue.push(entry);
    await writeJson(this.store, this.queueKey, queue);
    return entry;
  }

  /** All pending queued corrections, FIFO. */
  async list(): Promise<QueuedBrainCorrection[]> {
    return readJson<QueuedBrainCorrection[]>(this.store, this.queueKey, []);
  }

  /** The CURRENT account's pending queued corrections for one learner, FIFO
   *  (never another account's — see "Owner-scoped"). */
  async pendingForLearner(learnerId: string): Promise<QueuedBrainCorrection[]> {
    const owner = this.owner();
    return (await this.list()).filter((q) => q.learnerId === learnerId && BrainCorrectionOutbox.ownedBy(q, owner));
  }

  private async allDeadLetters(): Promise<BrainCorrectionDeadLetter[]> {
    return readJson<BrainCorrectionDeadLetter[]>(this.store, this.dlqKey, []);
  }

  /** A rejected correction may contain private notes. Only its author can see or remove it. */
  async deadLetters(): Promise<BrainCorrectionDeadLetter[]> {
    const rows = await this.allDeadLetters();
    const owner = this.owner();
    return rows.filter((row) => BrainCorrectionOutbox.ownedBy(row, owner));
  }

  async discardDeadLetter(fieldPath: string, learnerId?: string, queuedAt?: number): Promise<void> {
    const owner = this.owner();
    const dlq = await this.allDeadLetters();
    const kept = dlq.filter((d) => !(
      BrainCorrectionOutbox.ownedBy(d, owner) && d.fieldPath === fieldPath &&
      (!learnerId || d.learnerId === learnerId) && (queuedAt === undefined || d.queuedAt === queuedAt)
    ));
    if (kept.length !== dlq.length) await writeJson(this.store, this.dlqKey, kept);
  }

  /** Remove one of the current account's queued corrections (true if it was present). */
  async remove(learnerId: string, fieldPath: string): Promise<boolean> {
    const owner = this.owner();
    const queue = await this.list();
    const next = queue.filter(
      (q) => !(q.learnerId === learnerId && q.fieldPath === fieldPath && BrainCorrectionOutbox.ownedBy(q, owner)),
    );
    if (next.length === queue.length) return false;
    await writeJson(this.store, this.queueKey, next);
    return true;
  }

  /** Drop everything (tests only — sign-out uses purgeForSignOut). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.queueKey);
    await this.store.removeItem(this.dlqKey);
  }

  /**
   * P04: sign-out hygiene that never drops work the UI promised to sync.
   * KEEPS every owned, undelivered entry (the signing-out account's too:
   * owner-scoped, it is neither shown to nor replayed under anyone else, and
   * it is sent when its account signs in again); DROPS entries no account
   * owns (they can never be replayed) and the signing-out account's dead
   * letters (already permanently refused, never re-sent). Returns how many
   * undelivered corrections the signing-out account still has on the device.
   */
  async purgeForSignOut(accountId: string | null): Promise<number> {
    const queue = await this.list();
    const kept = queue.filter((q) => !!q.accountId);
    if (kept.length !== queue.length) await writeJson(this.store, this.queueKey, kept);
    const dlq = await this.allDeadLetters();
    const dlqKept = dlq.filter((d) => !!d.accountId && d.accountId !== accountId);
    if (dlqKept.length !== dlq.length) {
      if (dlqKept.length > 0) await writeJson(this.store, this.dlqKey, dlqKept);
      else await this.store.removeItem(this.dlqKey);
    }
    return accountId ? kept.filter((q) => q.accountId === accountId).length : 0;
  }

  /**
   * Replay queued corrections. POST through the SAME BFF wire the online path
   * uses (lib/api/brain-corrections submitBrainProfileCorrection →
   * /api/bff/family/api/family/learners/:learnerId/brain/corrections), so the
   * server applies the identical closed-field validation and appends the same
   * under-review row. Only a 2xx removes an entry; a transient failure stops
   * the drain (order preserved) and everything left retries on the next flush.
   */
  async flush(deps: BrainCorrectionFlushDeps): Promise<BrainCorrectionFlushResult> {
    const now = deps.now ?? Date.now;
    const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    // P04: whose credential this flush carries. Scoped: only that account's
    // entries are sent (none while signed out); the rest stay untouched.
    const owner = deps.accountId !== undefined ? deps.accountId : this.owner();
    const queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const remaining: QueuedBrainCorrection[] = [];
    const newDeadLetters: BrainCorrectionDeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const entry of queue) {
      if (stopped || !BrainCorrectionOutbox.ownedBy(entry, owner)) {
        remaining.push(entry);
        continue;
      }
      const attempted: QueuedBrainCorrection = { ...entry, attempts: entry.attempts + 1 };
      let status = 0;
      let conflictCode = "reauthorization_failed";
      let networkError = false;
      try {
        const res = await deps.fetchFn(
          `${deps.apiBase}/api/bff/family/api/family/learners/${encodeURIComponent(entry.learnerId)}/brain/corrections`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(deps.authHeader ? { Authorization: deps.authHeader } : {}),
              // P3 queued writes: the server re-authorizes on flush; a deny
              // is 409 reauthorization_failed → dead-letter with the code.
              "X-Aivo-Queued-At": new Date(entry.queuedAt).toISOString(),
            },
            body: JSON.stringify({
              brainProfileId: entry.brainProfileId,
              profileRevision: entry.profileRevision,
              fieldPath: entry.fieldPath,
              correctedValue: entry.correctedValue,
              ...(entry.originalValue ? { originalValue: entry.originalValue } : {}),
              ...(entry.note ? { note: entry.note } : {}),
            }),
          },
        );
        status = res.status;
        if (status === 409 && typeof res.json === "function") {
          const body = await res.json().catch(() => null);
          if (body?.code === "stale_profile_revision" || body?.error?.code === "stale_profile_revision") {
            conflictCode = "stale_profile_revision";
          }
        }
      } catch {
        networkError = true;
      }

      if (!networkError && status >= 200 && status < 300) {
        sent += 1;
        continue; // delivered — the UI re-fetches corrections for the review row
      }

      if (!networkError && isPermanentClientError(status)) {
        // 409 reauthorization_failed dead-letters immediately — the access
        // decision already changed server-side; retrying cannot succeed.
        if (status === 409) {
          newDeadLetters.push({ ...attempted, error: conflictCode, deadLetteredAt: now() });
          continue;
        }
        if (attempted.attempts >= maxAttempts) {
          newDeadLetters.push({ ...attempted, error: `HTTP ${status}`, deadLetteredAt: now() });
          continue;
        }
        remaining.push(attempted);
        continue;
      }

      // Transient (offline / 5xx / 408 / 429): keep + stop draining.
      remaining.push(attempted);
      stopped = true;
    }

    await writeJson(this.store, this.queueKey, remaining);
    if (newDeadLetters.length > 0) {
      const dlq = await this.allDeadLetters();
      await writeJson(this.store, this.dlqKey, [...dlq, ...newDeadLetters]);
    }
    return { sent, kept: remaining.length, deadLettered: newDeadLetters.length };
  }
}
