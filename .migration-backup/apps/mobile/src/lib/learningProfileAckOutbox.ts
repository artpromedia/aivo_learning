/**
 * Durable queue for a guardian's learning-profile acknowledgement submitted
 * while offline (D01 native). The acknowledgement is pinned to EXACTLY one
 * revision uuid, so an entry is keyed by learnerId + revisionId — never a bare
 * learner — and a re-queue for the same revision refreshes the decision/note
 * rather than stacking duplicates.
 *
 * Honest replay: a queued acknowledgement is only ever shown as device-pending
 * ("will sync"). On reconnect the server may answer that the revision was
 * SUPERSEDED (409) or that the caller holds no guardian seat (403) — neither is
 * a transient failure, so the entry DEAD-LETTERS immediately with that reason;
 * it is never silently dropped and never shown as a success. Only a 2xx removes
 * an entry. Transient failures (offline / 5xx / 408 / 429) keep the entry for
 * the next flush.
 *
 * Same construction as BrainCorrectionOutbox: a small, purpose-built durable
 * queue over the injected KeyValueStore (SecureStore on device), owner-scoped
 * (P04), pure + storage-injected so it unit-tests under plain `node --test`.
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
    return fallback;
  }
}

async function writeJson<T>(store: KeyValueStore, key: string, value: T): Promise<void> {
  await store.setItem(key, JSON.stringify(value));
}

export type AckDecision = "approved" | "changes_requested";
export type AckDeadLetterReason = "superseded" | "seat_denied" | string;

export interface QueuedProfileAck {
  learnerId: string;
  /** The revision uuid this acknowledgement is pinned to. */
  revisionId: string;
  profileVersion: number;
  decision: AckDecision;
  note?: string;
  /** P04: the account that queued it (device-local; never sent). */
  accountId?: string;
  queuedAt: number;
  attempts: number;
}

export interface ProfileAckDeadLetter extends QueuedProfileAck {
  reason: AckDeadLetterReason;
  deadLetteredAt: number;
}

export interface ProfileAckFlushDeps {
  fetchFn: typeof fetch;
  apiBase: string;
  authHeader?: string;
  now?: () => number;
  maxAttempts?: number;
  accountId?: string | null;
}

export interface ProfileAckOutboxOptions {
  accountScope?: () => string | null;
}

export interface ProfileAckFlushResult {
  sent: number;
  kept: number;
  deadLettered: number;
}

const DEFAULT_QUEUE_KEY = "@aivo/learning-profile-ack-outbox";
const DEFAULT_DLQ_KEY = "@aivo/learning-profile-ack-outbox_dlq";
const DEFAULT_MAX_ATTEMPTS = 5;

/** A 4xx other than 408 / 429 (and other than the immediately dead-lettered
 *  409 / 403) is a permanent client error. */
