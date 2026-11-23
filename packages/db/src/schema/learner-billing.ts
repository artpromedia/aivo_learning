/**
 * Per-learner subscription, usage-metering, upgrade-request, and
 * enterprise-contract schema.
 *
 * Consumer subscriptions are assigned to LEARNERS (not just the family
 * tenant): one family can hold Learner A → Free, Learner B → Pro,
 * Learner C → Premium simultaneously. The parent/account owner remains the
 * Stripe customer, but each subscription item maps to a learner via
 * `learner_plan_assignments`.
 *
 * Canonical plan/subject/tutor identifiers come from
 * `@aivo/billing-entitlements`; the varchar columns here store those ids.
 *
 * Migration: drizzle/0133_learner_subscriptions_usage.sql
 */

import {
  pgTable,
  pgView,
  uuid,
  varchar,
  timestamp,
  jsonb,
  boolean,
  integer,
  text,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { subscriptions } from "./billing.js";

// ── per-learner plan ownership ──────────────────────────────────────────────

const assignmentColumns = () => ({
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    accountOwnerId: uuid("account_owner_id").references(() => users.id),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Canonical plan id: free | pro | premium | enterprise. */
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
    /** Stripe subscription item id this learner maps to. */
    subscriptionItemId: varchar("subscription_item_id", { length: 255 }),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).defaultNow().notNull(),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    graceEndsAt: timestamp("grace_ends_at", { withTimezone: true }),
    /** free | consumer | enterprise. */
    sponsorshipType: varchar("sponsorship_type", { length: 16 }).notNull().default("consumer"),
    enterpriseContractId: uuid("enterprise_contract_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const effectiveLearnerPlanAssignments = pgView(
  "effective_learner_plan_assignments", { ...assignmentColumns(), isFamilyTrial: boolean("is_family_trial").notNull() },
).existing();

export const learnerPlanAssignments = pgTable(
  "learner_plan_assignments", assignmentColumns(),
  (t) => [
    index("learner_plan_assignments_learner_idx").on(t.learnerId),
    index("learner_plan_assignments_tenant_idx").on(t.tenantId),
    // At most one live assignment per learner.
    uniqueIndex("learner_plan_assignments_learner_active_unique")
      .on(t.learnerId)
      .where(sql`${t.status} in ('active','trialing','grace','past_due')`),
    // …and the mirror: one live subscription item grants access to exactly
    // ONE learner. Subscriptions are strictly per learner — a Stripe item
    // shared by two learners is a data error, refused at reconcile time and
    // made impossible here under concurrency.
    uniqueIndex("learner_plan_assignments_item_active_unique")
      .on(t.subscriptionItemId)
      .where(
        sql`${t.status} in ('active','trialing','grace','past_due') and ${t.subscriptionItemId} is not null`,
      ),
  ],
);

export const familyPlanTrials = pgTable(
  "family_plan_trials",
  {
    tenantId: uuid("tenant_id")
      .primaryKey()
      .references(() => tenants.id, { onDelete: "cascade" }),
    id: uuid("id").defaultRandom().notNull().unique(),
    learnerId: uuid("learner_id").references(() => learners.id, { onDelete: "set null" }),
    accountOwnerId: uuid("account_owner_id").references(() => users.id, { onDelete: "set null" }),
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("family_plan_trials_learner_idx").on(t.learnerId)],
);

// ── Pro additional-subject selections ───────────────────────────────────────

export const learnerSubjectSelections = pgTable(
  "learner_subject_selections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    subscriptionItemId: varchar("subscription_item_id", { length: 255 }),
    /** Canonical subject id (e.g. "science", "coding"). */
    subjectId: varchar("subject_id", { length: 40 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    selectedBy: uuid("selected_by").references(() => users.id),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).defaultNow().notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learner_subject_selections_learner_idx").on(t.learnerId),
    // No duplicate active selection of the same subject for a learner. The
    // "at most two active" cap is enforced transactionally in the API
    // (validateProSubjectSelections under a row lock).
    uniqueIndex("learner_subject_selections_active_unique")
      .on(t.learnerId, t.subjectId)
      .where(sql`${t.status} = 'active'`),
  ],
);

// ── weekly usage metering ───────────────────────────────────────────────────

export const learningUsageSessions = pgTable(
  "learning_usage_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    subjectId: varchar("subject_id", { length: 40 }),
    tutorKey: varchar("tutor_key", { length: 20 }),
    lessonSessionId: uuid("lesson_session_id"),
    /** Week key (YYYY-MM-DD of the week's start) in the learner's timezone. */
    usageWeek: varchar("usage_week", { length: 10 }).notNull(),
    planId: varchar("plan_id", { length: 20 }),
    planVersion: varchar("plan_version", { length: 40 }),
    sourcePlatform: varchar("source_platform", { length: 20 }),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    activeSeconds: integer("active_seconds").notNull().default(0),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learning_usage_sessions_learner_week_idx").on(t.learnerId, t.usageWeek),
    uniqueIndex("learning_usage_sessions_idem_unique")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
  ],
);

export const learningUsageEvents = pgTable(
  "learning_usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .references(() => learningUsageSessions.id)
      .notNull(),
    learnerId: uuid("learner_id").notNull(),
    usageWeek: varchar("usage_week", { length: 10 }).notNull(),
    /** reserve | heartbeat | commit | adjust | expire. */
    kind: varchar("kind", { length: 20 }).notNull(),
    activeSecondsDelta: integer("active_seconds_delta").notNull().default(0),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 160 }),
    sourcePlatform: varchar("source_platform", { length: 20 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learning_usage_events_session_idx").on(t.sessionId),
    index("learning_usage_events_learner_week_idx").on(t.learnerId, t.usageWeek),
    uniqueIndex("learning_usage_events_idem_unique")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
  ],
);

