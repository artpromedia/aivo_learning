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

  constructor(store: KeyValueStore, queueKey: string = DEFAULT_QUEUE_KEY, dlqKey: string = DEFAULT_DLQ_KEY) {
    this.store = store;
    this.queueKey = queueKey;
    this.dlqKey = dlqKey;
  }

  /**
   * Queue a correction for later delivery. Idempotent per learner+fieldPath:
   * re-queueing the same field refreshes the corrected value/note but never
   * creates a second entry (one pending review request per field).
   */
  async enqueue(input: {
    learnerId: string;
    fieldPath: string;
    correctedValue: string;
    originalValue?: string;
    note?: string;
  }): Promise<QueuedBrainCorrection> {
    const queue = await this.list();
    const existing = queue.find(
      (q) => q.learnerId === input.learnerId && q.fieldPath === input.fieldPath,
    );
    if (existing) {
      existing.correctedValue = input.correctedValue;
      if (input.originalValue) existing.originalValue = input.originalValue;
      if (input.note) existing.note = input.note;
      await writeJson(this.store, this.queueKey, queue);
      return existing;
    }
    const entry: QueuedBrainCorrection = {
      learnerId: input.learnerId,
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

  /** The pending queued corrections for one learner, FIFO. */
  async pendingForLearner(learnerId: string): Promise<QueuedBrainCorrection[]> {
    return (await this.list()).filter((q) => q.learnerId === learnerId);
  }

  /** Dead-lettered corrections (permanent failures needing user attention). */
  async deadLetters(): Promise<BrainCorrectionDeadLetter[]> {
    return readJson<BrainCorrectionDeadLetter[]>(this.store, this.dlqKey, []);
  }

  /** Remove one queued correction (true if it was present). */
  async remove(learnerId: string, fieldPath: string): Promise<boolean> {
    const queue = await this.list();
    const next = queue.filter((q) => !(q.learnerId === learnerId && q.fieldPath === fieldPath));
    if (next.length === queue.length) return false;
    await writeJson(this.store, this.queueKey, next);
    return true;
  }

  /** Drop everything (tests / sign-out hygiene). */
  async clear(): Promise<void> {
    await this.store.removeItem(this.queueKey);
    await this.store.removeItem(this.dlqKey);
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
    const queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const remaining: QueuedBrainCorrection[] = [];
    const newDeadLetters: BrainCorrectionDeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const entry of queue) {
      if (stopped) {
        remaining.push(entry);
        continue;
      }
      const attempted: QueuedBrainCorrection = { ...entry, attempts: entry.attempts + 1 };
      let status = 0;
      let networkError = false;
      try {
        const res = await deps.fetchFn(
          `${deps.apiBase}/api/bff/family/api/family/learners/${encodeURIComponent(entry.learnerId)}/brain/corrections`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(deps.authHeader ? { Authorization: deps.authHeader } : {}),
            },
            body: JSON.stringify({
              fieldPath: entry.fieldPath,
              correctedValue: entry.correctedValue,
              ...(entry.originalValue ? { originalValue: entry.originalValue } : {}),
              ...(entry.note ? { note: entry.note } : {}),
            }),
          },
        );
        status = res.status;
      } catch {
        networkError = true;
      }

      if (!networkError && status >= 200 && status < 300) {
        sent += 1;
        continue; // delivered — the UI re-fetches corrections for the review row
      }

      if (!networkError && isPermanentClientError(status)) {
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
      const dlq = await this.deadLetters();
      await writeJson(this.store, this.dlqKey, [...dlq, ...newDeadLetters]);
    }
    return { sent, kept: remaining.length, deadLettered: newDeadLetters.length };
  }
}
