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
import { sql } from "drizzle-orm";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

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
    // C10 — the COMPLETE immutable envelope. A dead letter used to keep only
    // the payload, so a replay rebuilt the event with subjectId "" (losing the
    // learner association a safety consumer keys on). These columns carry the
    // original subject, source, occurredAt and the full serialized envelope;
    // replay reconstructs the event from `envelope` and refuses when it is
    // missing rather than fabricating an identifier.
    subjectId: text("subject_id").notNull().default(""),
    source: text("source").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    envelope: jsonb("envelope").notNull().default({}),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** replayed | already_processed | "" while pending. */
    resolution: text("resolution").notNull().default(""),
  },
  (t) => [
    index("event_dead_letter_status_idx").on(t.tenantId, t.status),
    index("event_dead_letter_consumer_idx").on(t.tenantId, t.consumerId),
    // At most one PENDING dead letter per (consumer, event): a redelivered
    // event that dead-letters again converges on the retained row.
    uniqueIndex("event_dead_letter_pending_uq")
      .on(t.consumerId, t.eventId)
      .where(sql`${t.status} = 'pending'`),
  ],
);

export type EventDeadLetterRow = typeof eventDeadLetters.$inferSelect;

/**
 * C10 — atomic, recoverable consumer claims. The old durable path was
 * check-then-handle (read the offset, run the handler, then write the offset),
 * so two workers delivering the same event both passed the check and both ran
 * the side-effect. A claim is ONE conditional upsert on the unique
 * (consumer_id, event_id) key: exactly one worker acquires it, the handler's
 * domain effect + the offset + the claim's `processed` transition commit in
 * one transaction, and a lost lease (crash mid-handler) is recoverable from
 * the stored envelope after `lease_expires_at`.
 *
 *  status: claimed | failed | processed | dead
 *   - claimed   — a worker holds the lease (claim_token) and is running the handler.
 *   - failed    — the last attempt failed; retryable (redelivery or the recovery sweep).
 *   - processed — the domain effect committed; the offset row exists.
 *   - dead      — attempts exhausted AND a pending dead letter was persisted
 *                 (the two commit together); only an explicit replay re-opens it.
 */
export const eventConsumerClaims = pgTable(
  "event_consumer_claims",
  {
    id: pk(),
    tenantId: tenantCol(),
    consumerId: text("consumer_id").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type").notNull(),
    status: text("status").notNull().default("claimed"),
    attempts: integer("attempts").notNull().default(0),
    claimToken: text("claim_token").notNull().default(""),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error").notNull().default(""),
    /** The complete serialized AivoEvent (occurredAt as ISO) — recovery re-runs from this. */
    envelope: jsonb("envelope").notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("event_consumer_claim_uq").on(t.consumerId, t.eventId),
    index("event_consumer_claim_status_idx").on(t.status, t.leaseExpiresAt),
    index("event_consumer_claim_tenant_idx").on(t.tenantId, t.consumerId),
  ],
);

export type EventConsumerClaimRow = typeof eventConsumerClaims.$inferSelect;
