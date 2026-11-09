/**
 * Typed event bus. publish() persists the event to event_log (the durable spine — and, C10, the
 * committed OUTBOX for the durable transport), mirrors it to the optional distributed transport
 * (P4 — NATS, cross-instance fan-out), then fans out to in-process subscribers. The write is never
 * rolled back; a transport failure leaves the row `pending` for drainEventOutbox, and a subscriber
 * failure is isolated per handler but REPORTED (DispatchOutcome), never swallowed.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { PgTransaction } from "drizzle-orm/pg-core";
import type { Db } from "../db/client";
import { eventLog } from "../db/schema";
import { EVENTS, type AivoEvent, type EventName } from "./types";
import {
  type EventTransport,
  subjectFor,
  encodeEvent,
  decodeEvent,
  requiredTransportContract,
  transportMeetsContract,
} from "./transport";

export type Subscriber = (db: Db, event: AivoEvent) => Promise<void> | void;

/**
 * Thrown by a durable consumer (events/durable.ts) when the event's work is
 * still pending AND was NOT parked in the dead-letter queue — a DB error in the
 * handler whose dead-letter persistence also failed, or a claim that could not
 * be recorded. Dispatch reports it as `retryable: true`, and the transport
 * bridge re-throws so a durable broker negative-acks and redelivers. A
 * successfully dead-lettered event is NOT retryable on the wire (its work is
 * retained in the DLQ for explicit replay).
 */
export class ConsumerRetryableFailure extends Error {
  readonly consumerId: string;
  readonly eventId: string;
  readonly reason: string;
  constructor(consumerId: string, eventId: string, reason: string, cause?: unknown) {
    super(`consumer "${consumerId}" has retryable work for event ${eventId}: ${reason}`, { cause });
    this.name = "ConsumerRetryableFailure";
    this.consumerId = consumerId;
    this.eventId = eventId;
    this.reason = reason;
  }
}

export interface DispatchFailure {
  eventId: string;
  eventType: EventName;
  /** Set when the failing handler is a durable consumer. */
  consumerId?: string;
  /** True when the work is NOT retained anywhere durable and must be redelivered. */
  retryable: boolean;
  error: string;
}

/** What local dispatch actually did — failures are reported, never swallowed. */
export interface DispatchOutcome {
  handlers: number;
  failures: DispatchFailure[];
}

/**
 * Bus state is process-wide (globalThis), NOT module-scoped: `next dev`
 * can instantiate a fresh copy of this module per on-demand route
 * compilation, and with the db/bootstrap singleton also process-wide the
 * transport is only wired ONCE — a module-scoped bus in a later copy would
 * publish with no transport (events never reach JetStream) and no
 * subscribers. Same pattern as db/client.ts.
 */
interface BusState {
  subscribers: Map<EventName, Subscriber[]>;
  transport: EventTransport | null;
}
const state: BusState = ((globalThis as { __aivoWebBus?: BusState }).__aivoWebBus ??= {
  subscribers: new Map(),
  transport: null,
});

export function subscribe(type: EventName, handler: Subscriber): void {
  const list = state.subscribers.get(type) ?? [];
  list.push(handler);
  state.subscribers.set(type, list);
}

/** Active distributed transport, or null for in-process only (the default). */
export function setTransport(t: EventTransport | null): void {
  state.transport = t;
}
export function getActiveTransport(): EventTransport | null {
  return state.transport;
}

export interface PublishInput<T = Record<string, unknown>> {
  type: EventName;
  tenantId: string;
  subjectId?: string;
  source?: string;
  payload: T;
}