export const learnerWeeklyUsage = pgTable(
  "learner_weekly_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    usageWeek: varchar("usage_week", { length: 10 }).notNull(),
    /** "__pooled__" for the Free pooled allowance, or a subject id for per-subject metering. */
    poolingKey: varchar("pooling_key", { length: 40 }).notNull().default("__pooled__"),
    committedSeconds: integer("committed_seconds").notNull().default(0),
    reservedSeconds: integer("reserved_seconds").notNull().default(0),
    planId: varchar("plan_id", { length: 20 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("learner_weekly_usage_unique").on(t.learnerId, t.usageWeek, t.poolingKey),
  ],
);

export const usageReservations = pgTable(
  "usage_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    sessionId: uuid("session_id"),
    usageWeek: varchar("usage_week", { length: 10 }).notNull(),
    poolingKey: varchar("pooling_key", { length: 40 }).notNull().default("__pooled__"),
    reservedSeconds: integer("reserved_seconds").notNull().default(0),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("usage_reservations_learner_week_idx").on(t.learnerId, t.usageWeek, t.status),
    index("usage_reservations_expiry_idx").on(t.expiresAt),
  ],
);

export const usageAdjustments = pgTable(
  "usage_adjustments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    usageWeek: varchar("usage_week", { length: 10 }).notNull(),
    poolingKey: varchar("pooling_key", { length: 40 }).notNull().default("__pooled__"),
    secondsDelta: integer("seconds_delta").notNull(),
    reason: varchar("reason", { length: 64 }),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("usage_adjustments_learner_week_idx").on(t.learnerId, t.usageWeek)],
);

// ── parent upgrade requests ─────────────────────────────────────────────────

