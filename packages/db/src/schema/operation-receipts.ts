import { boolean, index, jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Operation receipts (admin enterprise design doc 10; packet A5's flagged
 * backend requirement). A receipt is the durable record of a significant
 * mutation — who did what to which resource, under which authority, with
 * what result — retrievable later by operation id from the audit consoles.
 *
 * `audit_status` is the truthful delivery state of the operation's audit
 * event (pending → confirmed │ delayed │ failed). `audit.failed` BLOCKS the
 * operator's further high-risk operations until acknowledged (`acked_by`/
 * `acked_at`) — acknowledging also opens the ops incident; the receipt only
 * records who accepted that responsibility and when.
 *
 * Migration 0235 (admin-estate Prompt 4) extends the table ADDITIVELY into
 * the durable AdminOperation record (@aivo/admin-contracts/operation):
 * correlation/scope/impersonation/resource columns plus the separated
 * persistence and delivery statuses. audit-svc's receipt store writes the
 * original column subset and is untouched — every new column is nullable or
 * defaulted.
 */
export const operationReceipts = pgTable(
  "operation_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** The idempotency/correlation key the emitting surface generated. */
    operationId: varchar("operation_id", { length: 128 }).notNull().unique(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 64 }).notNull(),
    actionKey: varchar("action_key", { length: 128 }).notNull(),
    /** The full OperationReceipt payload (@aivo/admin-contracts/receipt). */
    receipt: jsonb("receipt").notNull(),
    auditStatus: varchar("audit_status", { length: 16 }).notNull().default("pending"),
    auditRef: varchar("audit_ref", { length: 128 }),
    breakGlass: boolean("break_glass").notNull().default(false),
    ackedBy: varchar("acked_by", { length: 128 }),
    ackedAt: timestamp("acked_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    // ── AdminOperation lifecycle columns (migration 0235, additive) ────────
    /** Cross-service trace id (defaults to the operation id at write time). */
    correlationId: varchar("correlation_id", { length: 128 }),
    /** Canonical campus scope — schools.id, never a tenant id (Prompt 1). */
    schoolId: uuid("school_id"),
    /** Platform operator behind an impersonated action; actor_id stays the
     *  effective subject. Never collapsed into actor_id. */
    impersonatorId: varchar("impersonator_id", { length: 128 }),
    resourceType: varchar("resource_type", { length: 64 }),
    resourceId: varchar("resource_id", { length: 255 }),
    /** committed | rolled_back — refused mutations never get a row (their
     *  transaction rolled back), so committed is the only stored value
     *  today; the column exists so compensating rollbacks can flip it. */
    persistenceStatus: varchar("persistence_status", { length: 16 })
      .notNull()
      .default("committed"),
    /** none|queued|delivering|delivered|partial|failed — cached aggregate of
     *  the operation's outbox rows; recomputed live on receipt reads. */
    deliveryStatus: varchar("delivery_status", { length: 16 }).notNull().default("none"),
    /** Human-relevant caveats; never secrets or learner data. */
    warnings: jsonb("warnings").notNull().default([]),
    /** True while a failed delivery can be manually re-attempted. */
    retryable: boolean("retryable").notNull().default(false),
    rollbackAvailable: boolean("rollback_available").notNull().default(false),
    /** Client-supplied Idempotency-Key that produced this operation. */
    idempotencyKey: varchar("idempotency_key", { length: 255 }),
  },
  (table) => [
    index("idx_operation_receipts_tenant").on(table.tenantId),
    index("idx_operation_receipts_actor").on(table.actorId),
    index("idx_operation_receipts_action").on(table.actionKey),
    index("idx_operation_receipts_resource").on(
      table.tenantId,
      table.resourceType,
      table.resourceId,
    ),
    index("idx_operation_receipts_correlation").on(table.correlationId),
    // Addendum C6 (0372): the audit log links each event to its receipt.
    index("idx_operation_receipts_audit_ref").on(table.auditRef),
  ],
);