/* ---------------------------------------------------------------------------------------------- *
 * Committed-outbox invariant for CHAINED events (C10 fix round 1).
 *
 * A durable consumer's handler runs on the effect TRANSACTION (events/durable.ts) and every real
 * consumer that chains events — homework mastery → MASTERY_UPDATED / XP_EARNED, brain-cloned →
 * DECISION_TRACED, the IEP orchestrator / readiness / recommendations — calls publish() on that
 * transaction. Mirroring such an event to the broker while the transaction is open would put a
 * frame on the wire for a row that may never commit (the handler throws after the publish, or
 * the claim was lost to another worker): other instances would consume an event with no
 * event_log row, and the retried attempt would publish it AGAIN under a new id that no claim can
 * de-dupe. So a publish on a transaction inserts the row and DEFERS the mirror: the durable layer
 * runs the transaction inside `runWithDeferredOutbox`, and only the events of a transaction that
 * COMMITTED are handed to `mirrorCommittedEvents`. A rolled-back transaction discards its
 * deferred list (its rows are gone too). A nested scope (a chained event's own durable consumer,
 * running as a savepoint inside the outer transaction) folds its events into the parent when the
 * savepoint resolves, so nothing is mirrored before the OUTERMOST commit. A transaction publish
 * with no scope at all (a service running its own `db.transaction`) simply leaves the row
 * `pending` for drainEventOutbox / the periodic recovery cycle — deferred, never phantom.
 * ---------------------------------------------------------------------------------------------- */

interface DeferredOutboxScope {
  events: AivoEvent[];
  parent: DeferredOutboxScope | null;
}
const deferredOutbox = new AsyncLocalStorage<DeferredOutboxScope>();

/**
 * True when the handle is a drizzle transaction (pglite or postgres-js — both extend PgTransaction),
 * i.e. its writes are NOT yet visible to other connections or the broker's consumers.
 */
export function isTransactionDb(db: Db): boolean {
  if (db instanceof PgTransaction) return true;
  // Defensive: a second drizzle copy (bundler duplication) breaks instanceof; every drizzle
  // transaction carries the savepoint depth as `nestedIndex`, a plain database never does.
  return typeof (db as unknown as { nestedIndex?: unknown }).nestedIndex === "number";
}

/**
 * Run `fn` (which wraps ONE database transaction) with a deferred-outbox scope. Resolves with
 * the events published on transactions inside it — to be mirrored by the caller now that they
 * are committed — or with an empty list when this scope is nested inside another (the parent
 * mirrors after the outermost commit). Rejects (discarding the list) when `fn` rejects.
 */
export async function runWithDeferredOutbox<T>(fn: () => Promise<T>): Promise<{ result: T; committed: AivoEvent[] }> {
  const parent = deferredOutbox.getStore() ?? null;
  const scope: DeferredOutboxScope = { events: [], parent };
  const result = await deferredOutbox.run(scope, fn);
  if (parent) {
    parent.events.push(...scope.events);
    return { result, committed: [] };
  }
  return { result, committed: scope.events };
}

export interface MirrorOutcome {
  published: number;
  pending: number;
  local: number;
}

/**
 * Mirror events whose event_log rows are now COMMITTED to the durable transport. `db` must be a
 * plain (auto-commit) handle: on a transaction the rows may still roll back, so nothing is sent
 * and every row is left `pending` for the outbox drain.
 */
export async function mirrorCommittedEvents(db: Db, events: AivoEvent[]): Promise<MirrorOutcome> {
  const outcome: MirrorOutcome = { published: 0, pending: 0, local: 0 };
  if (events.length === 0) return outcome;
  if (isTransactionDb(db)) {
    outcome.pending = events.length;
    return outcome;
  }
  for (const event of events) {
    const r = await mirrorToTransport(db, event);
    outcome[r]++;
  }
  return outcome;
}

/**
 * Run the in-process subscribers for an event. Isolated per handler — one
 * failing handler never prevents the others from running — but every failure
 * is REPORTED in the outcome (with whether it is retryable), never swallowed.
 * Exported so the durable-consumer layer and the transport bridge share one
 * fan-out code path.
 */
