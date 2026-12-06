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
 *   - an alert row is never updated; a recipient's status may move.
 *
 * Both tables use FORCE ROW LEVEL SECURITY on `app.tenant_id` and the
 * privacy-erasure fence. Write them inside `withTenantContext`.
 */
import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const learnerAdultAlerts = pgTable(
  "learner_adult_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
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
  },
  (t) => [
    uniqueIndex("learner_adult_alerts_request_key_uidx").on(t.tenantId, t.learnerId, t.requestKey),
    uniqueIndex("learner_adult_alerts_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    index("learner_adult_alerts_learner_idx").on(t.tenantId, t.learnerId, t.raisedAt),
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
