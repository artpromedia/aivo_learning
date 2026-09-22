/**
 * Durable, idempotent event consumers + dead-letter queue.
 *
 * The bus (events/bus.ts) gives an at-least-once delivery: a redelivered event re-runs subscribers
 * and a throwing plain subscriber is only reported. For consumers whose side-effects must happen
 * once logically and must never be silently dropped — crisis notifications, mastery write-back,
 * billing — `subscribeDurable` wraps a handler with (C10):
 *
 *   1. Atomic claim         — ONE conditional upsert on the unique (consumerId, eventId) key of
 *                             `event_consumer_claims`. Exactly one worker acquires it; the others
 *                             skip. A lost lease (crash mid-handler) is recoverable from the stored
 *                             envelope after `leaseExpiresAt` (recoverRetryableClaims). The
 *                             pre-C10 idempotency ledger `event_consumer_offsets` — the one ledger
 *                             that spans both eras, and the only one a legacy (check-then-handle)
 *                             worker writes — is consulted FIRST: an existing offset is
 *                             `processed`, whether or not a claim row exists (fix round 3).
 *   2. One transaction       — the handler's domain effect, the `event_consumer_offsets` row and
 *                             the claim's `processed` transition commit together, or not at all.
 *   3. Bounded retry         — re-run the handler up to `maxAttempts` (cumulative across
 *                             redeliveries) with exponential backoff.
 *   4. Dead-letter on fail   — after the last attempt, the COMPLETE immutable envelope (original
 *                             subjectId, source, occurredAt, tenant) is parked in
 *                             `event_dead_letters` in the same transaction that marks the claim
 *                             `dead`. If that persistence fails the claim stays retryable and the
 *                             consumer reports ConsumerRetryableFailure so the transport redelivers.
 *   5. Scoped replay         — replayDeadLetter() replays ONE intended consumer for a dead letter
 *                             scoped by tenant + consumer, with an explicit success/failure result;
 *                             the offset and the resolution are recorded only when the effect
 *                             committed.
 *
 * ADDITIVE: existing `subscribe()` callers are untouched. The env kill-switch
 * `EVENTS_DURABLE_CONSUMERS=off` degrades a durable consumer to a plain single-shot handler
 * (escape hatch for incident response).
 */
import { and, asc, desc, eq, gte, inArray, lt, lte, notExists, or, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { eventConsumerClaims, eventConsumerOffsets, eventDeadLetters, eventLog } from "../db/schema";
import { ConsumerRetryableFailure, mirrorCommittedEvents, runWithDeferredOutbox, subscribe, type Subscriber } from "./bus";
import type { AivoEvent, EventName } from "./types";

export interface DurableConsumerOptions {
  /** Max handler attempts (cumulative across redeliveries) before dead-lettering. Default 3. */
  maxAttempts?: number;
  /** Base backoff in ms; attempt n waits baseDelayMs * 2^(n-1). Default 50. Set 0 in tests. */
  baseDelayMs?: number;
  /** Claim lease; a claim older than this with no outcome is recoverable. Default 60s. */
  leaseMs?: number;
}

const DEFAULTS: Required<DurableConsumerOptions> = { maxAttempts: 3, baseDelayMs: 50, leaseMs: 60_000 };

function durableEnabled(): boolean {
  return (process.env.EVENTS_DURABLE_CONSUMERS ?? "on").toLowerCase() !== "off";
}

const sleep = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();

const errText = (err: unknown): string => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));

/* ---------------------------------------------------------------------------------------------- *
 * Consumer registry — process-wide, so replay can target the ONE intended consumer by id.
 * ---------------------------------------------------------------------------------------------- */

export interface RegisteredConsumer {
  consumerId: string;
  type: EventName;
  handler: Subscriber;
  options: Required<DurableConsumerOptions>;
}
interface RegistryState {
  /** consumerId → eventType → registration. A consumer id may serve several event types. */
  consumers: Map<string, Map<EventName, RegisteredConsumer>>;
}
const registry: RegistryState = ((globalThis as { __aivoWebDurableRegistry?: RegistryState }).__aivoWebDurableRegistry ??= {
  consumers: new Map(),
});

export function getRegisteredConsumer(consumerId: string, type: EventName): RegisteredConsumer | null {
  return registry.consumers.get(consumerId)?.get(type) ?? null;
}
export function listRegisteredConsumerIds(): string[] {
  return [...registry.consumers.keys()].sort();
}
/** Test helper — forget every registration (pairs with bus._resetSubscribers). */
export function _resetDurableRegistry(): void {
  registry.consumers.clear();
}

