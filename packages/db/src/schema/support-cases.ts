/**
 * F5 — human resolution of persistent learning / access difficulties
 * (migration 0310).
 *
 * Owner: recommendation-svc (it owns the findings monitor, the
 * recommendation lifecycle and the notification tasks a case fans out to).
 * A CASE is the accountable wrapper over repeated signals: one open case per
 * (learner, dedup key); repeated signals MERGE into it (an event), they never
 * create a sibling. Cases distinguish educational urgency from the existing
 * safeguarding/support incident processes (which keep their own tables).
 *
 * Truth rules:
 *   * a case cites real evidence (finding ids, observation ids, recommendation
 *     ids) — never prose about the child;
 *   * assignment grants NO access: every reviewer read/write still goes
 *     through resolveLearnerAccess with the reviewer's own relationship;
 *   * acknowledgement is not resolution; notification delivery is not
 *     resolution; resolution requires an applied-action receipt AND an
 *     outcome check that satisfies the configured closure criteria;
 *   * when nobody qualified is available or a deadline expires, the case
 *     is marked `reviewer_unavailable` / `escalated` and the existing safe
 *     instructional policy is RECORDED as applied — no reviewer is invented
 *     and adaptation does not continue indefinitely past the boundary;
 *   * handoff / leave reassignment and every transition are append-only
 *     events.
 */
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const SUPPORT_CASE_CATEGORIES = [
  "access_failure",
  "instructional_plateau",
  "repeated_uncertainty",
  "unresolved_conflict",
  "nonclinical_support_need",
] as const;
export type SupportCaseCategory = (typeof SUPPORT_CASE_CATEGORIES)[number];

export const SUPPORT_CASE_STATUSES = [
  "open",
  "assigned",
  "acknowledged",
  "in_progress",
  "awaiting_outcome",
  "escalated",
  "reviewer_unavailable",
  "resolved",
  "closed",
] as const;
export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

export const SUPPORT_CASE_TRANSITIONS: Record<SupportCaseStatus, readonly SupportCaseStatus[]> = {
  open: ["assigned", "escalated", "reviewer_unavailable", "closed"],
  assigned: ["acknowledged", "assigned", "escalated", "reviewer_unavailable", "closed"],
  acknowledged: ["in_progress", "assigned", "escalated", "reviewer_unavailable", "closed"],
  in_progress: ["awaiting_outcome", "assigned", "escalated", "closed"],
  awaiting_outcome: ["resolved", "in_progress", "assigned", "escalated", "closed"],
  escalated: ["assigned", "reviewer_unavailable", "closed"],
  reviewer_unavailable: ["assigned", "escalated", "closed"],
  resolved: ["closed", "in_progress"],
  closed: ["open"],
};

export const SUPPORT_CASE_URGENCIES = ["routine", "elevated", "urgent"] as const;

