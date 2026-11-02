/**
 * Round 2 / workstream R — the district release ledger (migration 0379).
 *
 * A school or district admin releases a learner who left the district or
 * graduated. The school's and district's access ends; the guardian keeps the
 * learner and the learner's history; nothing is deleted. One row per
 * released learner records why, from which campus, by whom, under which
 * operation receipt, and whether a reachable guardian kept access. A learner
 * with no guardian stays under the district's retention policy
 * (`retentionPolicy = 'district_retention_policy'`).
 *
 * The fast "is this learner released?" fact is `learners.district_released_at`;
 * this table is the record of the decision.
 */
import { pgTable, uuid, varchar, timestamp, jsonb, text, boolean, date, index, uniqueIndex } from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { schools } from "./schools.js";

export const LEARNER_RELEASE_REASONS = ["left_district", "graduated"] as const;
export type LearnerReleaseReason = (typeof LEARNER_RELEASE_REASONS)[number];

export const learnerDistrictReleases = pgTable(
  "learner_district_releases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** The campus the learner was released from (null when none was set). */
    releasedFromSchoolId: uuid("released_from_school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    /** left_district | graduated */
    reason: varchar("reason", { length: 24 }).notNull(),
    /** The day the learner left or graduated (never in the future). */
    effectiveDate: date("effective_date").notNull(),
    note: text("note"),
    releasedBy: uuid("released_by")
      .references(() => users.id)
      .notNull(),
    releasedByRole: varchar("released_by_role", { length: 40 }).notNull(),
    /** operation_receipts.operation_id of the release. */
    operationId: uuid("operation_id").notNull(),
    /** True when at least one reachable guardian kept access. */
    guardianRetained: boolean("guardian_retained").notNull(),
    guardianUserIds: jsonb("guardian_user_ids").$type<string[]>().notNull().default([]),
    /** guardian_account | district_retention_policy */
    retentionPolicy: varchar("retention_policy", { length: 40 }).notNull(),
    /** Counts of the relationships the release ended (receipt-safe). */
    effects: jsonb("effects").$type<Record<string, number>>().notNull().default({}),
    releasedAt: timestamp("released_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("uniq_learner_district_releases_learner").on(t.learnerId),
    uniqueIndex("uniq_learner_district_releases_operation").on(t.operationId),
    index("idx_learner_district_releases_tenant").on(t.tenantId, t.releasedAt),
  ],
);

export type LearnerDistrictRelease = typeof learnerDistrictReleases.$inferSelect;
