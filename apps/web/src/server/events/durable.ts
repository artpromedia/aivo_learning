/**
 * Durable, idempotent event consumers + dead-letter queue.
 *
 * The bus (events/bus.ts) gives an at-least-once, best-effort delivery: a redelivered event re-runs
 * subscribers (double side-effects) and a throwing subscriber is only logged (its effect is lost).
 * For consumers whose side-effects must be exactly-once and must never be silently dropped — crisis
 * notifications, mastery write-back, billing — `subscribeDurable` wraps a handler with:
 *
 *   1. Durable idempotency  — skip if (consumerId, event.id) is already in `event_consumer_offsets`.
 *   2. Bounded retry        — re-run the handler up to `maxAttempts` with exponential backoff.
 *   3. Dead-letter on fail  — after the last attempt, record the event in `event_dead_letters` so it
 *                             is queryable + replayable instead of lost.
 *   4. Commit the offset     — only after the handler succeeds, so a crash mid-handler retries.
 *
 * This ports the intent of aivo-platform's `libs/events` base-consumer + dlq-service into our
 * Drizzle/PGlite spine. It is ADDITIVE: existing `subscribe()` callers are untouched. Adoption is the
 * gate; the env kill-switch `EVENTS_DURABLE_CONSUMERS=off` degrades a durable consumer to a plain
 * single-shot handler (escape hatch for incident response), never throwing on the publish path.
 */
import { and, eq, desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { eventConsumerOffsets, eventDeadLetters } from "../db/schema";
import { subscribe, type Subscriber } from "./bus";
import type { AivoEvent, EventName } from "./types";

export interface DurableConsumerOptions {
  /** Max handler attempts before dead-lettering. Default 3. */
  maxAttempts?: number;
  /** Base backoff in ms; attempt n waits baseDelayMs * 2^(n-1). Default 50. Set 0 in tests. */
  baseDelayMs?: number;
}

const DEFAULTS: Required<DurableConsumerOptions> = { maxAttempts: 3, baseDelayMs: 50 };

function durableEnabled(): boolean {
  return (process.env.EVENTS_DURABLE_CONSUMERS ?? "on").toLowerCase() !== "off";
}

const sleep = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();

/** True once (consumerId, eventId) has been committed — the event was fully processed before. */
async function alreadyProcessed(db: Db, consumerId: string, eventId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: eventConsumerOffsets.id })
    .from(eventConsumerOffsets)
    .where(and(eq(eventConsumerOffsets.consumerId, consumerId), eq(eventConsumerOffsets.eventId, eventId)));
  return !!row;
}

/** Commit the offset. onConflictDoNothing keeps it idempotent under concurrent redelivery. */
async function commitOffset(db: Db, consumerId: string, event: AivoEvent): Promise<void> {
  await db
    .insert(eventConsumerOffsets)
    .values({ tenantId: event.tenantId, consumerId, eventId: event.id, eventType: event.type })
    .onConflictDoNothing({ target: [eventConsumerOffsets.consumerId, eventConsumerOffsets.eventId] });
}

async function deadLetter(
  db: Db,
  consumerId: string,
  event: AivoEvent,
  err: unknown,
  attempts: number,
): Promise<void> {
  await db.insert(eventDeadLetters).values({
    tenantId: event.tenantId,
    consumerId,
    eventId: event.id,
    eventType: event.type,
    payload: event.payload as Record<string, unknown>,
    error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    attempts,
    status: "pending",
  });
}

/**
 * Register a durable, idempotent subscriber for `type` under the stable identity `consumerId`.
 * The consumerId must be unique + stable per logical consumer (it is the dedup namespace); changing
 * it replays history. Returns nothing — wiring matches the existing `subscribe()` ergonomics.
 */
export function subscribeDurable(
  type: EventName,
  consumerId: string,
  handler: Subscriber,
  options: DurableConsumerOptions = {},
): void {
  const { maxAttempts, baseDelayMs } = { ...DEFAULTS, ...options };

  const wrapped: Subscriber = async (db, event) => {
    if (!durableEnabled()) {
      // Escape hatch: behave like a plain best-effort subscriber.
      await handler(db, event);
      return;
    }
    if (await alreadyProcessed(db, consumerId, event.id)) return; // idempotent skip on redelivery

    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await handler(db, event);
        await commitOffset(db, consumerId, event);
        return;
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) {
          await sleep(baseDelayMs * 2 ** (attempt - 1));
        }
      }
    }
    // Exhausted retries — dead-letter (never re-throw onto the publish path).
    try {
      await deadLetter(db, consumerId, event, lastErr, maxAttempts);
      console.error(
        `[events] consumer "${consumerId}" dead-lettered ${event.type} (${event.id}) after ${maxAttempts} attempts:`,
        lastErr,
      );
    } catch (dlErr) {
      console.error(`[events] FAILED to dead-letter ${event.type} (${event.id}) for "${consumerId}":`, dlErr);
    }
  };

  subscribe(type, wrapped);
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
  const rows = await listDeadLetters(db, { tenantId, status: "pending", limit: 100_000 });
  return rows.length;
}

/**
 * Replay a dead-lettered event through `dispatch` (typically the bus's local dispatch). On success
 * the row is marked resolved and the consumer offset is committed so it won't be reprocessed. On
 * failure the row stays pending with a refreshed error + attempt count. Returns whether it succeeded.
 */
export async function retryDeadLetter(
  db: Db,
  id: string,
  dispatch: (db: Db, event: AivoEvent) => Promise<void>,
): Promise<boolean> {
  const [row] = await db.select().from(eventDeadLetters).where(eq(eventDeadLetters.id, id));
  if (!row || row.status === "resolved") return false;

  const event: AivoEvent = {
    id: row.eventId,
    type: row.eventType as EventName,
    tenantId: row.tenantId,
    subjectId: "",
    source: "dlq-replay",
    payload: (row.payload ?? {}) as Record<string, unknown>,
    occurredAt: new Date(),
  };

  try {
    await dispatch(db, event);
    await commitOffset(db, row.consumerId, event);
    await db
      .update(eventDeadLetters)
      .set({ status: "resolved", lastAttemptAt: new Date() })
      .where(eq(eventDeadLetters.id, id));
    return true;
  } catch (err) {
    await db
      .update(eventDeadLetters)
      .set({
        attempts: row.attempts + 1,
        error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        lastAttemptAt: new Date(),
      })
      .where(eq(eventDeadLetters.id, id));
    return false;
  }
}
