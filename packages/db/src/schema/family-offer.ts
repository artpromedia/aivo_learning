/**
 * Family-offer metering and reporting schema (migration 0423).
 *
 * Two independent ledgers introduced with the versioned consumer offers
 * (`@aivo/billing-entitlements` offers.ts):
 *
 *   1. HOMEWORK HELPER USAGE — a monthly allowance metered separately from
 *      the weekly regular-learning pool (`learner_weekly_usage`). One period
 *      row per learner per subscription month holds the committed active
 *      seconds and a learner-level watermark (`metered_through`): no instant
 *      before the watermark is ever charged twice, so two devices that
 *      overlap in time are counted once.
 *
 *   2. PARENT IEP REPORT BUNDLES — one parent-facing bundle (goals, observed
 *      evidence, recommendations) per learner per eligible reporting period.
 *      This is NOT the school's IEP document (`sped_progress_reports`); it
 *      never reads or alters the school reporting calendar or signatures.
 */

import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  integer,
  text,
  date,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";

// ── Homework Helper usage ───────────────────────────────────────────────────

export const homeworkHelperUsagePeriods = pgTable(
  "homework_helper_usage_periods",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** Inclusive start of the subscription month. */
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    /** Exclusive end: the instant the allowance resets. */
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    /** The plan and offer version the period was opened under. */
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    /** Allowance in active seconds; NULL when the plan is unlimited. */
    limitSeconds: integer("limit_seconds"),
    committedSeconds: integer("committed_seconds").notNull().default(0),
    /**
     * Learner-level watermark. Every charged interval ends at or before it,
     * and a new interval never starts before it.
     */
    meteredThrough: timestamp("metered_through", { withTimezone: true }),
    /** Set when a plan or offer change ended the period before `period_end`. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("homework_helper_usage_periods_learner_start_uq").on(t.learnerId, t.periodStart),
    index("homework_helper_usage_periods_learner_end_idx").on(t.learnerId, t.periodEnd),
  ],
);

export const homeworkHelperUsageSessions = pgTable(
  "homework_helper_usage_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** The period the session last charged. */
    periodId: uuid("period_id")
      .references(() => homeworkHelperUsagePeriods.id)
      .notNull(),
    /** The homework session this meter session belongs to (one to one). */
    homeworkSessionId: varchar("homework_session_id", { length: 64 }).notNull(),
    /** tutor_homework | companion_classwork. */
    surface: varchar("surface", { length: 24 }).notNull(),
    /** active | paused | completed | exhausted | abandoned. */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    /** Start of this session's next chargeable interval. */
    lastBeatAt: timestamp("last_beat_at", { withTimezone: true }),
    activeSeconds: integer("active_seconds").notNull().default(0),
    sourcePlatform: varchar("source_platform", { length: 20 }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("homework_helper_usage_sessions_homework_uq").on(t.homeworkSessionId),
    index("homework_helper_usage_sessions_learner_status_idx").on(t.learnerId, t.status),
  ],
);

export const homeworkHelperUsageEvents = pgTable(
  "homework_helper_usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    usageSessionId: uuid("usage_session_id")
      .references(() => homeworkHelperUsageSessions.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    periodId: uuid("period_id")
      .references(() => homeworkHelperUsagePeriods.id)
      .notNull(),
    /** start | resume | beat | pause | complete | exhaust | abandon. */
    kind: varchar("kind", { length: 16 }).notNull(),
    /** The active interval this event charged, when it charged one. */
    intervalStart: timestamp("interval_start", { withTimezone: true }),
    intervalEnd: timestamp("interval_end", { withTimezone: true }),
    secondsDelta: integer("seconds_delta").notNull().default(0),
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    sourcePlatform: varchar("source_platform", { length: 20 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("homework_helper_usage_events_session_idx").on(t.usageSessionId),
    index("homework_helper_usage_events_learner_period_idx").on(t.learnerId, t.periodId),
    uniqueIndex("homework_helper_usage_events_idem_uq")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
  ],
);

// ── parent IEP report bundles ───────────────────────────────────────────────

export const parentIepReportBundles = pgTable(
  "parent_iep_report_bundles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** weekly | monthly. */
    cadence: varchar("cadence", { length: 12 }).notNull(),
    /** `weekly:YYYY-MM-DD` or `monthly:YYYY-MM`; unique per learner. */
    periodKey: varchar("period_key", { length: 24 }).notNull(),
    /** Civil dates in `time_zone`, both inclusive. */
    periodStart: date("period_start", { mode: "string" }).notNull(),
    periodEnd: date("period_end", { mode: "string" }).notNull(),
    timeZone: varchar("time_zone", { length: 64 }).notNull(),
    /** The instant the period closed and the bundle became due. */
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    /** The plan and offer version that made the learner eligible. */
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    /** sufficient | low_evidence | no_linked_goals. */
    evidenceState: varchar("evidence_state", { length: 20 }).notNull(),
    /** What a low-evidence or no-goal period is missing. */
    missing: jsonb("missing").notNull().default([]),
    goals: jsonb("goals").notNull().default([]),
    evidence: jsonb("evidence").notNull().default({}),
    recommendations: jsonb("recommendations").notNull().default([]),
    /** sha256 of the canonical content; changes only when the content does. */
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    /** Incremented when late evidence revises the bundle in place. */
    revision: integer("revision").notNull().default(1),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
    /** Newest evidence the current revision considered. */
    sourceAsOf: timestamp("source_as_of", { withTimezone: true }),
    /** pending | delivered | failed. */
    deliveryState: varchar("delivery_state", { length: 16 }).notNull().default("pending"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    deliveryAttempts: integer("delivery_attempts").notNull().default(0),
    lastDeliveryError: text("last_delivery_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("parent_iep_report_bundles_learner_period_uq").on(t.learnerId, t.periodKey),
    index("parent_iep_report_bundles_learner_due_idx").on(t.learnerId, t.dueAt),
    index("parent_iep_report_bundles_delivery_idx").on(t.deliveryState, t.dueAt),
  ],
);

export const parentIepReportDeliveries = pgTable(
  "parent_iep_report_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bundleId: uuid("bundle_id")
      .references(() => parentIepReportBundles.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    parentUserId: uuid("parent_user_id")
      .references(() => users.id)
      .notNull(),
    /** in_app | email. */
    channel: varchar("channel", { length: 12 }).notNull(),
    /** delivered | failed. */
    state: varchar("state", { length: 16 }).notNull().default("delivered"),
    error: text("error"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // One notification per bundle, per parent, per channel: the claim a job
    // retry or a concurrent worker loses.
    uniqueIndex("parent_iep_report_deliveries_once_uq").on(t.bundleId, t.parentUserId, t.channel),
    index("parent_iep_report_deliveries_learner_idx").on(t.learnerId),
  ],
);
