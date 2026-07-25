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
  },
  (table) => [
    index("idx_operation_receipts_tenant").on(table.tenantId),
    index("idx_operation_receipts_actor").on(table.actorId),
    index("idx_operation_receipts_action").on(table.actionKey),
  ],
);