/* ---------------------------------------------------------------------------------------------- *
 * Envelope codec — the complete immutable event, stored as JSON on claims and dead letters.
 * ---------------------------------------------------------------------------------------------- */

export interface StoredEnvelope {
  id: string;
  type: string;
  tenantId: string;
  subjectId: string;
  source: string;
  payload: Record<string, unknown>;
  occurredAt: string;
}

export function toEnvelope(event: AivoEvent): StoredEnvelope {
  return {
    id: event.id,
    type: event.type,
    tenantId: event.tenantId,
    subjectId: event.subjectId,
    source: event.source,
    payload: (event.payload ?? {}) as Record<string, unknown>,
    occurredAt: event.occurredAt.toISOString(),
  };
}

/** Rebuild an event from a stored envelope. Returns null when the envelope is not complete. */
export function fromEnvelope(raw: unknown): AivoEvent | null {
  const e = raw as Partial<StoredEnvelope> | null | undefined;
  if (!e || typeof e !== "object") return null;
  if (typeof e.id !== "string" || !e.id || typeof e.type !== "string" || !e.type || typeof e.tenantId !== "string" || !e.tenantId) {
    return null;
  }
  if (typeof e.subjectId !== "string" || typeof e.source !== "string" || typeof e.occurredAt !== "string") return null;
  const occurredAt = new Date(e.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return null;
  return {
    id: e.id,
    type: e.type as EventName,
    tenantId: e.tenantId,
    subjectId: e.subjectId,
    source: e.source,
    payload: (e.payload ?? {}) as Record<string, unknown>,
    occurredAt,
  };
}

/* ---------------------------------------------------------------------------------------------- *
 * Claim + process
 * ---------------------------------------------------------------------------------------------- */

export type ConsumerOutcome =
  /** The domain effect committed in this call (offset + claim `processed` in the same transaction). */
  | { status: "processed"; attempts: number }
  /** Already processed earlier — skipped (idempotent). */
  | { status: "skipped_processed" }
  /** Another worker holds a live lease on this (consumer, event) — skipped. */
  | { status: "skipped_claimed" }
  /** Dead-lettered earlier; only an explicit replay re-opens it — skipped. */
  | { status: "skipped_dead" }
  /** Attempts exhausted in this call AND the dead letter was persisted (work retained in the DLQ). */
  | { status: "dead_lettered"; attempts: number; error: string; deadLetterId: string }
  /** Work is still pending and NOT parked anywhere terminal — must be redelivered / recovered. */
  | { status: "retryable"; attempts: number; error: string; reason: "handler_failed" | "dlq_persist_failed" | "claim_persist_failed" };

class ClaimLostError extends Error {
  constructor(consumerId: string, eventId: string) {
    super(`claim on (${consumerId}, ${eventId}) was taken over before commit`);
    this.name = "ClaimLostError";
  }
}

/**
 * The offset row for (consumer, event) already existed when the effect transaction tried to
 * record it — another writer (a legacy check-then-handle worker on an older build, or a legacy
 * offset that appeared between the pre-check and the insert) has committed this effect. The
 * transaction that observes it rolls back so the effect happens once logically.
 */
class OffsetAlreadyRecordedError extends Error {
  constructor(consumerId: string, eventId: string) {
    super(`offset for (${consumerId}, ${eventId}) was already recorded by another writer`);
    this.name = "OffsetAlreadyRecordedError";
  }
}

/** True when the pre-C10/legacy idempotency ledger already records (consumer, event) as processed. */
async function offsetRecorded(db: Db, consumerId: string, eventId: string): Promise<boolean> {
  const o = eventConsumerOffsets;
  const [row] = await db
    .select({ id: o.id })
    .from(o)
    .where(and(eq(o.consumerId, consumerId), eq(o.eventId, eventId)))
    .limit(1);
  return Boolean(row);
}

/**
 * Best-effort: make the claims table agree with a legacy offset (a `processed` claim with no
 * token and no attempts — the same shape migration 0065 backfills). A retryable claim row for
 * the same key (failed / expired lease) is converged onto `processed` so the recovery sweep
 * stops re-scanning it; a live lease or a `dead` claim is left alone (the replay path resolves
 * the dead letter as `already_processed`). Never throws.
 */
async function healClaimFromOffset(db: Db, consumerId: string, event: AivoEvent): Promise<void> {
  const c = eventConsumerClaims;
  const now = new Date();
  try {
    await db
      .insert(c)
      .values({
        tenantId: event.tenantId,
        consumerId,
        eventId: event.id,
        eventType: event.type,
        status: "processed",
        attempts: 0,
        claimToken: "",
        claimedAt: now,
        leaseExpiresAt: now,
        lastError: "",
        envelope: toEnvelope(event),
      })
      .onConflictDoUpdate({
        target: [c.consumerId, c.eventId],
        set: { status: "processed", lastError: "", updatedAt: now },
        setWhere: or(eq(c.status, "failed"), and(eq(c.status, "claimed"), lt(c.leaseExpiresAt, now))),
      });
  } catch (err) {
    console.error(`[events] consumer "${consumerId}" could not reconcile the claim for legacy offset ${event.id}:`, err);
  }
}

type ClaimAcquisition =
  | { kind: "acquired"; row: typeof eventConsumerClaims.$inferSelect }
  | { kind: "processed" }
  | { kind: "claimed" }
  | { kind: "dead" }
  | { kind: "error"; error: unknown };

/**
 * The atomic claim: an INSERT ... ON CONFLICT DO UPDATE whose SET applies only to a retryable
 * row (failed, or claimed with an expired lease — and, for a replay, dead). RETURNING yields the
 * row exactly when THIS call acquired it; no row means another state holds.
 *
 * The `event_consumer_offsets` ledger is read FIRST (fix round 3): an offset is written only
 * inside a committed effect transaction (this build) or by the legacy check-then-handle path
 * (pre-C10 history, or an older build during a rolling deploy), so its presence always means
 * the effect already happened — regardless of whether a claim row exists. Without this, a
 * redelivery of any event processed before the claims table existed (JetStream
 * deliver_policy=all on a first real bind, a stream reset, a replay of a legacy dead letter)
 * inserted a fresh claim and re-ran the effect.
 */
async function acquireClaim(
  db: Db,
  consumerId: string,
  event: AivoEvent,
  leaseMs: number,
  opts: { replay: boolean },
): Promise<ClaimAcquisition> {
  const token = crypto.randomUUID();
  const now = new Date();
  const lease = new Date(now.getTime() + leaseMs);
  const c = eventConsumerClaims;
  const retryableStates = opts.replay
    ? or(eq(c.status, "failed"), eq(c.status, "dead"), and(eq(c.status, "claimed"), lt(c.leaseExpiresAt, now)))
    : or(eq(c.status, "failed"), and(eq(c.status, "claimed"), lt(c.leaseExpiresAt, now)));
  try {
    if (await offsetRecorded(db, consumerId, event.id)) {
      await healClaimFromOffset(db, consumerId, event);
      return { kind: "processed" };
    }
    const [row] = await db
      .insert(c)
      .values({
        tenantId: event.tenantId,
        consumerId,
        eventId: event.id,
        eventType: event.type,
        status: "claimed",
        attempts: 0,
        claimToken: token,
        claimedAt: now,
        leaseExpiresAt: lease,
        envelope: toEnvelope(event),
      })
      .onConflictDoUpdate({
        target: [c.consumerId, c.eventId],
        set: {
          status: "claimed",
          claimToken: token,
          claimedAt: now,
          leaseExpiresAt: lease,
          updatedAt: now,
          // A replay starts a fresh attempt budget; a redelivery keeps the cumulative count.
          ...(opts.replay ? { attempts: 0 } : {}),
        },
        setWhere: retryableStates,
      })
      .returning();
    if (row) return { kind: "acquired", row };
    // No row: another state holds. The offset is the authoritative "done" signal (it commits
    // with the processed claim), so read it before classifying the claim row.
    if (await offsetRecorded(db, consumerId, event.id)) return { kind: "processed" };
    const [existing] = await db
      .select({ status: c.status })
      .from(c)
      .where(and(eq(c.consumerId, consumerId), eq(c.eventId, event.id)));
    if (!existing) return { kind: "error", error: new Error("claim row vanished after conflict") };
    if (existing.status === "processed") return { kind: "processed" };
    if (existing.status === "dead") return { kind: "dead" };
    return { kind: "claimed" };
  } catch (error) {
    return { kind: "error", error };
  }
}

/**
 * Run ONE registered consumer for an event under the claim protocol. `onCommit` (replay) runs
 * inside the commit transaction so a dead-letter resolution is recorded only with the effect.
 */
export async function processDurableEvent(
  db: Db,
  consumer: RegisteredConsumer,
  event: AivoEvent,
  ctx: { replay?: boolean; maxAttempts?: number; onCommit?: (tx: Db) => Promise<void> } = {},
): Promise<ConsumerOutcome> {
  const { consumerId, handler } = consumer;
  const { baseDelayMs, leaseMs } = consumer.options;
  const maxAttempts = Math.max(1, ctx.maxAttempts ?? consumer.options.maxAttempts);
  const replay = ctx.replay === true;

  const claim = await acquireClaim(db, consumerId, event, leaseMs, { replay });
  if (claim.kind === "processed") return { status: "skipped_processed" };
  if (claim.kind === "claimed") return { status: "skipped_claimed" };
  if (claim.kind === "dead") return { status: "skipped_dead" };
  if (claim.kind === "error") {
    console.error(`[events] consumer "${consumerId}" could not record a claim for ${event.id}; retryable:`, claim.error);
    return { status: "retryable", attempts: 0, error: errText(claim.error), reason: "claim_persist_failed" };
  }
  const { row } = claim;
  const token = row.claimToken;
  const c = eventConsumerClaims;
  const owned = and(eq(c.id, row.id), eq(c.claimToken, token), eq(c.status, "claimed"));

  let attempts = row.attempts;
  let lastErr: unknown;
  const budget = Math.max(1, maxAttempts - attempts);
  for (let i = 1; i <= budget; i++) {
    attempts++;
    try {
      // Events the handler CHAINS (publish() on the transaction) are deferred by the bus and
      // handed back here only when this transaction committed — a rolled-back attempt leaves
      // no frame on the wire (see bus.ts, "Committed-outbox invariant for CHAINED events").
      const { committed: chained } = await runWithDeferredOutbox(() =>
        db.transaction(async (tx) => {
          const txDb = tx as unknown as Db;
          await handler(txDb, event);
          const [done] = await tx
            .update(c)
            .set({ status: "processed", attempts, lastError: "", updatedAt: new Date() })
            .where(owned)
            .returning({ id: c.id });
          if (!done) throw new ClaimLostError(consumerId, event.id); // rolls back the effect
          // The claim is still ours, so the offset is inserted, never tolerated: if the row
          // already exists a LEGACY writer (older build during a rolling deploy) committed this
          // effect while our handler ran — roll ours back rather than apply it twice. (ON
          // CONFLICT waits for an in-flight conflicting insert to commit or abort first.)
          const [offset] = await tx
            .insert(eventConsumerOffsets)
            .values({ tenantId: event.tenantId, consumerId, eventId: event.id, eventType: event.type })
            .onConflictDoNothing({ target: [eventConsumerOffsets.consumerId, eventConsumerOffsets.eventId] })
            .returning({ id: eventConsumerOffsets.id });
          if (!offset) throw new OffsetAlreadyRecordedError(consumerId, event.id); // rolls back the effect
          if (ctx.onCommit) await ctx.onCommit(txDb);
        }),
      );
      if (chained.length > 0) {
        // Committed now. A mirror failure is recorded on the row (stays `pending` for the
        // drain); it never fails the consumer, whose effect is already durable.
        await mirrorCommittedEvents(db, chained);
      }
      return { status: "processed", attempts };
    } catch (err) {
      lastErr = err;
      if (err instanceof ClaimLostError) {
        // Another worker owns it now; our effect rolled back. Nothing to record.
        return { status: "skipped_claimed" };
      }
      if (err instanceof OffsetAlreadyRecordedError) {
        // The legacy ledger says the effect is done; ours rolled back. Close our claim as
        // processed (best-effort — the lease expiry + offset pre-check converge it otherwise).
        try {
          await db.update(c).set({ status: "processed", attempts, lastError: err.message, updatedAt: new Date() }).where(owned);
        } catch (recErr) {
          console.error(`[events] consumer "${consumerId}" could not close the claim for ${event.id} after a legacy offset:`, recErr);
        }
        return { status: "skipped_processed" };
      }
      // Record the attempt on the claim (keeps the lease; between in-process retries the
      // claim stays ours). If even this fails the lease expiry keeps it recoverable.
      try {
        await db.update(c).set({ attempts, lastError: errText(err), updatedAt: new Date() }).where(owned);
      } catch (recErr) {
        console.error(`[events] consumer "${consumerId}" could not record attempt ${attempts} for ${event.id}:`, recErr);
      }
      if (i < budget) await sleep(baseDelayMs * 2 ** (i - 1));
    }
  }

  // Exhausted: park the COMPLETE envelope in the DLQ and mark the claim dead — together.
  const error = errText(lastErr);
  try {
    const deadLetterId = await db.transaction(async (tx) => {
      const [dl] = await tx
        .insert(eventDeadLetters)
        .values({
          tenantId: event.tenantId,
          consumerId,
          eventId: event.id,
          eventType: event.type,
          payload: (event.payload ?? {}) as Record<string, unknown>,
          error,
          attempts,
          status: "pending",
          subjectId: event.subjectId,
          source: event.source,
          occurredAt: event.occurredAt,
          envelope: toEnvelope(event),
          lastAttemptAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [eventDeadLetters.consumerId, eventDeadLetters.eventId],
          targetWhere: sql`${eventDeadLetters.status} = 'pending'`,
          set: { error, attempts, lastAttemptAt: new Date(), envelope: toEnvelope(event), subjectId: event.subjectId },
        })
        .returning({ id: eventDeadLetters.id });
      const [dead] = await tx
        .update(c)
        .set({ status: "dead", attempts, lastError: error, updatedAt: new Date() })
        .where(owned)
        .returning({ id: c.id });
      if (!dead) throw new ClaimLostError(consumerId, event.id);
      return dl.id;
    });
    console.error(
      `[events] consumer "${consumerId}" dead-lettered ${event.type} (${event.id}) after ${attempts} attempts:`,
      lastErr,
    );
    return { status: "dead_lettered", attempts, error, deadLetterId };
  } catch (dlErr) {
    if (dlErr instanceof ClaimLostError) return { status: "skipped_claimed" };
    // DLQ persistence failed: the work is NOT parked anywhere terminal. Leave the claim
    // `failed` (retryable) and report it so the transport redelivers / recovery re-runs.
    try {
      await db.update(c).set({ status: "failed", attempts, lastError: error, updatedAt: new Date() }).where(owned);
    } catch (recErr) {
      console.error(`[events] consumer "${consumerId}" could not mark claim failed for ${event.id} (lease expiry recovers it):`, recErr);
    }
    console.error(`[events] FAILED to dead-letter ${event.type} (${event.id}) for "${consumerId}"; work retained retryable:`, dlErr);
    return { status: "retryable", attempts, error: `${error} (dead-letter persistence failed: ${errText(dlErr)})`, reason: "dlq_persist_failed" };
  }
}

/**
 * Register a durable, idempotent subscriber for `type` under the stable identity `consumerId`.
 * The consumerId must be unique + stable per logical consumer (it is the claim namespace);
 * changing it replays history. Returns nothing — wiring matches the existing `subscribe()`
 * ergonomics. The handler receives the TRANSACTION the effect commits in.
 */
export function subscribeDurable(
  type: EventName,
  consumerId: string,
  handler: Subscriber,
  options: DurableConsumerOptions = {},
): void {
  const registration: RegisteredConsumer = { consumerId, type, handler, options: { ...DEFAULTS, ...options } };
  const byType = registry.consumers.get(consumerId) ?? new Map<EventName, RegisteredConsumer>();
  byType.set(type, registration);
  registry.consumers.set(consumerId, byType);

  const wrapped: Subscriber = async (db, event) => {
    if (!durableEnabled()) {
      // Escape hatch: behave like a plain best-effort subscriber.
      const { committed: chained } = await runWithDeferredOutbox(() =>
        db.transaction(async (tx) => {
          await handler(tx as unknown as Db, event);
          try {
            await tx.transaction(async (offsetTx) => {
              await offsetTx.insert(eventConsumerOffsets)
                .values({ tenantId: event.tenantId, consumerId, eventId: event.id, eventType: event.type })
                .onConflictDoNothing({ target: [eventConsumerOffsets.consumerId, eventConsumerOffsets.eventId] });
            });
          } catch (offsetError) {
            console.error(`[events] consumer "${consumerId}" (plain mode) could not record the offset for ${event.id}:`, offsetError);
          }
        }),
      );
      if (chained.length > 0) await mirrorCommittedEvents(db, chained);
      return;
    }
    const outcome = await processDurableEvent(db, registration, event);
    if (outcome.status === "retryable") {
      throw new ConsumerRetryableFailure(consumerId, event.id, `${outcome.reason}: ${outcome.error}`);
    }
  };

  subscribe(type, wrapped);
}

/**
 * Recovery sweep: re-run registered consumers for claims that are `failed` or whose lease
 * expired while `claimed` (worker crash mid-handler). Runs from the stored envelope, so no
 * broker redelivery is needed (in-process mode, core NATS). Returns exact counts.
 */
export async function recoverRetryableClaims(
  db: Db,
  options: { limit?: number; now?: Date } = {},
): Promise<{ scanned: number; processed: number; deadLettered: number; retryable: number; unregistered: number; skipped: number }> {
  const now = options.now ?? new Date();
  const c = eventConsumerClaims;
  const rows = await db
    .select()
    .from(c)
    .where(or(eq(c.status, "failed"), and(eq(c.status, "claimed"), lt(c.leaseExpiresAt, now))))
    .orderBy(asc(c.createdAt))
    .limit(Math.max(1, Math.min(1000, options.limit ?? 100)));
  const result = { scanned: rows.length, processed: 0, deadLettered: 0, retryable: 0, unregistered: 0, skipped: 0 };
  for (const row of rows) {
    const event = fromEnvelope(row.envelope);
    const reg = getRegisteredConsumer(row.consumerId, row.eventType as EventName);
    if (!event || !reg) {
      result.unregistered++;
      continue;
    }
    const outcome = await processDurableEvent(db, reg, event);
    if (outcome.status === "processed") result.processed++;
    else if (outcome.status === "dead_lettered") result.deadLettered++;
    else if (outcome.status === "retryable") result.retryable++;
    else result.skipped++;
  }
  return result;
}

export interface ReconcileOptions {
  /** How far back in event_log to look (default EVENTS_RECONCILE_WINDOW_MS, 1 h). */
  windowMs?: number;
  /** Ignore events younger than this — their own dispatch is probably still claiming (default 5 s). */
  graceMs?: number;
  /** Max (consumer, event) pairs re-driven per sweep (default 100). */
  limit?: number;
  now?: Date;
}

export interface ReconcileResult {
  scanned: number;
  processed: number;
  deadLettered: number;
  retryable: number;
  skipped: number;
  /** Set when the sweep did not run. */
  reason?: "durable_consumers_off" | "no_registered_consumers";
}

/**
 * Reconcile the durable consumers against the SPINE (C10 fix round 1). A consumer whose claim
 * upsert itself failed (`claim_persist_failed`) — the database was unreachable exactly when the
 * event arrived — left no claim row, so recoverRetryableClaims (which scans claims) cannot see
 * that work; in-process and Core-NATS modes have no broker redelivery either, so it survived only
 * as a log line. This sweep re-drives, through the ordinary claim protocol, every committed
 * event_log row of a registered consumer's type that has NO claim, NO offset and NO dead letter
 * for that consumer, within a bounded window and after a short grace period. Everything goes
 * through processDurableEvent, so a concurrent live dispatch and this sweep still make one
 * logical effect (the claim decides). Legacy pre-C10 work is protected by the offset / dead-letter
 * checks and by the window.
 */
export async function reconcileUnclaimedEvents(db: Db, options: ReconcileOptions = {}): Promise<ReconcileResult> {
  const result: ReconcileResult = { scanned: 0, processed: 0, deadLettered: 0, retryable: 0, skipped: 0 };
  if (!durableEnabled()) return { ...result, reason: "durable_consumers_off" };
  const registrations = [...registry.consumers.values()].flatMap((byType) => [...byType.values()]);
  if (registrations.length === 0) return { ...result, reason: "no_registered_consumers" };

  const now = options.now ?? new Date();
  const windowMs = Math.max(0, options.windowMs ?? Number(process.env.EVENTS_RECONCILE_WINDOW_MS ?? 3_600_000));
  const graceMs = Math.max(0, options.graceMs ?? 5_000);
  const limit = Math.max(1, Math.min(1000, options.limit ?? 100));
  const from = new Date(now.getTime() - windowMs);
  const to = new Date(now.getTime() - graceMs);
  if (from > to) return result;

  const c = eventConsumerClaims;
  const o = eventConsumerOffsets;
  const d = eventDeadLetters;
  let remaining = limit;
  for (const reg of registrations) {
    if (remaining <= 0) break;
    const rows = await db
      .select()
      .from(eventLog)
      .where(
        and(
          eq(eventLog.type, reg.type),
          gte(eventLog.occurredAt, from),
          lte(eventLog.occurredAt, to),
          notExists(db.select({ one: sql`1` }).from(c).where(and(eq(c.consumerId, reg.consumerId), eq(c.eventId, eventLog.id)))),
          notExists(db.select({ one: sql`1` }).from(o).where(and(eq(o.consumerId, reg.consumerId), eq(o.eventId, eventLog.id)))),
          notExists(db.select({ one: sql`1` }).from(d).where(and(eq(d.consumerId, reg.consumerId), eq(d.eventId, eventLog.id)))),
        ),
      )
      .orderBy(asc(eventLog.occurredAt), asc(eventLog.id))
      .limit(remaining);
    for (const row of rows) {
      remaining--;
      result.scanned++;
      const event: AivoEvent = {
        id: row.id,
        type: row.type as EventName,
        tenantId: row.tenantId,
        subjectId: row.subjectId,
        source: row.source,
        payload: (row.payload ?? {}) as Record<string, unknown>,
        occurredAt: row.occurredAt,
      };
      const outcome = await processDurableEvent(db, reg, event);
      if (outcome.status === "processed") result.processed++;
      else if (outcome.status === "dead_lettered") result.deadLettered++;
      else if (outcome.status === "retryable") result.retryable++;
      else result.skipped++;
    }
  }
  return result;
}

/* ---------------------------------------------------------------------------------------------- *
 * Dead-letter queue operations (port of aivo-platform dlq-service). Tenant-scoped throughout.
 * ---------------------------------------------------------------------------------------------- */

export interface DeadLetterFilter {
  tenantId: string;
  consumerId?: string;
  status?: "pending" | "resolved";
  limit?: number;
}

export async function listDeadLetters(db: Db, filter: DeadLetterFilter) {
  const conds = [eq(eventDeadLetters.tenantId, filter.tenantId)];
  if (filter.consumerId) conds.push(eq(eventDeadLetters.consumerId, filter.consumerId));
  if (filter.status) conds.push(eq(eventDeadLetters.status, filter.status));
  return db
    .select()
    .from(eventDeadLetters)
    .where(and(...conds))
    .orderBy(desc(eventDeadLetters.lastAttemptAt))
    .limit(filter.limit ?? 100);
}

export async function countPendingDeadLetters(db: Db, tenantId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(eventDeadLetters)
    .where(and(eq(eventDeadLetters.tenantId, tenantId), eq(eventDeadLetters.status, "pending")));
  return row?.n ?? 0;
}

export interface ReplayRequest {
  /** The caller's tenant — a dead letter outside it is not found, never replayed. */
  tenantId: string;
  deadLetterId: string;
  /** The ONE intended consumer. Must match the row; an unscoped id alone never authorizes a replay. */
  consumerId: string;
}

export type ReplayResult =
  | {
      ok: true;
      deadLetterId: string;
      consumerId: string;
      eventId: string;
      eventType: string;
      /** The learner (or other subject) association carried through the replay — never fabricated. */
      subjectId: string;
      outcome: "processed" | "already_processed";
    }
  | {
      ok: false;
      deadLetterId: string;
      consumerId: string;
      reason:
        | "not_found"
        | "consumer_mismatch"
        | "already_resolved"
        | "consumer_not_registered"
        | "envelope_missing"
        /** The stored envelope names a tenant other than the dead letter's own — never replayed. */
        | "tenant_mismatch"
        | "claim_busy"
        | "handler_failed"
        | "persistence_failed";
      error?: string;
      eventId?: string;
      subjectId?: string;
    };

/**
 * Replay a dead-lettered event through the ONE intended consumer. Success commits the handler's
 * effect, the consumer offset and the dead-letter resolution in one transaction; a handler
 * failure leaves the row pending (attempts + error refreshed) and records NO offset. Result is
 * explicit — never a bare boolean that hides which of the two happened.
 */
export async function replayDeadLetter(db: Db, req: ReplayRequest): Promise<ReplayResult> {
  const base = { deadLetterId: req.deadLetterId, consumerId: req.consumerId };
  const [row] = await db
    .select()
    .from(eventDeadLetters)
    .where(and(eq(eventDeadLetters.id, req.deadLetterId), eq(eventDeadLetters.tenantId, req.tenantId)));
  if (!row) return { ok: false, ...base, reason: "not_found" };
  if (row.consumerId !== req.consumerId) return { ok: false, ...base, reason: "consumer_mismatch", eventId: row.eventId };
  if (row.status !== "pending") return { ok: false, ...base, reason: "already_resolved", eventId: row.eventId, subjectId: row.subjectId };

  // Complete envelope first; a legacy row (pre-C10) falls back to the persisted event_log row
  // of the SAME tenant. Never reconstruct with a fabricated/empty subject.
  let event = fromEnvelope(row.envelope);
  if (!event) {
    const [logged] = await db
      .select()
      .from(eventLog)
      .where(and(eq(eventLog.id, row.eventId), eq(eventLog.tenantId, row.tenantId)));
    if (logged) {
      event = {
        id: logged.id,
        type: logged.type as EventName,
        tenantId: logged.tenantId,
        subjectId: logged.subjectId,
        source: logged.source,
        payload: (logged.payload ?? {}) as Record<string, unknown>,
        occurredAt: logged.occurredAt,
      };
    }
  }
  if (!event) return { ok: false, ...base, reason: "envelope_missing", eventId: row.eventId };
  if (event.type !== row.eventType) return { ok: false, ...base, reason: "envelope_missing", eventId: row.eventId, error: "envelope type mismatch" };
  // The row was found within the caller's tenant; the event it carries must belong to that same
  // tenant, or the handler would run — and write claim/offset rows — under another tenant on the
  // strength of an id alone. Applies to both the envelope and the legacy event_log path.
  if (event.tenantId !== row.tenantId) {
    return {
      ok: false,
      ...base,
      reason: "tenant_mismatch",
      eventId: row.eventId,
      error: "stored envelope names a different tenant than the dead letter",
    };
  }

  const consumer = getRegisteredConsumer(row.consumerId, row.eventType as EventName);
  if (!consumer) return { ok: false, ...base, reason: "consumer_not_registered", eventId: row.eventId, subjectId: event.subjectId };

  const resolve = async (tx: Db, resolution: "replayed" | "already_processed"): Promise<void> => {
    const [done] = await tx
      .update(eventDeadLetters)
      .set({ status: "resolved", resolution, resolvedAt: new Date(), lastAttemptAt: new Date() })
      .where(and(eq(eventDeadLetters.id, row.id), eq(eventDeadLetters.status, "pending")))
      .returning({ id: eventDeadLetters.id });
    if (!done) throw new Error("dead letter was resolved concurrently");
  };

  const outcome = await processDurableEvent(db, consumer, event, {
    replay: true,
    maxAttempts: 1,
    onCommit: (tx) => resolve(tx, "replayed"),
  });
  const ids = { eventId: event.id, eventType: event.type, subjectId: event.subjectId };
  switch (outcome.status) {
    case "processed":
      return { ok: true, ...base, ...ids, outcome: "processed" };
    case "skipped_processed": {
      // The effect already committed (an earlier replay / redelivery). Resolve the row honestly.
      try {
        await resolve(db, "already_processed");
        return { ok: true, ...base, ...ids, outcome: "already_processed" };
      } catch (err) {
        return { ok: false, ...base, reason: "persistence_failed", error: errText(err), eventId: event.id, subjectId: event.subjectId };
      }
    }
    case "skipped_claimed":
      return { ok: false, ...base, reason: "claim_busy", eventId: event.id, subjectId: event.subjectId };
    case "skipped_dead":
      return { ok: false, ...base, reason: "claim_busy", error: "claim not re-openable", eventId: event.id, subjectId: event.subjectId };
    case "dead_lettered":
    case "retryable": {
      // The handler failed: the row stays pending with a refreshed error + attempt count.
      // No offset was committed (the transaction rolled back).
      try {
        await db
          .update(eventDeadLetters)
          .set({ attempts: row.attempts + 1, error: outcome.error, lastAttemptAt: new Date() })
          .where(and(eq(eventDeadLetters.id, row.id), eq(eventDeadLetters.status, "pending")));
      } catch (err) {
        return { ok: false, ...base, reason: "persistence_failed", error: `${outcome.error}; and could not record the attempt: ${errText(err)}`, eventId: event.id, subjectId: event.subjectId };
      }
      return { ok: false, ...base, reason: "handler_failed", error: outcome.error, eventId: event.id, subjectId: event.subjectId };
    }
  }
}

/** Claims for an event across consumers (operator/diagnostic view; tenant-scoped). */
export async function listClaimsForEvent(db: Db, tenantId: string, eventIds: string[]) {
  if (eventIds.length === 0) return [];
  return db
    .select()
    .from(eventConsumerClaims)
    .where(and(eq(eventConsumerClaims.tenantId, tenantId), inArray(eventConsumerClaims.eventId, eventIds)))
    .orderBy(asc(eventConsumerClaims.createdAt));
}
