/**
 * Additive schema for the 2026-11-20.1 family offer:
 *   1. Monthly active-time Homework Helper meter (`learner_homework_usage`,
 *      `homework_usage_intervals`, `homework_usage_leases`) — per-learner,
 *      subscription-month anchored, idempotent intervals, expiring leases,
 *      and cross-device overlap deduplication.
 *   2. Automated parent IEP progress report + recommendations bundles
 *      (`family_iep_report_bundles`) — strictly separate from official school
 *      IDEA progress reports (`sped_progress_reports`). One durable logical
 *      key per `(learner_id, plan_version, cadence, period_key)`.
 *
 * Migration: drizzle/0423_family_offer_homework_meter_and_reports.sql
 */

import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  boolean,
  text,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

// ── Homework Helper monthly active-time meter ────────────────────────────────

export const learnerHomeworkUsage = pgTable(
  "learner_homework_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** Subscription-month period key (`YYYY-MM-DD..YYYY-MM-DD`). */
    periodKey: varchar("period_key", { length: 32 }).notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    committedSeconds: integer("committed_seconds").notNull().default(0),
    reservedSeconds: integer("reserved_seconds").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("learner_homework_usage_learner_period_unique").on(t.learnerId, t.periodKey),
    index("learner_homework_usage_tenant_idx").on(t.tenantId),
  ],
);

export const homeworkUsageIntervals = pgTable(
  "homework_usage_intervals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    canonicalSessionId: varchar("canonical_session_id", { length: 128 }).notNull(),
    periodKey: varchar("period_key", { length: 32 }).notNull(),
    deviceId: varchar("device_id", { length: 128 }),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    intervalStart: timestamp("interval_start", { withTimezone: true }).notNull(),
    intervalEnd: timestamp("interval_end", { withTimezone: true }).notNull(),
    engagedSeconds: integer("engaged_seconds").notNull().default(0),
    /** Net seconds charged after cross-device overlap deduplication. */
    chargedSeconds: integer("charged_seconds").notNull().default(0),
    sourceSurface: varchar("source_surface", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("homework_usage_intervals_idem_unique").on(t.idempotencyKey),
    index("homework_usage_intervals_learner_period_idx").on(
      t.learnerId,
      t.periodKey,
      t.intervalStart,
    ),
  ],
);

export const homeworkUsageLeases = pgTable(
  "homework_usage_leases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    canonicalSessionId: varchar("canonical_session_id", { length: 128 }).notNull(),
    periodKey: varchar("period_key", { length: 32 }).notNull(),
    deviceId: varchar("device_id", { length: 128 }),
    reservedSeconds: integer("reserved_seconds").notNull().default(0),
    /** active | committed | expired | released. */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("homework_usage_leases_learner_period_status_idx").on(
      t.learnerId,
      t.periodKey,
      t.status,
    ),
    index("homework_usage_leases_expiry_idx").on(t.expiresAt),
    uniqueIndex("homework_usage_leases_session_active_unique")
      .on(t.canonicalSessionId)
      .where(sql`${t.status} = 'active'`),
  ],
);

// ── Automated parent IEP progress report + recommendations bundles ───────────

export const familyIepReportBundles = pgTable(
  "family_iep_report_bundles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    /** monthly (Pro) | weekly (Premium). */
    cadence: varchar("cadence", { length: 16 }).notNull(),
    /** Canonical due period key (`YYYY-MM-DD..YYYY-MM-DD`). */
    periodKey: varchar("period_key", { length: 32 }).notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    timeZone: varchar("time_zone", { length: 64 }).notNull().default("UTC"),
    /** scheduled | generated | insufficient_evidence | no_linked_goals | failed. */
    status: varchar("status", { length: 32 }).notNull().default("scheduled"),
    evidenceCount: integer("evidence_count").notNull().default(0),
    independentCount: integer("independent_count").notNull().default(0),
    hintAssistedCount: integer("hint_assisted_count").notNull().default(0),
    goalLinkage: jsonb("goal_linkage").$type<Array<{ goalId: string; title: string; domain?: string }>>().notNull().default([]),
    sourceEvidenceRefs: jsonb("source_evidence_refs").$type<string[]>().notNull().default([]),
    summaryText: text("summary_text"),
    recommendationText: text("recommendation_text"),
    missingEvidenceNote: text("missing_evidence_note"),
    /** Always true: family report supplements official school IEP and never amends it. */
    supplementsOfficialIep: boolean("supplements_official_iep").notNull().default(true),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    readByUserId: uuid("read_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("family_iep_report_bundles_logical_key_unique").on(
      t.learnerId,
      t.planVersion,
      t.cadence,
      t.periodKey,
    ),
    index("family_iep_report_bundles_tenant_learner_idx").on(
      t.tenantId,
      t.learnerId,
      t.periodEnd,
    ),
  ],
);
