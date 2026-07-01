import {
  pgTable,
  uuid,
  varchar,
  integer,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

/**
 * District provisioning batches (migration 0141). A durable record of every
 * bulk/roster provisioning run a district admin performs — school CSV import,
 * teacher CSV import, or learner provisioning — so the provisioning hub can show
 * real batch history with per-row errors and seat-enforcement outcomes instead
 * of a one-shot toast the admin can never revisit.
 *
 * `status` is derived at record time: 'completed' (no errors), 'partial' (some
 * rows failed), or 'failed' (nothing succeeded). Counts + rows are the real
 * numbers reported by the underlying import/provision run.
 */
export const provisioningBatches = pgTable(
  "provisioning_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    // schools_import | teachers_import | learners_provision
    type: varchar("type", { length: 32 }).notNull(),
    // completed | partial | failed
    status: varchar("status", { length: 16 }).notNull().default("completed"),
    totalRows: integer("total_rows").notNull().default(0),
    successRows: integer("success_rows").notNull().default(0),
    errorRows: integer("error_rows").notNull().default(0),
    seatBlocked: integer("seat_blocked").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    createdByName: varchar("created_by_name", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_provisioning_batches_tenant").on(table.tenantId, table.createdAt)],
);

/** Per-row outcome for a provisioning batch (errors + warnings). */
export const provisioningBatchRows = pgTable(
  "provisioning_batch_rows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    batchId: uuid("batch_id")
      .references(() => provisioningBatches.id, { onDelete: "cascade" })
      .notNull(),
    rowNumber: integer("row_number").notNull(),
    field: varchar("field", { length: 64 }),
    // error | warning
    level: varchar("level", { length: 16 }).notNull().default("error"),
    code: varchar("code", { length: 64 }).notNull().default(""),
    message: text("message").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_provisioning_batch_rows_batch").on(table.batchId)],
);