export async function dispatchLocal(db: Db, event: AivoEvent): Promise<DispatchOutcome> {
  const handlers = state.subscribers.get(event.type) ?? [];
  const failures: DispatchFailure[] = [];
  for (const handler of handlers) {
    try {
      await handler(db, event);
    } catch (err) {
      const retryable = err instanceof ConsumerRetryableFailure;
      failures.push({
        eventId: event.id,
        eventType: event.type,
        consumerId: retryable ? err.consumerId : undefined,
        retryable,
        error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
      });
      console.error(
        `[events] subscriber for ${event.type} (${event.id}) failed${retryable ? " — RETRYABLE work retained" : ""}:`,
        err,
      );
    }
  }
  return { handlers: handlers.length, failures };
}

/**
 * Mirror one committed event_log row to the durable transport and, when the
 * REQUIRED contract acknowledged it, mark the row published. A publish on a
 * fallback transport (core NATS under a JetStream requirement) is best-effort
 * fan-out only: the row stays `pending` so the drain re-publishes it once the
 * required contract is active. Errors are recorded on the row, never thrown.
 */
async function mirrorToTransport(db: Db, event: AivoEvent): Promise<"published" | "pending" | "local"> {
  const durableRequired = requiredTransportContract() !== "in_process";
  const t = state.transport;
  if (!t) return durableRequired ? "pending" : "local";
  try {
    await t.publish(subjectFor(event.type), encodeEvent(event));
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error(`[events] transport publish for ${event.type} (${event.id}) failed; retained in outbox:`, err);
    try {
      await db
        .update(eventLog)
        .set({ publishAttempts: sql`${eventLog.publishAttempts} + 1`, lastPublishError: msg })
        .where(eq(eventLog.id, event.id));
    } catch (recordErr) {
      console.error(`[events] could not record publish failure for ${event.id}:`, recordErr);
    }
    return "pending";
  }
  if (!durableRequired) return "local"; // a wired transport with no durable requirement: fan-out only
  if (!transportMeetsContract()) {
    // Delivered on a FALLBACK contract: not durable by the declared standard.
    return "pending";
  }
  try {
    await db
      .update(eventLog)
      .set({ transportStatus: "published", publishedAt: new Date(), publishAttempts: sql`${eventLog.publishAttempts} + 1`, lastPublishError: "" })
      .where(and(eq(eventLog.id, event.id), eq(eventLog.transportStatus, "pending")));
    return "published";
  } catch (err) {
    // The broker has it; the bookkeeping did not commit. The drain will
    // re-publish (consumers dedupe by event id) — at-least-once, never lost.
    console.error(`[events] could not mark ${event.id} published; drain will re-publish:`, err);
    return "pending";
  }
}

export async function publish<T extends Record<string, unknown>>(db: Db, input: PublishInput<T>): Promise<AivoEvent<T>> {
  const transportStatus = requiredTransportContract() === "in_process" ? "local" : "pending";
  const [row] = await db
    .insert(eventLog)
    .values({
      tenantId: input.tenantId,
      type: input.type,
      source: input.source ?? "system",
      subjectId: input.subjectId ?? "",
      payload: input.payload,
      transportStatus,
    })
    .returning();

  const event: AivoEvent<T> = {
    id: row.id,
    type: input.type,
    tenantId: input.tenantId,
    subjectId: input.subjectId ?? "",
    source: input.source ?? "system",
    payload: input.payload,
    occurredAt: row.occurredAt,
  };

  // The event_log row is the committed outbox. Mirror to the durable transport;
  // a broker outage leaves the row pending for drainEventOutbox — the write is
  // never rolled back and the publication is never silently dropped.
  if (isTransactionDb(db)) {
    // NOT committed yet: never put a frame on the wire for a row that may roll
    // back. Defer to the enclosing durable scope (mirrored after ITS commit) or,
    // with no scope, leave the row `pending` for the outbox drain.
    deferredOutbox.getStore()?.events.push(event as AivoEvent);
  } else {
    await mirrorToTransport(db, event as AivoEvent);
  }

  // Local subscribers run on the same handle: inside a transaction their effects
  // commit or roll back WITH the publishing effect (chained consumers become
  // savepoints of the outer transaction).
  const outcome = await dispatchLocal(db, event as AivoEvent);
  if (outcome.failures.length > 0) {
    console.error(
      `[events] ${outcome.failures.length}/${outcome.handlers} local handler(s) failed for ${event.type} (${event.id}); ` +
        `${outcome.failures.filter((f) => f.retryable).length} retryable`,
    );
  }
  return event;
}

