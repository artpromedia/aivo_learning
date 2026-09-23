/**
 * Offline outbox — durable, idempotent queue for learner writes made while the
 * device is offline (or the BFF is unreachable). The mobile learner can finish
 * a lesson on the bus with no signal; the session-complete + mastery-update
 * writes are enqueued here and replayed in order when connectivity returns.
 *
 * This is the device-side mirror of the server's durable event spine
 * (apps/web/src/server/events/durable.ts): the same exactly-once intent, made
 * concrete for an intermittently-connected client. Lives under apps/web/src/lib
 * (the shared lib the Expo app imports via the `@/` alias) so it is typechecked
 * + unit-tested in CI alongside the rest of the web spine.
 *
 *   • Durable      — operations persist through a KeyValueStore (SecureStore on
 *                    device), so they survive app kills / reboots.
 *   • Idempotent   — each operation carries a stable id; enqueue de-dupes and
 *                    the server is expected to treat the id as an idempotency
 *                    key, so a redelivered op is harmless.
 *   • Ordered      — flush replays in FIFO order; a transient failure stops the
 *                    drain so later ops can't overtake an earlier one.
 *   • Self-healing — transient failures (offline, 5xx, 401/408/429) are retried on
 *                    the next flush; a permanent client error (4xx) is moved to
 *                    a dead-letter list after maxAttempts so one poison op can
 *                    never wedge the queue.
 *
 * Pure + storage-injected: no React, no native imports — unit-tested under Node.
 */
import { readJson, writeJson, type KeyValueStore } from "./storage";

export type OutboxKind =
  | "lessonshell.complete"
  | "mastery.update"
  | "scratchpad.autosave"
  | "scratchpad.submit"
  | "lessonlock.start"
  | "lessonlock.complete"
  // AIVO Focus protocol v2 session settlement (apps/mobile/src/focus). The
  // start/terminal pair shares one clientOperationId; the server settles
  // them idempotently in either order, so a queued start is NEVER removed
  // just because its response was lost (unlike the v1 pair-cancel).
  | "focus.start"
  | "focus.terminal"
  // Remote-release command rail (audit F05): receipt ack and the
  // platform-evidence verify are durable so a restart resumes them; ids are
  // stable per command (focus-release-ack:<id> / focus-release-verify:<id>)
  // and the endpoints are idempotent, so replays converge.
  | "focus.release.ack"
  | "focus.release.verify"
  // Personalized Lesson Explainer engagement events (ADR 0017) — best-effort
  // by contract; the durable queue only makes the best effort durable. The
  // server is idempotent on (sessionId, clientEventId), so replays are safe.
  | "explainer.event";
export type OutboxMethod = "POST" | "PUT" | "PATCH";

export interface OutboxOperation {
  /** Stable idempotency key — identical logical ops share it and de-dupe. */
  id: string;
  kind: OutboxKind;
  /** API path relative to the API base, e.g. "/api/learning/sessions/s1/complete". */
  endpoint: string;
  method: OutboxMethod;
  body: unknown;
  queuedAt: number;
  attempts: number;
  /**
   * How the LAST delivery attempt failed (absent until one did): "network"
   * — the request never got an answer (offline / unreachable); "server" —
   * the API answered 5xx / 401 / 408 / 429; "client" — a 4xx the op keeps
   * retrying until it dead-letters. Only "network" means the device is
   * cut off: a server refusal must never be presented as "no internet".
   */
  lastFailure?: "network" | "server" | "client";
  /**
   * Device-local facts about the op, NEVER sent (flush sends only `body`):
   * e.g. whose lesson a queued completion is, so the lesson screen can bring
   * it back after an app kill. Identifiers only — no learner content.
   */
  context?: Record<string, string>;
}

export interface DeadLetter extends OutboxOperation {
  error: string;
  deadLetteredAt: number;
}

export interface FlushDeps {
  /** Fetch implementation (global fetch on device; a fake in tests). */
  fetchFn: typeof fetch;
  /** Absolute API origin, e.g. "https://app.aivolearning.com". */
  apiBase: string;
  /** Optional Authorization header value (e.g. "Bearer <token>"). */
  authHeader?: string;
  /** Clock (overridable in tests). */
  now?: () => number;
  /** Attempts before a 4xx op is dead-lettered. Default 5. */
  maxAttempts?: number;
}