export const learningSupportCases = pgTable(
  "learning_support_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    learnerId: uuid("learner_id").notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    /** `<category>:<subjectKey>:<skillId|*>` — one open case per learner per key. */
    dedupKey: text("dedup_key").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("open"),
    urgency: varchar("urgency", { length: 16 }).notNull().default("routine"),
    /** Educational urgency ≠ safeguarding; a safeguarding concern links to its own process. */
    safeguardingRef: text("safeguarding_ref"),
    subjectKey: text("subject_key"),
    skillId: text("skill_id"),
    /** { findingIds: [], observationIds: [], recommendationIds: [], signalCount } */
    evidenceRefs: jsonb("evidence_refs").notNull().default({}),
    /** Count of merged signals; drives "do not flood" — never one alert per attempt. */
    signalCount: integer("signal_count").notNull().default(1),
    lastSignalAt: timestamp("last_signal_at").notNull().defaultNow(),
    ownerUserId: varchar("owner_user_id", { length: 128 }),
    ownerRole: varchar("owner_role", { length: 40 }),
    assignedAt: timestamp("assigned_at"),
    acknowledgedAt: timestamp("acknowledged_at"),
    nextAction: text("next_action"),
    nextActionDueAt: timestamp("next_action_due_at"),
    /** Configurable per tenant policy; defaults from the service config. */
    reviewDeadlineAt: timestamp("review_deadline_at"),
    /** [{ level, role, userId? }] */
    escalationRoute: jsonb("escalation_route").notNull().default([]),
    escalationLevel: integer("escalation_level").notNull().default(0),
    /** Closure criteria: { requiresAppliedAction, requiresOutcomeCheck, outcomeWindowDays, acceptedReasons[] } */
    closureCriteria: jsonb("closure_criteria").notNull().default({}),
    /** Recorded when the safe instructional policy was applied for want of a reviewer. */
    safePolicyApplied: jsonb("safe_policy_applied"),
    resolvedAt: timestamp("resolved_at"),
    closedAt: timestamp("closed_at"),
    closedBy: varchar("closed_by", { length: 128 }),
    closureReason: text("closure_reason"),
    reopenCount: integer("reopen_count").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lsc_open_dedup")
      .on(t.learnerId, t.dedupKey)
      .where(sql`${t.status} <> 'closed'`),
    index("idx_lsc_tenant_status").on(t.tenantId, t.status, t.reviewDeadlineAt),
    index("idx_lsc_owner").on(t.ownerUserId, t.status),
    index("idx_lsc_learner").on(t.learnerId, t.createdAt),
  ],
);

export const SUPPORT_CASE_EVENT_KINDS = [
  "created",
  "signal_merged",
  "assigned",
  "reassigned",
  "handoff",
  "acknowledged",
  "action_recorded",
  "outcome_recorded",
  "deadline_set",
  "escalated",
  "reviewer_unavailable",
  "safe_policy_applied",
  "resolved",
  "closed",
  "reopened",
] as const;

/** Append-only audit trail of the case. */
export const learningSupportCaseEvents = pgTable(
  "learning_support_case_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => learningSupportCases.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 }).notNull(),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    /** Ids and codes only. */
    detail: jsonb("detail").notNull().default({}),
    /** Idempotency anchor for job-emitted events. */
    eventKey: text("event_key"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("idx_lsce_case").on(t.caseId, t.createdAt),
    uniqueIndex("uq_lsce_event_key").on(t.eventKey).where(sql`${t.eventKey} IS NOT NULL`),
  ],
);

export const SUPPORT_CASE_ACTION_KINDS = [
  "recommendation_applied",
  "accommodation_requested",
  "instructional_adjustment",
  "human_session",
  "access_fix",
  "referral_nonclinical",
] as const;

/** Applied-intervention receipt + its outcome check. */
export const learningSupportCaseActions = pgTable(
  "learning_support_case_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => learningSupportCases.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 40 }).notNull(),
    /** Real receipt: { recommendationId, appliedReceipt } | { sessionRef } | { requestId }. Required. */
    receipt: jsonb("receipt").notNull(),
    appliedBy: varchar("applied_by", { length: 128 }).notNull(),
    appliedByRole: varchar("applied_by_role", { length: 40 }).notNull(),
    appliedAt: timestamp("applied_at").notNull(),
    outcomeCheckDueAt: timestamp("outcome_check_due_at").notNull(),
    /** { observedAt, evidenceIds, verdict: improved|unchanged|worsened|insufficient_evidence } */
    outcome: jsonb("outcome"),
    outcomeRecordedAt: timestamp("outcome_recorded_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_lsca_case").on(t.caseId, t.appliedAt)],
);

/** Reviewer availability (leave/absence) used for reassignment; never grants access. */
export const supportReviewerAvailability = pgTable(
  "support_reviewer_availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    userId: varchar("user_id", { length: 128 }).notNull(),
    /** available | on_leave */
    status: varchar("status", { length: 16 }).notNull().default("available"),
    from: timestamp("from_at"),
    until: timestamp("until_at"),
    backupUserId: varchar("backup_user_id", { length: 128 }),
    note: text("note"),
    updatedBy: varchar("updated_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_sra_tenant_user").on(t.tenantId, t.userId)],
);
