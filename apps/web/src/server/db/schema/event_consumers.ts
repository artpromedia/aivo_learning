/**
 * Durable-consumer support tables for the event spine (events/bus.ts + events/durable.ts).
 *
 * The bus persists every event to `event_log` and fans out to in-process subscribers, but the raw
 * subscribe() path is best-effort: a redelivered event re-runs handlers (double side-effects) and a
 * throwing handler is only logged — its effect is lost. These two tables close that gap, porting the
 * intent of aivo-platform's `libs/events` base-consumer + dlq-service into our Drizzle/PGlite spine:
 *
 *  - `eventConsumerOffsets` — the idempotency ledger. One row per (consumer, event). A consumer that
 *    has already processed an event id skips it on redelivery (at-least-once → effectively-once).
 *  - `eventDeadLetters`     — events a consumer failed to process after all retries. Queryable +
 *    replayable so nothing is silently dropped (DLQ).
 */
import { pgTable, text, integer, jsonb, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

/**
 * Idempotency ledger. A durable record that consumer `consumerId` has fully processed event
 * `eventId`. The unique (consumer_id, event_id) index is the dedup key — surviving restarts, unlike
 * the bus's in-memory `seen` set.
 */
export const eventConsumerOffsets = pgTable(
  "event_consumer_offsets",
  {
    id: pk(),
    tenantId: tenantCol(),
    consumerId: text("consumer_id").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("event_consumer_offset_idx").on(t.consumerId, t.eventId),
  ],
);

export type EventConsumerOffsetRow = typeof eventConsumerOffsets.$inferSelect;

/**
 * Dead-letter queue. An event a consumer could not process after `attempts` tries. `status` moves
 * pending → resolved when a replay succeeds (or an operator marks it handled). Tenant-scoped so a
 * district admin only ever sees their own failures.
 */
export const eventDeadLetters = pgTable(
  "event_dead_letters",
  {
    id: pk(),
    tenantId: tenantCol(),
    consumerId: text("consumer_id").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    error: text("error").notNull().default(""),
    attempts: integer("attempts").notNull().default(0),
    status: text("status").notNull().default("pending"), // pending | resolved
    createdAt: createdAt(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("event_dead_letter_status_idx").on(t.tenantId, t.status),
    index("event_dead_letter_consumer_idx").on(t.tenantId, t.consumerId),
  ],
);

export type EventDeadLetterRow = typeof eventDeadLetters.$inferSelect;