export interface FlushResult {
  sent: number;
  kept: number;
  deadLettered: number;
}

const DEFAULT_OUTBOX_KEY = "@aivo/outbox";
const DEFAULT_DLQ_KEY = "@aivo/outbox_dlq";
const DEFAULT_MAX_ATTEMPTS = 5;

/**
 * A 4xx other than 408 (timeout) / 429 (rate-limited) / 401 is a permanent
 * client error. P04: a 401 judges the CREDENTIAL the flush carried, not the
 * op — a replay at app start or on foreground can race the token refresh —
 * so it never counts an op toward the dead-letter list: dead-lettering a
 * finished lesson's completion because a token was stale would lose it.
 */
function isPermanentClientError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
}

export class OfflineOutbox {
  /**
   * P04: every read-modify-write of the queue runs through ONE chain. The
   * store is async (SecureStore on device), so an enqueue and a flush that
   * interleave across awaits used to overwrite each other: the flush wrote
   * back its pre-network snapshot and silently DROPPED an op enqueued while
   * it was on the network — e.g. a lesson's write-ahead completion intent.
   */
  private mutations: Promise<unknown> = Promise.resolve();
  /** One delivery pass at a time: a second caller joins it (no double send). */
  private flushing: Promise<FlushResult> | null = null;

  constructor(
    private readonly store: KeyValueStore,
    private readonly outboxKey: string = DEFAULT_OUTBOX_KEY,
    private readonly dlqKey: string = DEFAULT_DLQ_KEY,
  ) {}

