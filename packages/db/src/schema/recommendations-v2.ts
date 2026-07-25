import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Canonical recommendation lifecycle vocabulary (ADR 0011 §5). The legacy
 * PENDING/APPROVED/AMENDED/DECLINED/APPLIED/FAILED states remain valid;
 * the additions make corroboration, review, deferral, expiry, application
 * progress, supersession and withdrawal first-class instead of implicit.
 */
export const RECOMMENDATION_V2_STATUSES = [
  "CORROBORATING",
  "READY_FOR_REVIEW",
  "PENDING",
  "CHANGES_REQUESTED",
  "APPROVED",
  "AMENDED",
  "DECLINED",
  "DEFERRED",
  "EXPIRED",
  "APPLYING",
  "APPLIED",
  "FAILED",
  "SUPERSEDED",
  "WITHDRAWN",
] as const;
export type RecommendationV2Status = (typeof RECOMMENDATION_V2_STATUSES)[number];

/** States in which a duplicate candidate must be suppressed (dedup scope). */
export const RECOMMENDATION_V2_OPEN_STATUSES = [
  "CORROBORATING",
  "READY_FOR_REVIEW",
  "PENDING",
  "CHANGES_REQUESTED",
  "APPROVED",
  "AMENDED",
  "APPLYING",
] as const;

export const profileRecommendationsV2 = pgTable(
  "profile_recommendations_v2",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id").notNull(),
    /**
     * NOT NULL since migration 0176 — the store populates it from the
     * authoritative learner row, never from a request body.
     */
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    districtId: text("district_id"),
    type: varchar("type", { length: 80 }).notNull(),
    title: text("title").notNull(),
    parentSummary: text("parent_summary").notNull(),
    /** Audience-specific summaries (Phase 9). Parent summary stays canonical. */
    teacherSummary: text("teacher_summary"),
    therapistSummary: text("therapist_summary"),
    /** Privacy-safe category for district aggregate reporting. */
    districtCategory: varchar("district_category", { length: 60 }),
    currentValue: jsonb("current_value"),
    proposedValue: jsonb("proposed_value"),
    amendedValue: jsonb("amended_value"),
    confidence: real("confidence").notNull(),
    /** insufficient | minimal | adequate | strong. */
    evidenceSufficiency: varchar("evidence_sufficiency", { length: 20 })
      .default("minimal")
      .notNull(),
    severity: varchar("severity", { length: 20 }).default("notice").notNull(),
    evidenceJson: jsonb("evidence_json").default([]),
    /** Canonical finding that produced this recommendation, when any. */
    findingId: uuid("finding_id"),
    /** Governed profile version the proposal was computed against. */
    baseProfileVersion: integer("base_profile_version"),
    /** Observed-state checkpoint version cited by the proposal. */
    baseObservedStateVersion: integer("base_observed_state_version"),
    requiresParentApproval: boolean("requires_parent_approval").default(true).notNull(),
    affectsIep: boolean("affects_iep").default(false).notNull(),
    affectsInstructionalAccess: boolean("affects_instructional_access").default(false).notNull(),
    reversible: boolean("reversible").default(true).notNull(),
    status: varchar("status", { length: 30 }).default("PENDING").notNull(),
    declineReason: text("decline_reason"),
    /** Stable duplicate-suppression key (type + subject/skill + direction). */
    dedupKey: varchar("dedup_key", { length: 160 }),
    /** No new candidate with the same dedupKey until this passes. */
    cooldownUntil: timestamp("cooldown_until"),
    expiresAt: timestamp("expires_at"),
    supersededBy: uuid("superseded_by"),
    /** Verified decision actor — derived server-side, never client-supplied. */
    decidedBy: uuid("decided_by"),
    decidedRole: varchar("decided_role", { length: 30 }),
    decidedAt: timestamp("decided_at"),
    /**
     * Durable application receipt: which rows changed, profile version
     * created, projection versions, outbox event ids. APPLIED is invalid
     * without one (CI gate).
     */
    appliedReceipt: jsonb("applied_receipt"),
    /** [{ role, userId? }] — audiences that must be notified. */
    requiredRecipients: jsonb("required_recipients").default([]),
    modelVersion: varchar("model_version", { length: 60 }),
    policyVersion: varchar("policy_version", { length: 60 }),
    promptVersion: varchar("prompt_version", { length: 60 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    appliedAt: timestamp("applied_at"),
  },
  (table) => [
    index("idx_recommendations_v2_learner").on(table.learnerId),
    index("idx_recommendations_v2_status").on(table.status),
    index("idx_recommendations_v2_type").on(table.type),
    index("idx_recommendations_v2_tenant").on(table.tenantId),
    index("idx_recommendations_v2_tenant_learner_status").on(
      table.tenantId,
      table.learnerId,
      table.status,
      table.createdAt,
    ),
    index("idx_recommendations_v2_school").on(table.tenantId, table.schoolId, table.createdAt),
    uniqueIndex("uq_recommendations_v2_open_dedup")
      .on(table.learnerId, table.dedupKey)
      .where(
        sql`${table.dedupKey} IS NOT NULL AND ${table.status} IN ('CORROBORATING', 'READY_FOR_REVIEW', 'PENDING', 'CHANGES_REQUESTED', 'APPROVED', 'AMENDED', 'APPLYING')`,
      ),
  ],
);

export const profileRecommendationSnapshots = pgTable(
  "profile_recommendation_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recommendationId: uuid("recommendation_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    beforeJson: jsonb("before_json").default({}),
    afterJson: jsonb("after_json").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_recommendation_snapshots_rec").on(table.recommendationId),
    index("idx_recommendation_snapshots_learner").on(table.learnerId),
  ],
);
