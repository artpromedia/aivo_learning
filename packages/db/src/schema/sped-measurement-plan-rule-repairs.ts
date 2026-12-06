/**
 * Backup of the draft measurement plans migration 0478 moved from a legacy
 * decision-rule name to the canonical rule (DB-01; audit TM1; DV2).
 *
 * One row per repaired plan: the previous rule, params and editor, what 0478
 * wrote, and the version's content hash before the change. iep-svc reads it
 * to re-stamp each listed draft with `refreshDraftContentHash`; until then a
 * listed draft cannot be activated (WAVE1-CONTENT-HASH-INTEGRITY). The down
 * migration restores from it. FORCE ROW LEVEL SECURITY on `app.tenant_id`
 * and the privacy-erasure fence are in the migration.
 */
import { index, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { spedMeasurementPlans } from "./sped-iep-core.js";

export const spedMeasurementPlanRuleRepairs = pgTable(
  "sped_measurement_plan_rule_repairs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedMeasurementPlans.id, { onDelete: "cascade" }),
    versionId: uuid("version_id").notNull(),
    previousKind: varchar("previous_kind", { length: 60 }).notNull(),
    previousParams: jsonb("previous_params").notNull(),
    previousUpdatedAt: timestamp("previous_updated_at", { withTimezone: true }).notNull(),
    previousUpdatedBy: uuid("previous_updated_by"),
    repairedKind: varchar("repaired_kind", { length: 60 }).notNull(),
    repairedParams: jsonb("repaired_params").notNull(),
    versionContentHashBefore: varchar("version_content_hash_before", { length: 80 }).notNull(),
    migration: varchar("migration", { length: 80 }).notNull().default("0478_sped_decision_rule_canonical"),
    repairedAt: timestamp("repaired_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sped_measurement_plan_rule_repairs_plan_uidx").on(t.planId, t.migration),
    index("sped_measurement_plan_rule_repairs_version_idx").on(t.tenantId, t.versionId),
  ],
);

export type SpedMeasurementPlanRuleRepairRow = typeof spedMeasurementPlanRuleRepairs.$inferSelect;
