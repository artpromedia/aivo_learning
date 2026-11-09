import {
  char,
  index,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Durable settlement receipts for client-outbox commands (C2C-002,
 * Workstream B3's backend half).
 *
 * The web/mobile outboxes already keep an honest local ledger
 * (sync_pending → synced | sync_failed), but "synced" was only as durable
 * as the specific route that accepted the write, and NOTHING let a second
 * device prove what had settled. This table is that proof: one insert-only
 * row per client command, keyed by the client's idempotency UUID, carrying
 * the frozen `AppliedDecisionReceipt` (@aivo/aivo-intelligence-contracts)
 * that the charter requires before any surface may show settled state.
 *
 * Semantics the API enforces on top:
 *  - identical replay (same commandId + same payloadSha256) returns the
 *    ORIGINAL receipt — a retry can never mint a second settlement;
 *  - same commandId with a DIFFERENT payload is a conflict, never an
 *    overwrite — the first durable write wins and the client is told;
 *  - rows are never updated: actor attribution (learner / co-view /
 *    assisted) is immutable from the moment of capture (invariant: who
 *    acted is evidence, not a preference).
 */
export const decisionSettlementReceipts = pgTable(
  "decision_settlement_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Client-generated idempotency key (command UUID). */
    commandId: varchar("command_id", { length: 128 }).notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** Device that issued the command — reconciliation is per-device-set. */
    deviceId: varchar("device_id", { length: 128 }).notNull(),
    commandKind: varchar("command_kind", { length: 64 }).notNull(),
    /** SHA-256 of the canonicalized payload; the conflict detector. */
    payloadSha256: char("payload_sha256", { length: 64 }).notNull(),
    /** Who performed the action: learner | co-view | assisted. Immutable. */
    actorKind: varchar("actor_kind", { length: 16 }).notNull(),
    actorId: varchar("actor_id", { length: 128 }),
    /** Profile/observed-state revision the command was applied against. */
    authoritativeRevision: varchar("authoritative_revision", { length: 128 }).notNull(),
    /** The frozen AppliedDecisionReceipt payload returned to clients. */
    receipt: jsonb("receipt").notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("decision_settlement_command_uq").on(table.commandId),
    index("decision_settlement_learner_idx").on(table.learnerId, table.createdAt),
    index("decision_settlement_tenant_idx").on(table.tenantId),
  ],
);
