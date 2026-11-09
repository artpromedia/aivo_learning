/**
 * E5 — My learning, my voice (Oct 2026 master prompt; migration 0329).
 * API owner: family-svc (learner-self resolver, accommodation-request and
 * notification-task owners live there). Lifecycle owner: the learning-svc N5
 * subscriber (same precedent as the tutor-svc tables it already erases).
 *
 * Learner statements are expressions, never measured learning evidence.
 * Reflections are optional; skipping never touches academic credit. Shares
 * pin the exact support-card revision the learner previewed; conflicts with
 * authorized requirements become real review items routed to existing owners
 * (accommodation_change_requests / notification_tasks), never silent edits.
 */
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const emptyArray = sql`'[]'::jsonb`;

export const learnerGoals = pgTable(
  "learner_voice_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** LearnerExpression: { mode, value, symbolRefs } */
    statement: jsonb("statement").notNull(),
    /** learner | adult_assisted */
    contributorKind: text("contributor_kind").notNull(),
    contributorUserId: uuid("contributor_user_id").notNull(),
    /** Authorized objective refs only (server-validated), never free client codes. */
    objectiveRefs: jsonb("objective_refs").notNull().default(emptyArray),
    /** A learning-svc learner_projects id the goal is about (reference). */
    projectId: uuid("project_id"),
    /** LearnerExpression for the short next step. */
    nextStep: jsonb("next_step"),
    /** active | paused | done | withdrawn */
    status: text("status").notNull(),
    /** Learner's intended weekly time; checked against the existing day-capacity owner. */
    minutesPerWeek: integer("minutes_per_week"),
    /** fits | exceeds_capacity | unknown */
    workloadFit: text("workload_fit").notNull().default("unknown"),
    clientRequestId: text("client_request_id").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_voice_goals_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
    index("learner_voice_goals_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);

export const learnerReflections = pgTable(
  "learner_reflections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    goalId: uuid("goal_id").references(() => learnerGoals.id),
    /** References into the actual work (no FKs across owners). */
    projectId: uuid("project_id"),
    portfolioEntryId: uuid("portfolio_entry_id"),
    lessonSessionId: uuid("lesson_session_id"),
    artifactRevisionId: uuid("artifact_revision_id"),
    /** Record<ReflectionPrompt, LearnerExpression | null> */
    responses: jsonb("responses").notNull(),
    skipped: boolean("skipped").notNull().default(false),
    contributorKind: text("contributor_kind").notNull(),
    contributorUserId: uuid("contributor_user_id").notNull(),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_reflections_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
    index("learner_reflections_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
  ],
);

export const learnerSupportCardRevisions = pgTable(
  "learner_support_card_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    revision: integer("revision").notNull(),
    /** [{ key?, expression }] — selected strengths (learner-chosen, never diagnoses). */
    strengths: jsonb("strengths").notNull().default(emptyArray),
    /** [{ context, expression }] — contextual and revisable, not a learning style. */
    preferences: jsonb("preferences").notNull().default(emptyArray),
    /** [{ expression, example? }] — examples of support that helped. */
    usefulSupports: jsonb("useful_supports").notNull().default(emptyArray),
    /** [{ requestKey, expression?, context? }] */
    requests: jsonb("requests").notNull().default(emptyArray),
    contributorKind: text("contributor_kind").notNull(),
    contributorUserId: uuid("contributor_user_id").notNull(),
    isCurrent: boolean("is_current").notNull().default(true),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_support_card_revision_uq").on(t.tenantId, t.learnerId, t.revision),
    uniqueIndex("learner_support_card_current_uq").on(t.tenantId, t.learnerId).where(sql`is_current`),
    uniqueIndex("learner_support_card_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
  ],
);

export const learnerVoiceShares = pgTable(
  "learner_voice_shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** support_card | goal | reflection */
    subjectKind: text("subject_kind").notNull(),
    /** The pinned revision/goal/reflection id the learner previewed. */
    subjectId: uuid("subject_id").notNull(),
    /** guardians | teachers | care_team */
    audience: text("audience").notNull(),
    audienceUserIds: jsonb("audience_user_ids").notNull().default(emptyArray),
    /** The exact projection the audience sees (what the learner previewed). */
    preview: jsonb("preview").notNull(),
    /** active | revoked */
    status: text("status").notNull(),
    /** pending | acknowledged | routed_for_review */
    ackStatus: text("ack_status").notNull().default("pending"),
    acknowledgedByUserId: uuid("acknowledged_by_user_id"),
    acknowledgedAt: ts("acknowledged_at"),
    createdByKind: text("created_by_kind").notNull(),
    createdByUserId: uuid("created_by_user_id").notNull(),
    revokedAt: ts("revoked_at"),
    clientRequestId: text("client_request_id").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_voice_shares_client_uq").on(t.tenantId, t.learnerId, t.clientRequestId),
    index("learner_voice_shares_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);

export const learnerVoiceReviewItems = pgTable(
  "learner_voice_review_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    shareId: uuid("share_id").references(() => learnerVoiceShares.id),
    supportCardRevisionId: uuid("support_card_revision_id"),
    goalId: uuid("goal_id"),
    requestKey: text("request_key"),
    /** VOICE_CONFLICT_KINDS */
    conflictKind: text("conflict_kind").notNull(),
    detail: text("detail"),
    /** open | resolved | declined */
    status: text("status").notNull(),
    /** accommodation_change_request | guardian_review_task | teacher_review_task */
    routedTo: text("routed_to").notNull(),
    routedRefId: text("routed_ref_id"),
    resolvedByUserId: uuid("resolved_by_user_id"),
    resolvedAt: ts("resolved_at"),
    resolution: text("resolution"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("learner_voice_review_items_uq")
      .on(t.tenantId, t.learnerId, t.conflictKind, t.requestKey, t.supportCardRevisionId)
      .where(sql`status = 'open'`),
    index("learner_voice_review_items_learner_idx").on(t.tenantId, t.learnerId, t.status),
  ],
);
