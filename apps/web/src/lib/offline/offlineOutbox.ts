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
 *                    never wedge the queue. P04: a SERVER failure (5xx) is
 *                    transient only up to maxServerAttempts — an op the API
 *                    keeps refusing with 5xx is PARKED (dead-lettered, visible)
 *                    instead of blocking every later op forever; a lesson
 *                    completion parked here is still claimed by the server's
 *                    unclaimed-completion sweeper. Only a NETWORK failure (the
 *                    device is cut off) is retried without bound.
 *   • Owner-scoped — P04: with an `accountScope`, every op records the account
 *                    that queued it (device-local context, never sent) and a
 *                    flush given `accountId` sends ONLY that account's ops: a
 *                    queue left behind by one signed-in user is never replayed
 *                    under another user's bearer token.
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
  | "explainer.event"
  // Lesson-shell teaching events (cursor, picture choice, assistance) from a
  // client without browser storage. Idempotent on (sessionId, clientEventId).
  | "lesson-shell.event";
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
  /** P04: 5xx answers collected so far (an op is parked at maxServerAttempts). */
  serverFailures?: number;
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
  /** P04: 5xx answers before an op is parked (dead-lettered). Default 8. */
  maxServerAttempts?: number;
  /**
   * P04: the account this flush's credential belongs to. When present, only
   * ops queued by THIS account are sent (others stay queued, untouched, and
   * never block); `null` (signed out) sends nothing. Absent: every op (the
   * device-scoped queues that have no account notion).
   */
  accountId?: string | null;
  revalidate?: (
    versions: string[],
  ) => Promise<Map<string, { status: "serving" | "quarantined"; incidentId?: string }>>;
}

export interface SetAsideOperation extends OutboxOperation {
  reason: "content_quarantined";
  incidentId?: string;
  setAsideAt: number;
}

export interface FlushResult {
  sent: number;
  kept: number;
  deadLettered: number;
}

const DEFAULT_OUTBOX_KEY = "@aivo/outbox";
const DEFAULT_DLQ_KEY = "@aivo/outbox_dlq";
const DEFAULT_MAX_ATTEMPTS = 5;
/** P04: server (5xx) answers an op may collect before it is parked. */
export const DEFAULT_MAX_SERVER_ATTEMPTS = 8;

