/**
 * Durable queue for assessment submissions made while the device is offline.
 *
 * The shared OfflineOutbox (apps/web/src/lib/offline/offlineOutbox.ts) has a
 * CLOSED OutboxKind union owned by the web workspace — "assessment.submit" is
 * not a member and that file is frozen this wave — so the mobile app keeps its
 * own small, purpose-built durable queue, backed by the SAME
 * secureKeyValueStore adapter (see src/lib/offline.ts for the composition).
 *
 * Semantics (mirroring the shared outbox where they apply):
 *  - Durable      — persists through the injected KeyValueStore (SecureStore on
 *                   device), so a queued submit survives app kills/reboots.
 *  - Idempotent   — one entry per learner; the server treats a repeated submit
 *                   for the same assessment as a re-submission of the SAME
 *                   submission (never a duplicate assessment), so replays are
 *                   harmless.
 *  - Honest       — a queued submit is only ever shown as PENDING in the UI;
 *                   it never counts as submitted (let alone synced) until the
 *                   server's success envelope comes back.
 *  - Self-healing — transient failures (offline, 5xx, 408, 429) stay queued
 *                   for the next flush; permanent 4xx responses are dropped to
 *                   a dead-letter record after maxAttempts so one poison entry
 *                   can't wedge the queue.
 *
 * Pure + storage-injected: no React, no native imports, no path aliases — the
 * KeyValueStore interface below is structurally identical to the shared one in
 * apps/web/src/lib/offline/storage.ts, so the device adapter plugs straight in
 * and the class is unit-tested under plain `node --test`.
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

export interface QueuedAssessmentSubmit {
  /** The learner the assessment is for — one queued submit per learner. */
  learnerId: string;
  /** Respondent relationship sent in the submit body (parent/caregiver/…). */
  relationship: string;
  locale?: string;
  queuedAt: number;
  attempts: number;
}

export interface AssessmentSubmitDeadLetter extends QueuedAssessmentSubmit {
  error: string;
  deadLetteredAt: number;
}

export interface AssessmentSubmitFlushDeps {
  fetchFn: typeof fetch;
  /** Absolute API origin (apiUrl("")). */
  apiBase: string;
  /** Optional Authorization header value ("Bearer <token>"). */
  authHeader?: string;
  now?: () => number;
  /** Attempts before a permanent 4xx entry is dead-lettered. Default 5. */
  maxAttempts?: number;
}

export interface AssessmentSubmitFlushResult {
  sent: number;
  kept: number;
  deadLettered: number;
}

const DEFAULT_QUEUE_KEY = "@aivo/assessment-submit-outbox";
const DEFAULT_DLQ_KEY = "@aivo/assessment-submit-outbox_dlq";
const DEFAULT_MAX_ATTEMPTS = 5;

/** A 4xx other than 408 (timeout) / 429 (rate-limited) is a permanent client error. */
function isPermanentClientError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export class AssessmentSubmitOutbox {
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
   * Queue a submit for later delivery. Idempotent per learner: re-queueing the
   * same learner's submit refreshes the relationship/locale but never creates
   * a second entry (retries reuse the SAME submission).
   */
  async enqueue(input: {
    learnerId: string;
    relationship: string;
    locale?: string;
  }): Promise<QueuedAssessmentSubmit> {
    const queue = await this.list();
    const existing = queue.find((q) => q.learnerId === input.learnerId);
    if (existing) {
      existing.relationship = input.relationship;
      if (input.locale) existing.locale = input.locale;
      await writeJson(this.store, this.queueKey, queue);
      return existing;
    }
    const entry: QueuedAssessmentSubmit = {
      learnerId: input.learnerId,
      relationship: input.relationship,
      ...(input.locale ? { locale: input.locale } : {}),
      queuedAt: Date.now(),
      attempts: 0,
    };
    queue.push(entry);
    await writeJson(this.store, this.queueKey, queue);
    return entry;
  }

  /** All pending queued submits, FIFO. */
  async list(): Promise<QueuedAssessmentSubmit[]> {
    return readJson<QueuedAssessmentSubmit[]>(this.store, this.queueKey, []);
  }

  /** The pending queued submit for a learner, if any. */
  async pending(learnerId: string): Promise<QueuedAssessmentSubmit | null> {
    return (await this.list()).find((q) => q.learnerId === learnerId) ?? null;
  }

  /** Dead-lettered submits (permanent failures needing user attention). */
  async deadLetters(): Promise<AssessmentSubmitDeadLetter[]> {
    return readJson<AssessmentSubmitDeadLetter[]>(this.store, this.dlqKey, []);
  }

  /** Remove a learner's queued submit (true if one was present). */
  async remove(learnerId: string): Promise<boolean> {
    const queue = await this.list();
    const next = queue.filter((q) => q.learnerId !== learnerId);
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
   * Replay queued submits. POST /api/assessments/:learnerId/submit with the
   * queued relationship — the same call the online path makes, so the server
   * applies the identical completeness gate + idempotent re-submission
   * semantics. Only a 2xx removes the entry; a transient failure stops the
   * drain (order preserved) and everything left is retried on the next flush.
   */
  async flush(deps: AssessmentSubmitFlushDeps): Promise<AssessmentSubmitFlushResult> {
    const now = deps.now ?? Date.now;
    const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    const queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const remaining: QueuedAssessmentSubmit[] = [];
    const newDeadLetters: AssessmentSubmitDeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const entry of queue) {
      if (stopped) {
        remaining.push(entry);
        continue;
      }
      const attempted: QueuedAssessmentSubmit = { ...entry, attempts: entry.attempts + 1 };
      let status = 0;
      let networkError = false;
      try {
        const res = await deps.fetchFn(
          `${deps.apiBase}/api/assessments/${encodeURIComponent(entry.learnerId)}/submit`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(deps.authHeader ? { Authorization: deps.authHeader } : {}),
            },
            body: JSON.stringify({
              relationship: entry.relationship,
              ...(entry.locale ? { locale: entry.locale } : {}),
            }),
          },
        );
        status = res.status;
      } catch {
        networkError = true;
      }

      if (!networkError && status >= 200 && status < 300) {
        sent += 1;
        continue; // delivered — the UI re-fetches the assessment for syncStatus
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
