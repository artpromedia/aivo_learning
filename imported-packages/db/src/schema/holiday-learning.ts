import {
  pgTable,
  uuid,
  varchar,
  integer,
  date,
  jsonb,
  text,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { schoolCalendars, schoolCalendarBreaks } from "./pacing.js";

/**
 * Holiday-learning domain (syllabus-sync WS10/11) — the parent-approved
 * break-learning plan.
 *
 * family-svc owns persistence and the parent lifecycle; brain-svc recommends
 * the day/activity structure deterministically. Vocabulary mirrors
 * @aivo/aivo-intelligence-contracts `holiday-plan.ts` exactly:
 *
 *   plan status:      DRAFT → APPROVED → ACTIVE ⇄ PAUSED → ENDED
 *   item status:      planned | completed | skipped | moved | missed
 *   day kinds:        activity | rest | offline  (rest/offline = NO items)
 *   progress events:  HOLIDAY_PROGRESS_EVENT_TYPES
 *
 * Policy invariants carried at the storage layer: no plan activates without
 * parent approval stamps; a replan is a NEW plan row (version bump +
 * supersedes_plan_id) preserving completed items byte-identical; recommendation
 * provenance stores input NAMES only, never raw learner data.
 */

export const holidayLearningPreferences = pgTable(
  "holiday_learning_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    /** The parent who last saved these preferences. */
    parentId: uuid("parent_id").references(() => users.id),
    /** IANA timezone the family plans in (from the effective calendar). */
    timezone: varchar("timezone", { length: 64 }).notNull(),
    /** ISO weekday names or dates the family is available. */
    preferredDays: jsonb("preferred_days").default([]),
    /** HOLIDAY_TIME_WINDOWS subset: morning | midday | afternoon | evening. */
    preferredTimeWindows: jsonb("preferred_time_windows").default([]),
    /** Parent-requested cap; the server clamps to the age policy at plan time. */
    maxMinutesPerDay: integer("max_minutes_per_day").notNull().default(20),
    restDays: jsonb("rest_days").default([]),
    travelOrOfflineDays: jsonb("travel_or_offline_days").default([]),
    /** { emphasize: string[], exclude: string[], focus: HolidayFocusMode }. */
    subjectPriorities: jsonb("subject_priorities").default({}),
    /** HOLIDAY_FOCUS_MODES: review | maintain | prepare | balanced. */
    planningMode: varchar("planning_mode", { length: 24 }).default("balanced"),
    /** HOLIDAY_REMINDER_PREFERENCES: daily | day_before | none. */
    reminderPreferences: varchar("reminder_preferences", { length: 24 }).default("day_before"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("holiday_learning_preferences_learner_uq").on(t.learnerId)],
);

export const holidayLearningPlans = pgTable(
  "holiday_learning_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    calendarId: uuid("calendar_id").references(() => schoolCalendars.id),
    breakId: uuid("break_id").references(() => schoolCalendarBreaks.id),
    /** Bumps on replan; approval pins a version. */
    planVersion: integer("plan_version").notNull().default(1),
    /** DRAFT | APPROVED | ACTIVE | PAUSED | ENDED (contract lifecycle). */
    status: varchar("status", { length: 16 }).notNull().default("DRAFT"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    timezone: varchar("timezone", { length: 64 }),
    /** Published curriculum versions the plan draws from (grounding pins). */
    curriculumVersionIds: jsonb("curriculum_version_ids").default([]),
    pacingPlanIds: jsonb("pacing_plan_ids").default([]),
    profileRevisionId: uuid("profile_revision_id"),
    brainStateId: uuid("brain_state_id"),
    brainVersion: integer("brain_version"),
    /** e.g. "holiday-planner/1" — the deterministic policy that generated it. */
    generationPolicyVersion: varchar("generation_policy_version", { length: 64 }),
    /** Recommendation inputs by NAME only — never raw learner data. */
    sourceSnapshot: jsonb("source_snapshot").default({}),
    totalMinutes: integer("total_minutes").default(0),
    parentApprovedBy: uuid("parent_approved_by"),
    parentApprovedAt: timestamp("parent_approved_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** Replan lineage: the plan this row replaced (version - 1). */
    supersedesPlanId: uuid("supersedes_plan_id"),
    rationale: text("rationale"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("holiday_learning_plans_learner_status_idx").on(t.learnerId, t.status),
    index("holiday_learning_plans_break_idx").on(t.breakId),
    // At most ONE live plan per (learner, break) — a partial unique index
    // authored in migration 0240 (drizzle's index builder cannot express the
    // WHERE status IN ('DRAFT','APPROVED','ACTIVE','PAUSED') clause) — see
    // 0240_holiday_learning_domain.
  ],
);

export const holidayLearningPlanItems = pgTable(
  "holiday_learning_plan_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .references(() => holidayLearningPlans.id, { onDelete: "cascade" })
      .notNull(),
    plannedDate: date("planned_date").notNull(),
    orderIndex: integer("order_index").notNull().default(0),
    subject: varchar("subject", { length: 64 }).notNull(),
    /** HOLIDAY_ACTIVITY_TYPES: review | practice | preview | game. */
    activityType: varchar("activity_type", { length: 16 }).notNull(),
    minutes: integer("minutes").notNull(),
    curriculumVersionId: uuid("curriculum_version_id"),
    unitId: uuid("unit_id"),
    objectiveIds: jsonb("objective_ids").default([]),
    standardCodes: jsonb("standard_codes").default([]),
    /** Provider-sourced classwork ref (external_classwork_items) — read-only. */
    sourceItemId: uuid("source_item_id"),
    priority: integer("priority").default(0),
    /** required | optional — everything past a day's first activity is optional. */
    requiredOrOptional: varchar("required_or_optional", { length: 16 }).default("optional"),
    adaptationPlan: jsonb("adaptation_plan").default({}),
    /** Parent-facing whySelected — plain language, no diagnostic claims. */
    rationale: text("rationale"),
    /** HOLIDAY_ACTIVITY_STATUSES: planned | completed | skipped | moved | missed. */
    status: varchar("status", { length: 16 }).notNull().default("planned"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /** Set when status = moved: the day the item originally sat on. */
    movedFromDate: date("moved_from_date"),
    evidence: jsonb("evidence").default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("holiday_learning_plan_items_plan_day_idx").on(t.planId, t.plannedDate, t.orderIndex),
  ],
);

export const holidayLearningProgressEvents = pgTable(
  "holiday_learning_progress_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    planId: uuid("plan_id")
      .references(() => holidayLearningPlans.id, { onDelete: "cascade" })
      .notNull(),
    itemId: uuid("item_id").references(() => holidayLearningPlanItems.id, {
      onDelete: "set null",
    }),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    /** HOLIDAY_PROGRESS_EVENT_TYPES (item_started … plan_ended). */
    eventType: varchar("event_type", { length: 32 }).notNull(),
    payload: jsonb("payload").default({}),
    /** Replay anchor: duplicate marks/transitions are no-ops on this key. */
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("holiday_learning_progress_events_idem_uq").on(t.idempotencyKey),
    index("holiday_learning_progress_events_plan_idx").on(t.planId, t.createdAt),
  ],
);

export const holidayLearningPlansRelations = relations(holidayLearningPlans, ({ one, many }) => ({
  learner: one(learners, {
    fields: [holidayLearningPlans.learnerId],
    references: [learners.id],
  }),
  calendar: one(schoolCalendars, {
    fields: [holidayLearningPlans.calendarId],
    references: [schoolCalendars.id],
  }),
  break: one(schoolCalendarBreaks, {
    fields: [holidayLearningPlans.breakId],
    references: [schoolCalendarBreaks.id],
  }),
  items: many(holidayLearningPlanItems),
}));

export const holidayLearningPlanItemsRelations = relations(holidayLearningPlanItems, ({ one }) => ({
  plan: one(holidayLearningPlans, {
    fields: [holidayLearningPlanItems.planId],
    references: [holidayLearningPlans.id],
  }),
}));