export interface OutboxDrainResult {
  scanned: number;
  published: number;
  failed: number;
  /** Rows left pending because the required transport contract is not active. */
  skipped: number;
  /**
   * Pending rows past the publish-attempt cap that this pass did NOT scan
   * (poison rows the broker keeps rejecting). They stay pending with their
   * last error and are only re-attempted with `retryStuck`.
   */
  stuck: number;
  reason?: string;
}

/** Publish attempts after which a pending outbox row is treated as stuck. EVENTS_OUTBOX_MAX_ATTEMPTS, default 50, floor 2. */
export function outboxMaxPublishAttempts(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.EVENTS_OUTBOX_MAX_ATTEMPTS ?? 50);
  return Number.isFinite(n) ? Math.max(2, Math.floor(n)) : 50;
}

/**
 * Re-publish committed events the required transport never acknowledged
 * (broker outage, crash between DB commit and publish, process restart).
 * Runs only when the REQUIRED contract is active — publishing onto a fallback
 * would mark nothing and just add noise. No row lock is held across the
 * publish: a transport fan-out can synchronously run local consumers that
 * query the same database, and holding a transaction there deadlocks a
 * single-connection store. Two instances draining at once may therefore
 * publish a row twice (the conditional `pending → published` update commits
 * once); that is the at-least-once contract, and consumers dedupe by event id.
 * Returns exact counts; a failure stays pending with its error.
 *
 * Poison rows (C10 fix 2): the scan is ordered by publish attempts FIRST, so a
 * row the broker rejects every time (payload over max_payload, subject no
 * longer captured by the stream) sinks behind every newer row instead of
 * filling the batch and starving it; rows past `maxAttempts` are left out of
 * the scan altogether, counted as `stuck` and logged, and re-attempted only
 * when the caller passes `retryStuck` (the recovery cycle does so every Nth
 * cycle). Nothing is ever marked published without the broker's ack.
 */