  private serialized<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.mutations.then(fn, fn);
    this.mutations = run.catch(() => undefined);
    return run;
  }

  /** Append an operation, de-duplicating by id (idempotent enqueue). Returns the queued op. */
  async enqueue(
    op: Omit<OutboxOperation, "queuedAt" | "attempts"> & { queuedAt?: number },
  ): Promise<OutboxOperation> {
    return this.serialized(async () => {
      const queue = await this.list();
      const existing = queue.find((o) => o.id === op.id);
      if (existing) return existing;
      const full: OutboxOperation = {
        ...op,
        queuedAt: op.queuedAt ?? Date.now(),
        attempts: 0,
      };
      queue.push(full);
      await writeJson(this.store, this.outboxKey, queue);
      return full;
    });
  }

  /** All pending operations, in FIFO order. */
  async list(): Promise<OutboxOperation[]> {
    return readJson<OutboxOperation[]>(this.store, this.outboxKey, []);
  }

  /** Count of pending operations. */
  async size(): Promise<number> {
    return (await this.list()).length;
  }

  /**
   * Pending operations whose last delivery died on the NETWORK — the honest
   * "our API is unreachable" signal. A queued op that has not been tried yet
   * (a write-ahead intent) or one the server answered is not connectivity.
   */
  async networkFailureCount(): Promise<number> {
    return (await this.list()).filter((o) => o.lastFailure === "network").length;
  }

  /** Dead-lettered operations (permanent failures). */
  async deadLetters(): Promise<DeadLetter[]> {
    return readJson<DeadLetter[]>(this.store, this.dlqKey, []);
  }

  /** Drop everything (test/util). */
  async clear(): Promise<void> {
    await this.serialized(async () => {
      await this.store.removeItem(this.outboxKey);
      await this.store.removeItem(this.dlqKey);
    });
  }

  /**
   * Remove a queued operation by id (true if it was present). Used for
   * PAIR-CANCELLATION: a queued lesson-lock start whose lesson already
   * completed offline is dropped instead of replayed — otherwise the replay
   * would re-lock a session nobody is in.
   */
  async remove(id: string): Promise<boolean> {
    return this.serialized(async () => {
      const queue = await this.list();
      const next = queue.filter((o) => o.id !== id);
      if (next.length === queue.length) return false;
      await writeJson(this.store, this.outboxKey, next);
      return true;
    });
  }

  /**
   * Replay queued operations against the API in FIFO order. Stops draining at
   * the first transient failure so ordering is preserved and the failed op is
   * retried (with later ops) on the next flush. Permanent 4xx ops are moved to
   * the dead-letter list once they exceed maxAttempts.
   *
   * Concurrent callers (the foreground hook, a screen's tick, a manual retry)
   * share ONE pass. The result is merged into the queue as it is NOW: an op
   * enqueued while the pass was on the network is kept, and an op removed
   * meanwhile (its effect confirmed elsewhere) stays removed.
   */
  flush(deps: FlushDeps): Promise<FlushResult> {
    if (this.flushing) return this.flushing;
    const pass = this.flushOnce(deps).finally(() => {
      this.flushing = null;
    });
    this.flushing = pass;
    return pass;
  }

  private async flushOnce(deps: FlushDeps): Promise<FlushResult> {
    const now = deps.now ?? Date.now;
    const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    const queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const remaining: OutboxOperation[] = [];
    const newDeadLetters: DeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const op of queue) {
      if (stopped) {
        remaining.push(op);
        continue;
      }
      const attempted: OutboxOperation = { ...op, attempts: op.attempts + 1 };
      let status = 0;
      let networkError = false;
      try {
        const res = await deps.fetchFn(`${deps.apiBase}${op.endpoint}`, {
          method: op.method,
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": op.id,
            ...(deps.authHeader ? { Authorization: deps.authHeader } : {}),
          },
          body: JSON.stringify(op.body),
        });
        status = res.status;
      } catch {
        networkError = true;
      }

      if (!networkError && status >= 200 && status < 300) {
        sent += 1;
        continue;
      }

      if (!networkError && isPermanentClientError(status)) {
        if (attempted.attempts >= maxAttempts) {
          newDeadLetters.push({
            ...attempted,
            error: `HTTP ${status}`,
            deadLetteredAt: now(),
          });
          continue; // removed from the live queue
        }
        // Keep retrying a 4xx until maxAttempts, but DON'T block later ops on it.
        remaining.push({ ...attempted, lastFailure: "client" });
        continue;
      }

      // Transient failure (offline / 5xx / 401 / 408 / 429): keep + stop draining to
      // preserve order. Everything after this op is retried next flush.
      remaining.push({ ...attempted, lastFailure: networkError ? "network" : "server" });
      stopped = true;
    }

    const kept = await this.serialized(async () => {
      const current = await this.list();
      const currentIds = new Set(current.map((o) => o.id));
      const passIds = new Set(queue.map((o) => o.id));
      const merged = [
        ...remaining.filter((o) => currentIds.has(o.id)),
        ...current.filter((o) => !passIds.has(o.id)),
      ];
      await writeJson(this.store, this.outboxKey, merged);
      if (newDeadLetters.length > 0) {
        const dlq = await this.deadLetters();
        await writeJson(this.store, this.dlqKey, [...dlq, ...newDeadLetters]);
      }
      return merged.length;
    });
    return { sent, kept, deadLettered: newDeadLetters.length };
  }
}

// ── Convenience builders for the learner write chains ────────────────────────

/** The outbox id (and Idempotency-Key) of a session's queued completion. */
export function lessonShellCompletionOpId(sessionId: string): string {
  return `lessonshell-complete:${sessionId}`;
}

/**
 * Queue a lesson-shell completion for later sync.
 *
 * (Replaces the old session-complete builder, whose payload had drifted
 * from the legacy lesson-player endpoint it targeted — an endpoint the mobile
 * app no longer uses at all.) The lesson-shell complete route derives the
 * summary entirely from the DURABLE session state, takes an empty body, and is
 * idempotent: completing an already-completed session replays its summary, so
 * a background retry racing a foreground "Try again" tap is harmless.
 *
 * P04: `owner` records, on the device only, whose lesson this is (learner,
 * tutor, mode) so the lesson screen can bring a finished-but-unconfirmed
 * lesson back after an app kill (pendingLessonShellCompletion). It is never
 * sent: the wire body stays empty.
 */