function isPermanentClientError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export class LearningProfileAckOutbox {
  private readonly store: KeyValueStore;
  private readonly queueKey: string;
  private readonly dlqKey: string;
  private readonly accountScope: (() => string | null) | undefined;

  constructor(
    store: KeyValueStore,
    queueKey: string = DEFAULT_QUEUE_KEY,
    dlqKey: string = DEFAULT_DLQ_KEY,
    options: ProfileAckOutboxOptions = {},
  ) {
    this.store = store;
    this.queueKey = queueKey;
    this.dlqKey = dlqKey;
    this.accountScope = options.accountScope;
  }

  private owner(): string | null | undefined {
    return this.accountScope ? (this.accountScope() ?? null) : undefined;
  }

  private static ownedBy(entry: { accountId?: string }, owner: string | null | undefined): boolean {
    if (owner === undefined) return true;
    return owner !== null && entry.accountId === owner;
  }

  /** Queue an acknowledgement. Idempotent per learner+revision. */
  async enqueue(input: {
    learnerId: string;
    revisionId: string;
    profileVersion: number;
    decision: AckDecision;
    note?: string;
  }): Promise<QueuedProfileAck> {
    const queue = await this.list();
    const owner = this.owner();
    const existing = queue.find(
      (q) =>
        q.learnerId === input.learnerId &&
        q.revisionId === input.revisionId &&
        (owner === undefined || (q.accountId ?? null) === owner),
    );
    if (existing) {
      existing.decision = input.decision;
      if (input.note) existing.note = input.note;
      else delete existing.note;
      existing.profileVersion = input.profileVersion;
      await writeJson(this.store, this.queueKey, queue);
      return existing;
    }
    const entry: QueuedProfileAck = {
      learnerId: input.learnerId,
      revisionId: input.revisionId,
      profileVersion: input.profileVersion,
      decision: input.decision,
      ...(input.note ? { note: input.note } : {}),
      ...(owner ? { accountId: owner } : {}),
      queuedAt: Date.now(),
      attempts: 0,
    };
    queue.push(entry);
    await writeJson(this.store, this.queueKey, queue);
    return entry;
  }

  async list(): Promise<QueuedProfileAck[]> {
    return readJson<QueuedProfileAck[]>(this.store, this.queueKey, []);
  }

  async pendingForLearner(learnerId: string): Promise<QueuedProfileAck[]> {
    const owner = this.owner();
    return (await this.list()).filter((q) => q.learnerId === learnerId && LearningProfileAckOutbox.ownedBy(q, owner));
  }

  async deadLetters(): Promise<ProfileAckDeadLetter[]> {
    return readJson<ProfileAckDeadLetter[]>(this.store, this.dlqKey, []);
  }

  async deadLettersForLearner(learnerId: string): Promise<ProfileAckDeadLetter[]> {
    const owner = this.owner();
    return (await this.deadLetters()).filter(
      (d) => d.learnerId === learnerId && LearningProfileAckOutbox.ownedBy(d, owner),
    );
  }

  async remove(learnerId: string, revisionId: string): Promise<boolean> {
    const queue = await this.list();
    const owner = this.owner();
    const next = queue.filter(
      (q) => !(q.learnerId === learnerId && q.revisionId === revisionId && LearningProfileAckOutbox.ownedBy(q, owner)),
    );
    if (next.length === queue.length) return false;
    await writeJson(this.store, this.queueKey, next);
    return true;
  }

  async clear(): Promise<void> {
    await this.store.removeItem(this.queueKey);
    await this.store.removeItem(this.dlqKey);
  }

  /** Sign-out hygiene: keep owned undelivered entries (sent when the account is
   *  back); drop unowned entries and the signing-out account's dead letters. */
  async purgeForSignOut(accountId: string | null): Promise<number> {
    const queue = await this.list();
    const kept = queue.filter((q) => !!q.accountId);
    if (kept.length !== queue.length) await writeJson(this.store, this.queueKey, kept);
    const dlq = await this.deadLetters();
    const dlqKept = dlq.filter((d) => !!d.accountId && d.accountId !== accountId);
    if (dlqKept.length !== dlq.length) {
      if (dlqKept.length > 0) await writeJson(this.store, this.dlqKey, dlqKept);
      else await this.store.removeItem(this.dlqKey);
    }
    return accountId ? kept.filter((q) => q.accountId === accountId).length : 0;
  }

  /**
   * Replay queued acknowledgements. POST through the SAME BFF wire the online
   * path uses (acknowledgeProfileRevision). A 409 (superseded) or 403
   * (seat_denied) dead-letters immediately with that reason; a 2xx removes the
   * entry; other permanent 4xx dead-letter after maxAttempts; transient
   * failures keep the entry and stop the drain (order preserved).
   */
  async flush(deps: ProfileAckFlushDeps): Promise<ProfileAckFlushResult> {
    const now = deps.now ?? Date.now;
    const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    const owner = deps.accountId !== undefined ? deps.accountId : this.owner();
    const queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const remaining: QueuedProfileAck[] = [];
    const newDeadLetters: ProfileAckDeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const entry of queue) {
      if (stopped || !LearningProfileAckOutbox.ownedBy(entry, owner)) {
        remaining.push(entry);
        continue;
      }
      const attempted: QueuedProfileAck = { ...entry, attempts: entry.attempts + 1 };
      let status = 0;
      let networkError = false;
      try {
        const res = await deps.fetchFn(
          `${deps.apiBase}/api/bff/assessment/api/assessments/learner/${encodeURIComponent(entry.learnerId)}/profile/revisions/${encodeURIComponent(entry.revisionId)}/acknowledge`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(deps.authHeader ? { Authorization: deps.authHeader } : {}),
            },
            body: JSON.stringify(entry.note ? { decision: entry.decision, note: entry.note } : { decision: entry.decision }),
          },
        );
        status = res.status;
      } catch {
        networkError = true;
      }

      if (!networkError && status >= 200 && status < 300) {
        sent += 1;
        continue; // delivered (the server treats a replay as idempotent)
      }

      if (!networkError && (status === 409 || status === 403)) {
        // Not transient: the revision no longer governs, or the seat is gone.
        newDeadLetters.push({
          ...attempted,
          reason: status === 409 ? "superseded" : "seat_denied",
          deadLetteredAt: now(),
        });
        continue;
      }

      if (!networkError && isPermanentClientError(status)) {
        if (attempted.attempts >= maxAttempts) {
          newDeadLetters.push({ ...attempted, reason: `HTTP ${status}`, deadLetteredAt: now() });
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
