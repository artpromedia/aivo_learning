/**
 * Behavior support records for the IEP team (DB-06, migration 0490; audit
 * RS2; decision D6).
 *
 * No table has a column for restraint, seclusion, aversives or an inferred
 * behavior function; the crisis plan is the team's own document, held only
 * as a reference. The migration holds, in CHECK constraints and triggers not
 * declared here:
 *   - each row's learner is in its tenant; a record that names a behavior
 *     plan names one for the same tenant and learner;
 *   - a plan is never edited (write a new one and retire the old, once); one
 *     unretired plan per learner; `ownedByTeam` is always true;
 *   - events, sessions and incidents are append-only; a correction is a new
 *     row with `correctsId`, for the same learner, at most once;
 *   - a session's measure matches its kind (count, seconds, or a non-empty
 *     interval array);
 *   - an incident's recorder is a staff user of the tenant (D6);
 *   - a new row names its author; deleting that user clears the reference.
 * Learner foreign keys have no ON DELETE action (IEP records). FORCE ROW
 * LEVEL SECURITY on `app.tenant_id` and the privacy-erasure fence: write
 * inside `withTenantContext`.
 */
import { sql } from "drizzle-orm";
import { boolean, foreignKey, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const spedBehaviorPlans = pgTable(
  "sped_behavior_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    planId: uuid("plan_id"),
    /** Non-empty JSON array. */
    targetBehaviors: jsonb("target_behaviors").notNull(),
    replacementBehaviors: jsonb("replacement_behaviors").default([]).notNull(),
    antecedentStrategies: jsonb("antecedent_strategies").default([]).notNull(),
    reinforcement: jsonb("reinforcement").default([]).notNull(),
    /** A reference to the team's crisis plan, never its content. */
    crisisPlanRef: text("crisis_plan_ref"),
    ownedByTeam: boolean("owned_by_team").default(true).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sped_behavior_plans_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    uniqueIndex("sped_behavior_plans_active_uidx").on(t.learnerId).where(sql`${t.retiredAt} IS NULL`),
  ],
);

export const spedBehaviorEvents = pgTable(
  "sped_behavior_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    behaviorPlanId: uuid("behavior_plan_id"),
    targetBehaviorRef: varchar("target_behavior_ref", { length: 160 }),
    antecedent: text("antecedent").notNull(),
    behavior: text("behavior").notNull(),
    consequence: text("consequence").notNull(),
    /** A TrialSetting: school | home | clinic | community | virtual. */
    setting: varchar("setting", { length: 12 }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    recorderRole: varchar("recorder_role", { length: 40 }).notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    correctsId: uuid("corrects_id"),
  },
  (t) => [
    foreignKey({
      name: "sped_behavior_events_plan_fk",
      columns: [t.behaviorPlanId, t.tenantId, t.learnerId],
      foreignColumns: [spedBehaviorPlans.id, spedBehaviorPlans.tenantId, spedBehaviorPlans.learnerId],
    }),
    uniqueIndex("sped_behavior_events_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    foreignKey({
      name: "sped_behavior_events_corrects_fk",
      columns: [t.correctsId, t.tenantId, t.learnerId],
      foreignColumns: [t.id, t.tenantId, t.learnerId],
    }),
    uniqueIndex("sped_behavior_events_corrects_uidx").on(t.correctsId).where(sql`${t.correctsId} IS NOT NULL`),
    index("sped_behavior_events_learner_idx").on(t.tenantId, t.learnerId, t.observedAt),
  ],
);

export const spedBehaviorSessions = pgTable(
  "sped_behavior_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    behaviorPlanId: uuid("behavior_plan_id"),
    /** frequency | duration | interval. */
    kind: varchar("kind", { length: 10 }).notNull(),
    targetBehaviorRef: varchar("target_behavior_ref", { length: 160 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    /** Frequency only. */
    count: integer("count"),
    /** Duration only. */
    durationSeconds: integer("duration_seconds"),
    /** Interval only: a non-empty JSON array. */
    intervals: jsonb("intervals"),
    recorderRole: varchar("recorder_role", { length: 40 }).notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    correctsId: uuid("corrects_id"),
  },
  (t) => [
    foreignKey({
      name: "sped_behavior_sessions_plan_fk",
      columns: [t.behaviorPlanId, t.tenantId, t.learnerId],
      foreignColumns: [spedBehaviorPlans.id, spedBehaviorPlans.tenantId, spedBehaviorPlans.learnerId],
    }),
    uniqueIndex("sped_behavior_sessions_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    foreignKey({
      name: "sped_behavior_sessions_corrects_fk",
      columns: [t.correctsId, t.tenantId, t.learnerId],
      foreignColumns: [t.id, t.tenantId, t.learnerId],
    }),
    uniqueIndex("sped_behavior_sessions_corrects_uidx").on(t.correctsId).where(sql`${t.correctsId} IS NOT NULL`),
    index("sped_behavior_sessions_learner_idx").on(t.tenantId, t.learnerId, t.startedAt),
  ],
);

export const spedBehaviorIncidents = pgTable(
  "sped_behavior_incidents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    description: text("description").notNull(),
    recorderRole: varchar("recorder_role", { length: 40 }).notNull(),
    /** A staff user of the tenant (checked by the database on insert). */
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    correctsId: uuid("corrects_id"),
  },
  (t) => [
    uniqueIndex("sped_behavior_incidents_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    foreignKey({
      name: "sped_behavior_incidents_corrects_fk",
      columns: [t.correctsId, t.tenantId, t.learnerId],
      foreignColumns: [t.id, t.tenantId, t.learnerId],
    }),
    uniqueIndex("sped_behavior_incidents_corrects_uidx").on(t.correctsId).where(sql`${t.correctsId} IS NOT NULL`),
    index("sped_behavior_incidents_learner_idx").on(t.tenantId, t.learnerId, t.occurredAt),
  ],
);

export type SpedBehaviorPlan = typeof spedBehaviorPlans.$inferSelect;
export type SpedBehaviorEvent = typeof spedBehaviorEvents.$inferSelect;
export type SpedBehaviorSession = typeof spedBehaviorSessions.$inferSelect;
export type SpedBehaviorIncident = typeof spedBehaviorIncidents.$inferSelect;
