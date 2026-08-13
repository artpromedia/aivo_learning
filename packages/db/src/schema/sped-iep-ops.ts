/**
 * Canonical IEP legal record — operational plumbing (`sped_` family):
 * the transactional outbox, its exactly-once consumer ledger, and the
 * migration id-mapping lookup.
 *
 * These are infrastructure rows, not legal-record entities: no governance
 * envelope, no lineage, no learner scope — the envelope/mapping payload
 * itself carries whatever scoping the event or source row needs.
 *
 * `sped_tasks` is already defined in sped-iep-process.ts and is not
 * redefined here.
 */
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/* -------------------------------- Outbox --------------------------------- */

/**
 * Transactional outbox: a domain write and the integration event it implies
 * commit in the SAME database transaction, so publication is a separate,
 * retried step that can never silently drop an event. `attempts` /
 * `next_attempt_at` back an exponential-backoff publisher; `dead_lettered_at`
 * marks rows the publisher has given up retrying, for operator triage.
 */
export const spedOutbox = pgTable(
  "sped_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    eventType: varchar("event_type", { length: 120 }).notNull(),
    /** Full published event payload — schema owned by the emitting domain. */
    envelope: jsonb("envelope").notNull(),
    /**
     * Opaque trace ids (@aivo/events envelope contract): request-chain
     * correlation ids are arbitrary strings (e.g. Fastify req ids), NOT
     * uuids — a uuid type here rolled back every event-publishing
     * transaction on real Postgres (E2E defect D1).
     */
    correlationId: text("correlation_id"),
    causationId: text("causation_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deadLetteredAt: timestamp("dead_lettered_at", { withTimezone: true }),
  },
  (t) => [
    /** The publisher's poll query: unpublished rows whose retry is due. */
    index("sped_outbox_publish_idx").on(t.publishedAt, t.nextAttemptAt),
    index("sped_outbox_tenant_idx").on(t.tenantId, t.createdAt),
  ],
);

/**
 * Exactly-once consumption ledger. A consumer records `(consumer, event_id)`
 * BEFORE acting on an event, so a redelivered outbox/webhook event becomes a
 * duplicate-key no-op rather than a repeated side effect.
 */
export const spedEventConsumers = pgTable(
  "sped_event_consumers",
  {
    consumer: text("consumer").notNull(),
    eventId: text("event_id").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("sped_event_consumers_uq").on(t.consumer, t.eventId)],
);

/* ------------------------------ Migration -------------------------------- */

/**
 * Deterministic source→canonical id trace for the sped_* migration, kept as
 * its own lookup table (not just the row-level MigrationProvenance columns)
 * so a reconciliation pass can resolve any legacy id without scanning every
 * migratable table. `source_digest` is the SHA-256 of the source row as
 * exported — the same digest MigrationProvenance stamps on the canonical row.
 */
export const spedIdMappings = pgTable(
  "sped_id_mappings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    sourceSystem: varchar("source_system", { length: 80 }).notNull(),
    sourceTable: varchar("source_table", { length: 120 }).notNull(),
    sourceId: varchar("source_id", { length: 160 }).notNull(),
    canonicalTable: varchar("canonical_table", { length: 120 }).notNull(),
    canonicalId: uuid("canonical_id").notNull(),
    migrationRunId: uuid("migration_run_id"),
    sourceDigest: varchar("source_digest", { length: 80 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sped_id_mappings_source_uq").on(
      t.tenantId,
      t.sourceSystem,
      t.sourceTable,
      t.sourceId,
    ),
    index("sped_id_mappings_canonical_idx").on(t.canonicalTable, t.canonicalId),
  ],
);

export type SpedOutboxRow = typeof spedOutbox.$inferSelect;
export type SpedEventConsumerRow = typeof spedEventConsumers.$inferSelect;
export type SpedIdMappingRow = typeof spedIdMappings.$inferSelect;
