/**
 * Backup of the stored disability categories migration 0480 respelled from
 * `speech_language_impairment` to `speech_or_language_impairment`, the
 * spelling of iep-svc's federal baseline (DB-15; audit EC1; DV16). One row
 * per changed value: the source table, row and column, the value before
 * (a JSON array or a JSON string) and after. The down migration restores
 * from it. FORCE ROW LEVEL SECURITY on `app.tenant_id` and the
 * privacy-erasure fence are in the migration.
 */
import { index, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { learners } from "./learners.js";

export const disabilityCategoryRepairs = pgTable(
  "disability_category_repairs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** iep_evaluations | iep_profiles | iep_records | sped_iep_plans */
    sourceTable: varchar("source_table", { length: 40 }).notNull(),
    sourceId: uuid("source_id").notNull(),
    sourceColumn: varchar("source_column", { length: 60 }).notNull(),
    previousValue: jsonb("previous_value").notNull(),
    repairedValue: jsonb("repaired_value").notNull(),
    migration: varchar("migration", { length: 80 }).notNull().default("0480_language_and_category"),
    repairedAt: timestamp("repaired_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("disability_category_repairs_source_uidx").on(t.sourceTable, t.sourceId, t.sourceColumn, t.migration),
    index("disability_category_repairs_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type DisabilityCategoryRepairRow = typeof disabilityCategoryRepairs.$inferSelect;