export function queueLessonShellCompletion(
  outbox: OfflineOutbox,
  sessionId: string,
  owner?: LessonShellCompletionOwner,
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: lessonShellCompletionOpId(sessionId),
    kind: "lessonshell.complete",
    endpoint: `/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/complete`,
    method: "POST",
    body: {},
    ...(owner ? { context: { sessionId, learnerId: owner.learnerId, tutorSlug: owner.tutorSlug, mode: owner.mode } } : {}),
  });
}

/** Whose finished lesson a queued completion is (device-local, never sent). */
export interface LessonShellCompletionOwner {
  learnerId: string;
  tutorSlug: string;
  mode: string;
}

/**
 * P04: the most recent queued completion of THIS learner's lesson with THIS
 * tutor in THIS mode — a lesson the device finished whose claim the server
 * has not confirmed (the queue drops the op on the server's 2xx) — or null.
 * Ops queued without an owner (older builds) are never guessed at.
 */
export async function pendingLessonShellCompletion(
  outbox: OfflineOutbox,
  owner: LessonShellCompletionOwner,
): Promise<string | null> {
  const mine = (await outbox.list()).filter(
    (op) =>
      op.kind === "lessonshell.complete" &&
      op.context?.learnerId === owner.learnerId &&
      op.context?.tutorSlug === owner.tutorSlug &&
      op.context?.mode === owner.mode &&
      typeof op.context?.sessionId === "string" &&
      op.id === lessonShellCompletionOpId(op.context.sessionId),
  );
  return mine.length > 0 ? mine[mine.length - 1].context!.sessionId : null;
}

/**
 * Queue one explainer engagement event (ADR 0017) for a later flush. The
 * clientEventId doubles as the idempotency key on both sides: the outbox
 * de-dupes locally and the server's partial unique index de-dupes durably,
 * so a flush racing a live retry stores exactly one row.
 */
export function queueExplainerEvent(
  outbox: OfflineOutbox,
  sessionId: string,
  body: {
    eventType: string;
    explainerId: string;
    payload: Record<string, unknown>;
    clientEventId: string;
  },
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: `explainer-event:${sessionId}:${body.clientEventId}`,
    kind: "explainer.event",
    endpoint: `/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/explainer/events`,
    method: "POST",
    body,
  });
}

export interface MasteryUpdatePayload {
  learnerId: string;
  skill: string;
  level: number;
  /** Unique per observation so two updates to the same skill both sync. */
  observationId: string;
}

/** Queue a single mastery observation for later sync. */
export function queueMasteryUpdate(
  outbox: OfflineOutbox,
  payload: MasteryUpdatePayload,
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: `mastery:${payload.learnerId}:${payload.skill}:${payload.observationId}`,
    kind: "mastery.update",
    endpoint: `/api/learning/learners/${payload.learnerId}/mastery`,
    method: "PATCH",
    body: { skill: payload.skill, level: payload.level, observationId: payload.observationId },
  });
}

export interface ScratchPadAutosaveOutboxPayload {
  sessionId: string;
  pageId: string;
  seq: number;
  body: Record<string, unknown>;
}

/**
 * Queue a scratch pad autosave delta for later sync. Replays are safe: the
 * server's (session, page, seq) ledger makes duplicates no-ops, so flushing
 * after reconnect can never double-apply strokes.
 */
export function queueScratchPadAutosave(
  outbox: OfflineOutbox,
  payload: ScratchPadAutosaveOutboxPayload,
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: `scratchpad-autosave:${payload.sessionId}:${payload.pageId}:${payload.seq}`,
    kind: "scratchpad.autosave",
    endpoint: `/api/learn/scratch-pad/sessions/${payload.sessionId}/autosave`,
    method: "POST",
    body: payload.body,
  });
}

/** Queue a scratch pad submit (idempotent server-side) for later sync. */
export function queueScratchPadSubmit(
  outbox: OfflineOutbox,
  sessionId: string,
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: `scratchpad-submit:${sessionId}`,
    kind: "scratchpad.submit",
    endpoint: `/api/learn/scratch-pad/sessions/${sessionId}/submit`,
    method: "POST",
    body: {},
  });
}
