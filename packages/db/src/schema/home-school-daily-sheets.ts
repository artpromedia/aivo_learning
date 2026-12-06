/**
 * Daily home-school communication sheets (DB-13, migration 0487; audit TM7).
 *
 * One sheet per learner, date and side (`authorRole` school or home). The
 * migration holds, in CHECK constraints and a trigger not declared here:
 *   - the learner is in the row's tenant, and a new sheet names its author;
 *   - learner, tenant, date, side, author and creation time are fixed;
 *   - `entries` is a JSON array (items defined by iep-svc); an edit to it must
 *     leave `updatedBy` set, and the database sets `updatedAt`.
 * The learner foreign key cascades. FORCE ROW LEVEL SECURITY on
 * `app.tenant_id` and the privacy-erasure fence: write inside
 * `withTenantContext`. A notification about a sheet never carries its entries.
 */
import { date, index, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const homeSchoolDailySheets = pgTable(
  "home_school_daily_sheets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    sheetDate: date("sheet_date").notNull(),
    /** school | home. */
    authorRole: varchar("author_role", { length: 10 }).notNull(),
    /** Required on insert; set null if that account is deleted. */
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    entries: jsonb("entries").default([]).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("home_school_daily_sheets_day_uidx").on(t.learnerId, t.sheetDate, t.authorRole),
    index("home_school_daily_sheets_tenant_learner_idx").on(t.tenantId, t.learnerId, t.sheetDate),
  ],
);

export type HomeSchoolDailySheet = typeof homeSchoolDailySheets.$inferSelect;