export const learnerUpgradeRequests = pgTable(
  "learner_upgrade_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    requestedByUserId: uuid("requested_by_user_id").references(() => users.id),
    requestedSubjectId: varchar("requested_subject_id", { length: 40 }),
    requestedTutorKey: varchar("requested_tutor_key", { length: 20 }),
    /**
     * Relationship-limit upgrade requests (parent care-team seats) reuse this
     * table. `requested_role` is the care-team role the parent tried to add
     * (parent | caregiver | therapist | teacher); current_limit/current_count
     * snapshot the seat state at request time for the parent-facing email.
     */
    requestedRole: varchar("requested_role", { length: 20 }),
    requestedRelationshipSource: varchar("requested_relationship_source", { length: 24 }),
    currentLimit: integer("current_limit"),
    currentCount: integer("current_count"),
    currentPlanId: varchar("current_plan_id", { length: 20 }),
    recommendedPlanId: varchar("recommended_plan_id", { length: 20 }),
    /**
     * weekly_minutes_exhausted | subject_locked | tutor_locked
     * | pro_subject_limit_reached | premium_specialist_requested
     * | subscription_inactive | relationship_{parent,caregiver,therapist,teacher}_limit_reached
     */
    reason: varchar("reason", { length: 48 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    parentUserId: uuid("parent_user_id").references(() => users.id),
    notificationStatus: varchar("notification_status", { length: 20 }).notNull().default("pending"),
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
    actedOnAt: timestamp("acted_on_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** learner|parent|reason|subject|tutor|plan — enforces idempotency/cooldown on open requests. */
    dedupeKey: varchar("dedupe_key", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learner_upgrade_requests_learner_idx").on(t.learnerId, t.createdAt),
    index("learner_upgrade_requests_parent_idx").on(t.parentUserId, t.status),
    uniqueIndex("learner_upgrade_requests_dedupe_unique")
      .on(t.dedupeKey)
      .where(sql`${t.status} = 'pending' and ${t.dedupeKey} is not null`),
  ],
);

// ── enterprise contracts ────────────────────────────────────────────────────

export const enterpriseContracts = pgTable(
  "enterprise_contracts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    organizationName: varchar("organization_name", { length: 255 }),
    contractRef: varchar("contract_ref", { length: 120 }),
    /** seat | learner. */
    pricingModel: varchar("pricing_model", { length: 20 }).notNull().default("seat"),
    seatLimit: integer("seat_limit"),
    /** active | grace | suspended | expired | pilot. */
    status: varchar("status", { length: 20 }).notNull().default("active"),
    /** Contract version, for audit history and amendment tracking. */
    contractVersion: varchar("contract_version", { length: 40 }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    graceEndsAt: timestamp("grace_ends_at", { withTimezone: true }),
    isPilot: boolean("is_pilot").notNull().default(false),
    usagePolicy: jsonb("usage_policy").default({}),
    // ── per-learner collaboration (care-team) limits ──────────────────────
    // Explicitly provisioned during contract setup. NULL on an individual
    // field means "unlimited for this contract"; but until
    // `collaboration_limits_provisioned` is true the resolver fails safe
    // (denies) so a contract is never silently treated as unlimited.
    collaborationLimitsProvisioned: boolean("collaboration_limits_provisioned")
      .notNull()
      .default(false),
    parentsPerLearner: integer("parents_per_learner"),
    caregiversPerLearner: integer("caregivers_per_learner"),
    parentInvitedTherapistsPerLearner: integer("parent_invited_therapists_per_learner"),
    parentInvitedTeachersPerLearner: integer("parent_invited_teachers_per_learner"),
    districtAssignedTeachers: integer("district_assigned_teachers"),
    districtAssignedTherapists: integer("district_assigned_therapists"),
    allowParentInvitations: boolean("allow_parent_invitations").notNull().default(true),
    allowCaregiverInvitations: boolean("allow_caregiver_invitations").notNull().default(true),
    allowTeacherInvitations: boolean("allow_teacher_invitations").notNull().default(true),
    allowTherapistInvitations: boolean("allow_therapist_invitations").notNull().default(true),
    // Change metadata of the CURRENT collaboration limits (migration 0369):
    // why, under which reference, from when, by whom, and the operation
    // receipt that set them. History lives in operation_receipts/audit.
    collaborationLimitsReason: text("collaboration_limits_reason"),
    collaborationLimitsReference: varchar("collaboration_limits_reference", { length: 128 }),
    collaborationLimitsEffectiveAt: timestamp("collaboration_limits_effective_at", { withTimezone: true }),
    collaborationLimitsUpdatedBy: varchar("collaboration_limits_updated_by", { length: 128 }),
    collaborationLimitsUpdatedAt: timestamp("collaboration_limits_updated_at", { withTimezone: true }),
    collaborationLimitsOperationId: varchar("collaboration_limits_operation_id", { length: 128 }),
    districtId: uuid("district_id"),
    schoolId: uuid("school_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("enterprise_contracts_tenant_idx").on(t.tenantId),
    index("enterprise_contracts_status_idx").on(t.status),
  ],
);

export const enterpriseContractEntitlements = pgTable(
  "enterprise_contract_entitlements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contractId: uuid("contract_id")
      .references(() => enterpriseContracts.id)
      .notNull(),
    /**
     * all | subject | tutor | addon. "all" = all-access CONTENT; subject/
     * tutor rows narrow it. "addon" rows (drizzle/0193) are the EXPLICIT
     * enterprise inclusion of a per-learner add-on (e.g. Focus): an add-on
     * is never inferred from plan=enterprise or from an "all" content row —
     * without an explicit addon row the contract does not include it.
     */
    entitlementType: varchar("entitlement_type", { length: 16 }).notNull(),
    subjectId: varchar("subject_id", { length: 40 }),
    tutorKey: varchar("tutor_key", { length: 20 }),
    /** Canonical AddOnId when entitlement_type = 'addon' (e.g. "focus"). */
    addOnId: varchar("add_on_id", { length: 20 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("enterprise_contract_entitlements_contract_idx").on(t.contractId),
    // One addon-inclusion row per (contract, add-on).
    uniqueIndex("enterprise_contract_entitlements_addon_unique")
      .on(t.contractId, t.addOnId)
      .where(sql`${t.addOnId} is not null`),
  ],
);

export const enterpriseSeatAssignments = pgTable(
  "enterprise_seat_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contractId: uuid("contract_id")
      .references(() => enterpriseContracts.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    schoolId: uuid("school_id"),
    assignedBy: uuid("assigned_by").references(() => users.id),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("enterprise_seat_assignments_learner_idx").on(t.learnerId),
    uniqueIndex("enterprise_seat_assignments_active_unique")
      .on(t.contractId, t.learnerId)
      .where(sql`${t.status} = 'active'`),
  ],
);

// ── durable notification outbox + sales leads ───────────────────────────────

export const billingOutboxEvents = pgTable(
  "billing_outbox_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    aggregateType: varchar("aggregate_type", { length: 40 }).notNull(),
    aggregateId: varchar("aggregate_id", { length: 64 }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    payload: jsonb("payload").notNull().default({}),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    lastError: text("last_error"),
    idempotencyKey: varchar("idempotency_key", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("billing_outbox_events_pending_idx").on(t.status, t.availableAt),
    uniqueIndex("billing_outbox_events_idem_unique")
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
  ],
);

export const enterpriseSalesLeads = pgTable(
  "enterprise_sales_leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organization: varchar("organization", { length: 255 }).notNull(),
    contactName: varchar("contact_name", { length: 160 }),
    role: varchar("role", { length: 80 }),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    learnerCount: integer("learner_count"),
    schoolCount: integer("school_count"),
    district: varchar("district", { length: 160 }),
    notes: text("notes"),
    requestedPackage: varchar("requested_package", { length: 80 }),
    attribution: jsonb("attribution").default({}),
    status: varchar("status", { length: 20 }).notNull().default("new"),
    dedupeKey: varchar("dedupe_key", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("enterprise_sales_leads_status_idx").on(t.status, t.createdAt),
    uniqueIndex("enterprise_sales_leads_dedupe_unique")
      .on(t.dedupeKey)
      .where(sql`${t.dedupeKey} is not null`),
  ],
);
