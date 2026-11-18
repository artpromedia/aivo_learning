import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";

/**
 * Immutable planned Today task occurrences (G2 & G8).
 * Binds each planned task slot to its selected objective/content/assignment version,
 * launched session, canonical completion receipt, and optional device-bound offline grant.
 */
export const learnerPlanTaskOccurrences = pgTable(
  "learner_plan_task_occurrences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    planId: text("plan_id").notNull(),
    civilDay: text("civil_day").notNull(),
    timeZone: text("time_zone").notNull().default("UTC"),
    slotKey: text("slot_key").notNull(),
    category: text("category").notNull(),
    targetKind: text("target_kind").notNull(),
    tutorSlug: text("tutor_slug"),
    objectiveId: text("objective_id"),
    graphSkillId: text("graph_skill_id"),
    contentVersion: text("content_version"),
    assignmentId: text("assignment_id"),
    assignmentVersion: integer("assignment_version"),
    evidenceMode: text("evidence_mode").notNull().default("scored"),
    state: text("state").notNull().default("ready"),
    launchedSessionId: uuid("launched_session_id"),
    completionId: uuid("completion_id"),
    offlineGrantId: uuid("offline_grant_id"),
    durationMinutes: integer("duration_minutes").notNull().default(10),
    metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_learner_plan_task_occ_slot").on(t.tenantId, t.learnerId, t.planId, t.slotKey),
    index("idx_learner_plan_task_occ_day").on(t.tenantId, t.learnerId, t.civilDay),
    index("idx_learner_plan_task_occ_session").on(t.launchedSessionId),
    check(
      "chk_learner_plan_task_occ_category",
      sql`${t.category} IN ('required', 'selected', 'optional', 'reset', 'enrichment')`,
    ),
    check(
      "chk_learner_plan_task_occ_evidence_mode",
      sql`${t.evidenceMode} IN ('scored', 'practice_only', 'observation', 'participation', 'unscored')`,
    ),
    check(
      "chk_learner_plan_task_occ_state",
      sql`${t.state} IN ('ready', 'in-progress', 'completed', 'unavailable', 'pending-validation')`,
    ),
  ],
);

/**
 * Post-completion optional enrichment progress & saved position (G9).
 * Strictly isolated from academic mastery and daily completion requirements.
 */
export const learnerEnrichmentSessions = pgTable(
  "learner_enrichment_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    offerId: text("offer_id").notNull(),
    activityKind: text("activity_kind").notNull(),
    subjectKey: text("subject_key").notNull(),
    tutorSlug: text("tutor_slug"),
    contentId: text("content_id").notNull(),
    contentVersion: text("content_version").notNull(),
    status: text("status").notNull().default("in_progress"),
    narrationEnabled: boolean("narration_enabled").notNull().default(false),
    positionUnit: text("position_unit").notNull().default("step"),
    positionIndex: integer("position_index").notNull().default(0),
    civilDay: text("civil_day"),
    metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_learner_enrichment_content").on(t.tenantId, t.learnerId, t.contentId),
    index("idx_learner_enrichment_learner").on(t.tenantId, t.learnerId, t.updatedAt),
    check(
      "chk_learner_enrichment_kind",
      sql`${t.activityKind} IN ('skill_practice', 'reading_chapter', 'project')`,
    ),
    check(
      "chk_learner_enrichment_status",
      sql`${t.status} IN ('offered', 'in_progress', 'done', 'declined')`,
    ),
    check(
      "chk_learner_enrichment_pos_unit",
      sql`${t.positionUnit} IN ('chapter', 'page', 'step', 'milestone')`,
    ),
  ],
);

export type LearnerPlanTaskOccurrenceRow = typeof learnerPlanTaskOccurrences.$inferSelect;
export type NewLearnerPlanTaskOccurrenceRow = typeof learnerPlanTaskOccurrences.$inferInsert;
export type LearnerEnrichmentSessionRow = typeof learnerEnrichmentSessions.$inferSelect;
export type NewLearnerEnrichmentSessionRow = typeof learnerEnrichmentSessions.$inferInsert;
