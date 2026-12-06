/**
 * Support-profile evidence (DB-03, migration 0481; decisions D1 and D15).
 *
 * One row per statement about one field of a learner's support profile
 * (`learners.support_profile`): which profile section (`axis`, one of
 * `SUPPORT_PROVENANCE_SECTIONS`), which field, the value stated, where it came
 * from (`source`, one of `SUPPORT_EVIDENCE_SOURCES`) and who said it. Rows are
 * appended and never edited; a correction is a newer row for the same field.
 *
 * The migration holds these rules in the database (CHECK constraints and
 * triggers, not declared here):
 *   - `axis` and `source` are the contract's closed lists;
 *   - a `healthSafety` row names one of the two D15 flags and holds a
 *     boolean, never a medication, diagnosis or note;
 *   - the learner is in the row's tenant;
 *   - no row is updated. Rows are deleted with the learner.
 *
 * FORCE ROW LEVEL SECURITY on `app.tenant_id` and the privacy-erasure fence.
 * Write it inside `withTenantContext`.
 */
import { index, jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const learnerSupportEvidence = pgTable(
  "learner_support_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** A SupportProvenanceSection, e.g. communication, access, healthSafety. */
    axis: varchar("axis", { length: 24 }).notNull(),
    /** The profile field the statement is about, e.g. `primary`, `dwellMs`. */
    field: varchar("field", { length: 80 }).notNull(),
    /** The value stated for that field. */
    value: jsonb("value").notNull(),
    /** A SupportEvidenceSource: intake | baseline | care_team | session | iep. */
    source: varchar("source", { length: 16 }).notNull(),
    /** The record it came from (intake id, plan id, session id), when there is one. */
    sourceRef: varchar("source_ref", { length: 200 }),
    /** The reporter's role, e.g. parent, slp, teacher, learner. */
    reporterRole: varchar("reporter_role", { length: 40 }).notNull(),
    /** The adult who recorded it; null for a system source such as a session. */
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("learner_support_evidence_learner_idx").on(t.tenantId, t.learnerId, t.axis, t.field, t.recordedAt)],
);

export type LearnerSupportEvidenceRow = typeof learnerSupportEvidence.$inferSelect;