export async function drainEventOutbox(
  db: Db,
  options: { limit?: number; maxAttempts?: number; retryStuck?: boolean } = {},
): Promise<OutboxDrainResult> {
  const limit = Math.max(1, Math.min(1000, options.limit ?? 200));
  const maxAttempts = Math.max(2, options.maxAttempts ?? outboxMaxPublishAttempts());
  if (requiredTransportContract() === "in_process") {
    return { scanned: 0, published: 0, failed: 0, skipped: 0, stuck: 0, reason: "in_process_default" };
  }
  const t = state.transport;
  if (!t || !transportMeetsContract()) {
    const pending = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(eventLog)
      .where(eq(eventLog.transportStatus, "pending"));
    return {
      scanned: 0,
      published: 0,
      failed: 0,
      skipped: pending[0]?.n ?? 0,
      stuck: 0,
      reason: t ? "required transport contract not active" : "no transport connected",
    };
  }
  const scanFilter = options.retryStuck
    ? eq(eventLog.transportStatus, "pending")
    : and(eq(eventLog.transportStatus, "pending"), lt(eventLog.publishAttempts, maxAttempts));
  const rows = await db
    .select()
    .from(eventLog)
    .where(scanFilter)
    .orderBy(asc(eventLog.publishAttempts), asc(eventLog.occurredAt), asc(eventLog.id))
    .limit(limit);
  let stuck = 0;
  if (!options.retryStuck) {
    const stuckRows = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(eventLog)
      .where(and(eq(eventLog.transportStatus, "pending"), gte(eventLog.publishAttempts, maxAttempts)));
    stuck = stuckRows[0]?.n ?? 0;
    if (stuck > 0) {
      const sample = await db
        .select({ id: eventLog.id, type: eventLog.type, publishAttempts: eventLog.publishAttempts, lastPublishError: eventLog.lastPublishError })
        .from(eventLog)
        .where(and(eq(eventLog.transportStatus, "pending"), gte(eventLog.publishAttempts, maxAttempts)))
        .orderBy(asc(eventLog.occurredAt))
        .limit(5);
      console.error(
        `[events] outbox drain: ${stuck} pending row(s) STUCK past ${maxAttempts} publish attempts (not scanned this pass): ` +
          sample.map((r) => `${r.type}#${r.id} attempts=${r.publishAttempts} error=${JSON.stringify(r.lastPublishError)}`).join("; "),
      );
    }
  }
  let published = 0;
  let failed = 0;
  for (const row of rows) {
    const event: AivoEvent = {
      id: row.id,
      type: row.type as EventName,
      tenantId: row.tenantId,
      subjectId: row.subjectId,
      source: row.source,
      payload: (row.payload ?? {}) as Record<string, unknown>,
      occurredAt: row.occurredAt,
    };
    try {
      await t.publish(subjectFor(event.type), encodeEvent(event));
      await db
        .update(eventLog)
        .set({ transportStatus: "published", publishedAt: new Date(), publishAttempts: sql`${eventLog.publishAttempts} + 1`, lastPublishError: "" })
        .where(and(eq(eventLog.id, row.id), eq(eventLog.transportStatus, "pending")));
      published++;
    } catch (err) {
      failed++;
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      try {
        await db
          .update(eventLog)
          .set({ publishAttempts: sql`${eventLog.publishAttempts} + 1`, lastPublishError: msg })
          .where(eq(eventLog.id, row.id));
      } catch (recordErr) {
        console.error(`[events] outbox drain: could not record publish failure for ${row.id}:`, recordErr);
      }
      console.error(`[events] outbox drain: publish of ${row.type} (${row.id}) failed; still pending:`, err);
    }
  }
  return { scanned: rows.length, published, failed, skipped: 0, stuck };
}

/**
 * Consumer side: bridge events arriving from the transport into the local
 * subscribers. Used by an instance that should react to events published by
 * OTHER instances. Does NOT re-persist (event_log is shared) and does NOT
 * re-publish (no loop). Resolves with the bind count; REJECTS if any
 * subscription could not be bound so the caller never declares the transport
 * active on a partial bind. A delivery whose durable consumers left retryable
 * work rejects the transport handler (JetStream nak → redelivery); the
 * in-memory de-dupe remembers an id only after a delivery with no retryable
 * failure, so the redelivery is not dropped.
 */
export async function bridgeFromTransport(
  db: Db,
  t: EventTransport | null = state.transport,
): Promise<{ bound: number; expected: number }> {
  const types = Object.values(EVENTS);
  if (!t) return { bound: 0, expected: types.length };
  const seen = new Set<string>();
  const remember = (id: string): void => {
    if (seen.size > 10_000) seen.clear(); // bounded — avoids unbounded growth
    seen.add(id);
  };
  let bound = 0;
  for (const type of types) {
    await t.subscribe(subjectFor(type), async (data) => {
      const event = decodeEvent(data);
      if (seen.has(event.id)) return;
      const outcome = await dispatchLocal(db, event);
      const retryable = outcome.failures.filter((f) => f.retryable);
      if (retryable.length > 0) {
        throw new Error(
          `event ${event.id} (${event.type}) left retryable work in ${retryable.map((f) => f.consumerId ?? "?").join(",")}: ${retryable.map((f) => f.error).join("; ")}`,
        );
      }
      remember(event.id);
    });
    bound++;
  }
  return { bound, expected: types.length };
}

/** Test/bootstrap helper — clear all subscribers (avoids cross-test bleed). */
export function _resetSubscribers(): void {
  state.subscribers.clear();
}
