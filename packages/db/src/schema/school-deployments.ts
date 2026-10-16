/**
 * F7 — school implementation, pilot review and renewal (migration 0312).
 *
 * Owner: admin-svc platform namespace (deployment record, milestones,
 * tasks, reviews); billing-svc keeps every entitlement write and provides
 * the entitlement-effect PREVIEW a review consults before any paid or
 * destructive transition. This is a checklist + evidence ledger over the
 * existing pilot/provisioning/billing tools — not a CRM.
 *
 * Truth rules:
 *   * product-OBSERVED milestones (telemetry: first assignment row, first
 *     completed lesson session, accepted invitation, roster rows) are
 *     stored separately from human ATTESTATIONS (who, when, evidence);
 *     a sent invitation or a provisioned seat is never participation;
 *   * tasks are deduplicated by key while open; manual updates carry
 *     actor, timestamp and evidence refs;
 *   * learning findings (F4) and open cases (F5) are referenced by
 *     protocol id / aggregate counts only — never child records — so
 *     sales/finance operators see no learner data;
 *   * a review outcome (expand | revise | extend | pause | end) records
 *     reasons and the entitlement preview it was decided on; the actual
 *     renewal/seat change is an idempotent billing-svc write whose receipt
 *     is stored here.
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

export const SCHOOL_DEPLOYMENT_STATUSES = [
  "planning",
  "launching",
  "active",
  "in_review",
  "renewal_pending",
  "expanded",
  "revised",
  "extended",
  "paused",
  "ended",
] as const;
export type SchoolDeploymentStatus = (typeof SCHOOL_DEPLOYMENT_STATUSES)[number];

export const SCHOOL_DEPLOYMENT_MILESTONE_KEYS = [
  "roster_ready",
  "devices_ready",
  "teachers_prepared",
  "guardians_onboarded",
  "first_assignment",
  "first_completed_learning",
  "review_scheduled",
] as const;
export type SchoolDeploymentMilestoneKey = (typeof SCHOOL_DEPLOYMENT_MILESTONE_KEYS)[number];

export const schoolDeployments = pgTable(
  "school_deployments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    /** Links to the existing pilot/contract truth, by id only. */
    enterpriseContractId: uuid("enterprise_contract_id"),
    subscriptionId: uuid("subscription_id"),
    status: varchar("status", { length: 24 }).notNull().default("planning"),
    /** { name, email, role } — the accountable school contact (an adult staff member). */
    schoolContact: jsonb("school_contact").notNull().default({}),
    /** AIVO-side accountable owner (platform user id + role). */
    aivoOwnerUserId: varchar("aivo_owner_user_id", { length: 128 }).notNull(),
    aivoOwnerRole: varchar("aivo_owner_role", { length: 40 }).notNull(),
    /** Declared launch scope: { subjects, gradeBands, learnersPlanned, language, accommodations, contentScopeKey? } */
    launchScope: jsonb("launch_scope").notNull().default({}),
    /** Agreed objectives: [{ id, text, measure, target, protocolId? }] */
    objectives: jsonb("objectives").notNull().default([]),
    /** Planned milestone dates: { <milestoneKey>: ISO date } */
    milestonePlan: jsonb("milestone_plan").notNull().default({}),
    /** Review schedule: [{ at, kind: 'midpoint'|'final'|'renewal' }] */
    reviewSchedule: jsonb("review_schedule").notNull().default([]),
    nextReviewAt: timestamp("next_review_at"),
    /** Aggregated signals refreshed by the telemetry job (counts only). */
    signals: jsonb("signals").notNull().default({}),
    signalsAsOf: timestamp("signals_as_of"),
    version: integer("version").notNull().default(1),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_sd_tenant_school_active")
      .on(t.tenantId, sql`coalesce(${t.schoolId}, '00000000-0000-0000-0000-000000000000'::uuid)`)
      .where(sql`${t.status} NOT IN ('ended')`),
    index("idx_sd_status_review").on(t.status, t.nextReviewAt),
    index("idx_sd_owner").on(t.aivoOwnerUserId),
  ],
);

export const schoolDeploymentMilestones = pgTable(
  "school_deployment_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deploymentId: uuid("deployment_id")
      .notNull()
      .references(() => schoolDeployments.id, { onDelete: "cascade" }),
    milestoneKey: varchar("milestone_key", { length: 40 }).notNull(),
    /** not_started | observed | attested | blocked */
    status: varchar("status", { length: 16 }).notNull().default("not_started"),
    /** Product-observed evidence: when + which telemetry source + counts (never learner ids). */
    observedAt: timestamp("observed_at"),
    observedSource: jsonb("observed_source"),
    /** Human attestation: { userId, role, at, evidenceRefs: [], note } */
    attestedAt: timestamp("attested_at"),
    attestedBy: varchar("attested_by", { length: 128 }),
    attestation: jsonb("attestation"),
    blocker: text("blocker"),
    blockerSince: timestamp("blocker_since"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_sdm_deployment_key").on(t.deploymentId, t.milestoneKey)],
);

export const schoolDeploymentTasks = pgTable(
  "school_deployment_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deploymentId: uuid("deployment_id")
      .notNull()
      .references(() => schoolDeployments.id, { onDelete: "cascade" }),
    /** `<deploymentId>:<kind>:<ref>` — one open task per key. */
    dedupKey: text("dedup_key").notNull(),
    kind: varchar("kind", { length: 48 }).notNull(),
    title: text("title").notNull(),
    /** telemetry | manual */
    source: varchar("source", { length: 16 }).notNull(),
    /** open | in_progress | done | dismissed */
    status: varchar("status", { length: 16 }).notNull().default("open"),
    ownerUserId: varchar("owner_user_id", { length: 128 }),
    ownerRole: varchar("owner_role", { length: 40 }),
    dueAt: timestamp("due_at"),
    /** { refs: [], note } with actor + timestamp on every manual update. */
    evidence: jsonb("evidence").notNull().default({}),
    updatedBy: varchar("updated_by", { length: 128 }),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_sdt_open_dedup")
      .on(t.dedupKey)
      .where(sql`${t.status} IN ('open','in_progress')`),
    index("idx_sdt_deployment_status").on(t.deploymentId, t.status),
  ],
);

export const SCHOOL_DEPLOYMENT_REVIEW_OUTCOMES = ["expand", "revise", "extend", "pause", "end"] as const;

export const schoolDeploymentReviews = pgTable(
  "school_deployment_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deploymentId: uuid("deployment_id")
      .notNull()
      .references(() => schoolDeployments.id, { onDelete: "cascade" }),
    /** midpoint | final | renewal */
    kind: varchar("kind", { length: 16 }).notNull(),
    outcome: varchar("outcome", { length: 16 }).notNull(),
    reasons: jsonb("reasons").notNull().default([]),
    /** Evidence summary: { milestones: {...}, objectives: [{ id, status, protocolId?, exportDigest? }], openCases: { count, byCategory }, signals } — aggregates only. */
    evidence: jsonb("evidence").notNull().default({}),
    /** Entitlement-effect preview consulted (billing-svc), stored verbatim with its digest. */
    entitlementPreview: jsonb("entitlement_preview"),
    /** Idempotent billing write receipt, when the outcome changed entitlements. */
    billingReceipt: jsonb("billing_receipt"),
    decidedBy: varchar("decided_by", { length: 128 }).notNull(),
    decidedByRole: varchar("decided_by_role", { length: 40 }).notNull(),
    decidedAt: timestamp("decided_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_sdr_deployment").on(t.deploymentId, t.decidedAt)],
);