export interface OfflineOutboxOptions {
  /**
   * P04: the signed-in account at enqueue time (null when signed out). When
   * given, every enqueued op records it as `context.accountId` (device-local,
   * never sent) so a flush can be scoped to the account that queued it.
   */
  accountScope?: () => string | null;
}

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
    private readonly options: OfflineOutboxOptions = {},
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
      const accountId = this.options.accountScope?.() ?? null;
      const context =
        accountId && !op.context?.accountId ? { ...(op.context ?? {}), accountId } : op.context;
      const full: OutboxOperation = {
        ...op,
        ...(context ? { context } : {}),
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

  async setAsideOperations(): Promise<SetAsideOperation[]> {
    return readJson<SetAsideOperation[]>(this.store, `${this.outboxKey}_set_aside`, []);
  }

  private async setAsideContent(op: OutboxOperation, incidentId: string | undefined, setAsideAt: number): Promise<void> {
    await this.serialized(async () => {
      const items = await this.setAsideOperations();
      if (!items.some((item) => item.id === op.id)) {
        items.push({ ...op, reason: "content_quarantined", ...(incidentId ? { incidentId } : {}), setAsideAt });
        await writeJson(this.store, `${this.outboxKey}_set_aside`, items);
      }
    });
  }

  /** Drop everything — the queue AND its dead letters (sign-out purge, tests). */
  async clear(): Promise<void> {
    await this.serialized(async () => {
      await this.store.removeItem(this.outboxKey);
      await this.store.removeItem(this.dlqKey);
      await this.store.removeItem(`${this.outboxKey}_set_aside`);
    });
  }

  /**
   * P04 sign-out purge: drop every op (queued AND dead-lettered) that
   * `accountId` queued, plus ops no account owns (they can never replay
   * under an account-scoped flush). Ops another account queued are kept.
   * Returns how many ops were dropped.
   */
  async purgeAccount(accountId: string | null): Promise<number> {
    return this.serialized(async () => {
      const mine = (o: OutboxOperation) => !o.context?.accountId || (accountId !== null && o.context.accountId === accountId);
      const queue = await this.list();
      const dlq = await this.deadLetters();
      const setAside = await this.setAsideOperations();
      const keptQueue = queue.filter((o) => !mine(o));
      const keptDlq = dlq.filter((o) => !mine(o));
      const keptSetAside = setAside.filter((o) => !mine(o));
      await writeJson(this.store, this.outboxKey, keptQueue);
      await writeJson(this.store, this.dlqKey, keptDlq);
      await writeJson(this.store, `${this.outboxKey}_set_aside`, keptSetAside);
      return queue.length - keptQueue.length + (dlq.length - keptDlq.length) + (setAside.length - keptSetAside.length);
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
   * P04: merge device-local facts into a queued op's `context` (never sent) —
   * e.g. that the learner set a finished lesson's completion aside, so the
   * lesson screen stops bringing it back while the queue keeps replaying it.
   * True if the op was present.
   */
  async annotate(id: string, context: Record<string, string>): Promise<boolean> {
    return this.serialized(async () => {
      const queue = await this.list();
      const idx = queue.findIndex((o) => o.id === id);
      if (idx < 0) return false;
      queue[idx] = { ...queue[idx], context: { ...(queue[idx].context ?? {}), ...context } };
      await writeJson(this.store, this.outboxKey, queue);
      return true;
    });
  }

  /**
   * Replay queued operations against the API in FIFO order. Stops draining at
   * the first transient failure so ordering is preserved and the failed op is
   * retried (with later ops) on the next flush. Permanent 4xx ops are moved to
   * the dead-letter list once they exceed maxAttempts; an op the server keeps
   * answering with 5xx is parked there after maxServerAttempts (P04). With
   * `accountId`, ops queued by another account are skipped (never sent,
   * never blocking).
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
    const maxServerAttempts = deps.maxServerAttempts ?? DEFAULT_MAX_SERVER_ATTEMPTS;
    const scoped = deps.accountId !== undefined;
    let queue = await this.list();
    if (queue.length === 0) return { sent: 0, kept: 0, deadLettered: 0 };

    const versioned = queue.filter(
      (op) =>
        op.kind === "lessonshell.complete" &&
        Boolean(op.context?.contentVersion) &&
        (!scoped || (deps.accountId && op.context?.accountId === deps.accountId)),
    );
    const blockedIds = new Set<string>();
    if (versioned.length > 0) {
      let answers: Map<string, { status: "serving" | "quarantined"; incidentId?: string }> | null = null;
      if (deps.revalidate) {
        try {
          answers = await deps.revalidate([...new Set(versioned.map((op) => op.context!.contentVersion))]);
        } catch {
          answers = null;
        }
      }
      for (const op of versioned) {
        const answer = answers?.get(op.context!.contentVersion);
        if (!answer) {
          blockedIds.add(op.id);
        } else if (answer.status === "quarantined") {
          blockedIds.add(op.id);
          await this.setAsideContent(op, answer.incidentId, now());
          await this.remove(op.id);
        } else if (answer.status !== "serving") {
          blockedIds.add(op.id);
        }
      }
      queue = queue.filter((op) => !versioned.some((candidate) => candidate.id === op.id && answers?.get(candidate.context!.contentVersion)?.status === "quarantined"));
    }

    const remaining: OutboxOperation[] = [];
    const newDeadLetters: DeadLetter[] = [];
    let sent = 0;
    let stopped = false;

    for (const op of queue) {
      // P04: never replay another account's op under this credential (and a
      // signed-out flush sends nothing); it stays queued for its owner.
      if (scoped && (!deps.accountId || op.context?.accountId !== deps.accountId)) {
        remaining.push(op);
        continue;
      }
      if (blockedIds.has(op.id)) {
        remaining.push(op);
        continue;
      }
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

      // P04: an op the SERVER keeps refusing with 5xx is parked (visible in
      // the dead-letter list) instead of blocking every later op forever: a
      // deterministic server failure never heals by resending. Server-side
      // reconciliation (the unclaimed-completion sweeper for a lesson
      // completion) owns it from here. Network failures and 401/408/429
      // (credential / pacing, not the op) never count toward parking.
      const serverFailures = !networkError && status >= 500 ? (op.serverFailures ?? 0) + 1 : op.serverFailures ?? 0;
      if (!networkError && status >= 500 && serverFailures >= maxServerAttempts) {
        newDeadLetters.push({
          ...attempted,
          serverFailures,
          lastFailure: "server",
          error: `HTTP ${status} (parked after ${serverFailures} server failures)`,
          deadLetteredAt: now(),
        });
        continue;
      }

      // Transient failure (offline / 5xx / 401 / 408 / 429): keep + stop draining to
      // preserve order. Everything after this op is retried next flush.
      remaining.push({
        ...attempted,
        lastFailure: networkError ? "network" : "server",
        ...(serverFailures > 0 ? { serverFailures } : {}),
      });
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
    ...(owner ? { context: { sessionId, learnerId: owner.learnerId, tutorSlug: owner.tutorSlug, mode: owner.mode, ...(owner.contentVersion ? { contentVersion: owner.contentVersion } : {}) } } : {}),
  });
}

/** Whose finished lesson a queued completion is (device-local, never sent). */
export interface LessonShellCompletionOwner {
  learnerId: string;
  tutorSlug: string;
  mode: string;
  /** F1: the served content version — the flush revalidates it via
   * /api/learning/content/revalidate before replaying the completion, so a
   * lesson quarantined while the device was offline is set aside, not scored. */
  contentVersion?: string;
}

/**
 * P04: how long, and through how many server refusals, a finished lesson's
 * queued completion may take over its tutor's screen on return. Past either
 * bound the op keeps replaying in the background (until parked) but the
 * learner gets a fresh lesson — a completion that cannot land must never
 * lock them out of learning.
 */
export const PENDING_COMPLETION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const PENDING_COMPLETION_MAX_SERVER_FAILURES = 3;

/**
 * P04: the most recent queued completion of THIS learner's lesson with THIS
 * tutor in THIS mode — a lesson the device finished whose claim the server
 * has not confirmed (the queue drops the op on the server's 2xx) — or null.
 * Ops queued without an owner (older builds) are never guessed at; an op the
 * learner set aside, one older than PENDING_COMPLETION_MAX_AGE_MS, or one the
 * server already refused PENDING_COMPLETION_MAX_SERVER_FAILURES times is not
 * brought back (it still replays in the background; the server's
 * unclaimed-completion sweeper finishes it otherwise).
 */
export async function pendingLessonShellCompletion(
  outbox: OfflineOutbox,
  owner: LessonShellCompletionOwner,
  now: number = Date.now(),
): Promise<string | null> {
  const mine = (await outbox.list()).filter(
    (op) =>
      op.kind === "lessonshell.complete" &&
      op.context?.learnerId === owner.learnerId &&
      op.context?.tutorSlug === owner.tutorSlug &&
      op.context?.mode === owner.mode &&
      typeof op.context?.sessionId === "string" &&
      op.id === lessonShellCompletionOpId(op.context.sessionId) &&
      !op.context?.setAsideAt &&
      now - op.queuedAt < PENDING_COMPLETION_MAX_AGE_MS &&
      (op.serverFailures ?? 0) < PENDING_COMPLETION_MAX_SERVER_FAILURES,
  );
  return mine.length > 0 ? mine[mine.length - 1].context!.sessionId : null;
}

/**
 * P04: the learner left a finished-but-unconfirmed lesson (or started a new
 * one): stop bringing it back to the screen. The queued completion itself
 * stays and keeps replaying — nothing the learner did is dropped.
 */
export function setAsideLessonShellCompletion(outbox: OfflineOutbox, sessionId: string, now: number = Date.now()): Promise<boolean> {
  return outbox.annotate(lessonShellCompletionOpId(sessionId), { setAsideAt: String(now) });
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

/**
 * Queue one lesson-shell teaching event (teaching_cursor, teaching_variant_chosen,
 * assistance) for a later flush to the same /event route the live call uses.
 * The clientEventId is the idempotency key, so a replay stores one row.
 */
export function queueLessonShellTeachingEvent(
  outbox: OfflineOutbox,
  sessionId: string,
  body: {
    eventType: string;
    stepId?: string;
    payload?: Record<string, unknown>;
    clientEventId: string;
  },
): Promise<OutboxOperation> {
  return outbox.enqueue({
    id: `lesson-shell-event:${sessionId}:${body.clientEventId}`,
    kind: "lesson-shell.event",
    endpoint: `/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/event`,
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
