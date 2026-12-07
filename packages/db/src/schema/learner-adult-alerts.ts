/**
 * Adult alerts (DB-07, migration 0476; audit RS1, RS3, SF2, SF4; decisions D7
 * and D14).
 *
 * One row per alert raised for a learner, and one row per adult it went to.
 * The shape is the AdultAlert contract in
 * `packages/aivo-intelligence-contracts/src/learner-support.ts`. Neither table
 * has a column for the child's words.
 *
 * The migration holds these rules in the database (CHECK constraints and
 * triggers, not declared here):
 *   - reason, urgency, context, role and status are the contract's closed
 *     lists;
 *   - `safetyCategory` is set when, and only when, the reason is
 *     `safety_concern`;
 *   - an abuse disclosure never has a `parent` or `co_learning_adult`
 *     recipient (D14);
 *   - an alert row is never updated, except that its place is set once and
 *     the retention job records its decision (0498); a recipient's status
 *     may move;
 *   - a `safety_concern` alert, and its recipients, are removed only through
 *     `aivo_destroy_safety_alert` (0498), or for a learner under the
 *     privacy-erasure fence `aivo_destroy_fenced_safety_alert` (0508), which
 *     record the destruction in `safetyRecordDestructions`. Both refuse while
 *     an active legal hold covers the tenant, the learner or their district
 *     (0508);
 *   - `learnerId` has no foreign key (0501): a trigger checks on insert that
 *     the learner exists in the tenant. Deleting a learner is refused while
 *     they have a safety record that is not a family record with
 *     `accountClosedAt` set; otherwise their other alerts go with them, their
 *     safety records stay under the old learner id, and the child's name and
 *     date of birth are kept in `safetyRecordSubjects`.
 *
 * Both tables use FORCE ROW LEVEL SECURITY on `app.tenant_id` and the
 * privacy-erasure fence. Write them inside `withTenantContext`.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { schools } from "./schools.js";
import { users } from "./users.js";

export const learnerAdultAlerts = pgTable(
  "learner_adult_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** No foreign key (0501): a family's safety record outlives the learner row. */
    learnerId: uuid("learner_id").notNull(),
    /** The caller's idempotency key; unique per learner. */
    requestKey: varchar("request_key", { length: 160 }).notNull(),
    /** An AdultAlertReason. */
    reason: varchar("reason", { length: 40 }).notNull(),
    /** An AdultAlertUrgency: immediate | soon | info. */
    urgency: varchar("urgency", { length: 12 }).notNull(),
    /** An AdultAlertContext: school_session | home | unknown. */
    context: varchar("context", { length: 20 }).notNull(),
    /** A LearnerSafetyCategory, set only for `safety_concern`. */
    safetyCategory: varchar("safety_category", { length: 24 }),
    /** The service that raised it, e.g. family-svc, comms-svc, tutor-svc. */
    sourceService: varchar("source_service", { length: 40 }).notNull(),
    raisedAt: timestamp("raised_at", { withTimezone: true }).defaultNow().notNull(),
    // Retention by place (CC17, migration 0498; D14 as amended 2026-12-06).
    // The writer sets the place once; null means unknown, which
    // `resolveSafetyRetention` treats as unruled (kept, restricted, never
    // destroyed on a timer). The retention job records its decision in the
    // last four columns and may recompute them.
    /** ISO 3166-1 "US" or 3166-2 "US-IA": where the child is served. */
    jurisdiction: varchar("jurisdiction", { length: 8 }),
    /** school | family (SafetyServiceContext). */
    serviceContext: varchar("service_context", { length: 8 }),
    servedUnderIdea: boolean("served_under_idea"),
    /** The checked SAFETY_RECORD_RETENTION_RULES ids applied. */
    retentionRuleIds: jsonb("retention_rule_ids").$type<string[]>().notNull().default([]),
    retentionResolvedAt: timestamp("retention_resolved_at", { withTimezone: true }),
    /** Not destroyed before this (the law's minimum). */
    keepUntil: timestamp("keep_until", { withTimezone: true }),
    /**
     * Destroyed by this, by `aivo_destroy_safety_alert(id, 'retention_rule', null, null)`. Never set for an abuse
     * disclosure: its custodian decides by the date in `safetyRecordDecisionTargets` (0510).
     */
    deleteDueAt: timestamp("delete_due_at", { withTimezone: true }),
    // Custody and retention events (migration 0500).
    /**
     * The school that created a school record, set when it is raised (from
     * the learner's school or their one active classroom enrollment) and
     * never changed. Only that school's records officer instructs its
     * destruction. Null for a family record, or when the school is unknown.
     */
    schoolId: uuid("school_id"),
    /** When the learner stopped attending `schoolId`; set and cleared by the database only. */
    servicesEndedAt: timestamp("services_ended_at", { withTimezone: true }),
    /** When the learner's profile was removed by a verified family erasure; set only by the learner delete trigger, in that transaction (0508). */
    accountClosedAt: timestamp("account_closed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("learner_adult_alerts_request_key_uidx").on(t.tenantId, t.learnerId, t.requestKey),
    uniqueIndex("learner_adult_alerts_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    index("learner_adult_alerts_learner_idx").on(t.tenantId, t.learnerId, t.raisedAt),
    foreignKey({
      name: "learner_adult_alerts_school_fk",
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }),
    index("learner_adult_alerts_school_idx").on(t.tenantId, t.schoolId).where(sql`school_id IS NOT NULL`),
  ],
);

export const learnerAdultAlertRecipients = pgTable(
  "learner_adult_alert_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    alertId: uuid("alert_id").notNull(),
    /** An AdultAlertRecipientRole. */
    role: varchar("role", { length: 32 }).notNull(),
    /** The adult told; null for a role with no single account (the safety moderator queue). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** An AdultAlertDeliveryStatus: sent | queued | failed. */
    status: varchar("status", { length: 12 }).notNull(),
    /** The delivering service's notification id, when it returned one. */
    deliveryRef: varchar("delivery_ref", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      name: "learner_adult_alert_recipients_alert_fk",
      columns: [t.alertId, t.tenantId, t.learnerId],
      foreignColumns: [learnerAdultAlerts.id, learnerAdultAlerts.tenantId, learnerAdultAlerts.learnerId],
    }).onDelete("cascade"),
    uniqueIndex("learner_adult_alert_recipients_alert_user_uidx").on(
      t.alertId,
      t.role,
      sql`COALESCE(${t.userId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
    ),
    index("learner_adult_alert_recipients_user_idx").on(t.tenantId, t.userId, t.createdAt),
  ],
);

export type LearnerAdultAlertRow = typeof learnerAdultAlerts.$inferSelect;
export type LearnerAdultAlertRecipientRow = typeof learnerAdultAlertRecipients.$inferSelect;
