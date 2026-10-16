/**
 * F2 — learner continuity (migration 0307).
 *
 * Owner: family-svc. A continuity TRANSITION is the single controlled path
 * for a learner record to gain/lose a school programme link, change school,
 * change payer, resolve a duplicate, or recover account management when the
 * current manager is unavailable. It keeps five things separate and never
 * lets one imply another:
 *
 *   identity (learners row, ONE tenant)      — never copied, never merged by assertion
 *   tenant enrollment / school affiliation   — identity-svc affiliation, same tenant only
 *   educational-record custody               — learner_record_links (scoped, explicit)
 *   sharing permissions                      — learner_access_grants (per user, per relationship)
 *   payer / subscription                     — learner_plan_assignments / household billing
 *   adult authority                          — learners.parent_id + learner_parents seats
 *
 * Truth rules:
 *   * no globally readable learner record — a link is SCOPED (named fields)
 *     and tenant-pinned; the family tenant keeps custody;
 *   * verified matching: name/email similarity/DOB/payment method NEVER
 *     authorize a merge; a duplicate review ends in a LINK or a dismissal,
 *     never a destructive merge; discovery never confirms another family's
 *     record exists (the API answers "no match" and "ambiguous" identically
 *     to the requester);
 *   * two-sided authorization: source authority (current guardian or
 *     school admin) and destination authority must each record a decision;
 *     the product records decisions, it never adjudicates family disputes;
 *   * resumable, idempotent, cancellable before commit, compensating
 *     correction after commit (recorded; external disclosures already made
 *     are listed as not undoable);
 *   * a payer change never changes authority or deletes history.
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

export const LEARNER_CONTINUITY_TRANSITION_KINDS = [
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
  "duplicate_review",
  "account_manager_recovery",
] as const;
export type LearnerContinuityTransitionKind = (typeof LEARNER_CONTINUITY_TRANSITION_KINDS)[number];

export const LEARNER_CONTINUITY_TRANSITION_STATUSES = [
  "drafted",
  "previewed",
  "awaiting_decisions",
  "authorized",
  "committing",
  "committed",
  "cancelled",
  "compensated",
  "failed",
] as const;
export type LearnerContinuityTransitionStatus =
  (typeof LEARNER_CONTINUITY_TRANSITION_STATUSES)[number];

export const LEARNER_CONTINUITY_TRANSITIONS: Record<
  LearnerContinuityTransitionStatus,
  readonly LearnerContinuityTransitionStatus[]
> = {
  drafted: ["previewed", "cancelled"],
  previewed: ["previewed", "awaiting_decisions", "cancelled"],
  awaiting_decisions: ["awaiting_decisions", "authorized", "cancelled"],
  authorized: ["committing", "cancelled"],
  committing: ["committing", "committed", "failed"],
  committed: ["compensated"],
  cancelled: [],
  compensated: [],
  failed: ["committing", "cancelled"],
};

export const learnerContinuityTransitions = pgTable(
  "learner_continuity_transitions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Caller idempotency key; replay returns the same transition. */
    idempotencyKey: text("idempotency_key").notNull(),
    kind: varchar("kind", { length: 40 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("drafted"),
    /** The learner the transition is about (custody tenant = learners.tenant_id). */
    learnerId: uuid("learner_id").notNull(),
    /** Learner's tenant at draft time (source of custody). */
    sourceTenantId: uuid("source_tenant_id").notNull(),
    /** Destination tenant/school/payer, by kind. Null for recovery. */
    destinationTenantId: uuid("destination_tenant_id"),
    destinationSchoolId: uuid("destination_school_id"),
    /**
     * Kind-specific request: { scope: string[] (fields to share), staffUserIds,
     * programmeRef } | { toSchoolId } | { toProviderOwnership } |
     * { candidateLearnerId } | { newManagerUserId, verification }.
     * Never carries raw PII of another family's record.
     */
    request: jsonb("request").notNull().default({}),
    /**
     * Field-level preview computed server-side: { willLink: [], willTransfer: [],
     * staysPrivate: [], requiresReview: [], unavailable: [], evidence:
     * { compatible: [], incompatible: [], stale: [] }, reassessmentRouted: bool,
     * irreversibleExternal: [] }.
     */
    preview: jsonb("preview").notNull().default({}),
    previewVersion: integer("preview_version").notNull().default(0),
    /** Which parties must decide: [{ party, satisfiedBy? }]. */
    requiredDecisions: jsonb("required_decisions").notNull().default([]),
    /** Verification evidence for matching / recovery (method + hashed refs, no raw PII). */
    verification: jsonb("verification").notNull().default({}),
    /** Optimistic version for every mutation. */
    version: integer("version").notNull().default(1),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    requestedByRole: varchar("requested_by_role", { length: 40 }).notNull(),
    cancelledBy: varchar("cancelled_by", { length: 128 }),
    cancelReason: text("cancel_reason"),
    committedAt: timestamp("committed_at"),
    compensatedAt: timestamp("compensated_at"),
    compensationReason: text("compensation_reason"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lct_idempotency").on(t.idempotencyKey),
    index("idx_lct_learner").on(t.learnerId, t.createdAt),
    index("idx_lct_status").on(t.status, t.updatedAt),
    // One in-flight transition per learner: concurrent transitions are a
    // typed conflict, never two racing commits.
    uniqueIndex("uq_lct_learner_inflight")
      .on(t.learnerId)
      .where(sql`${t.status} IN ('drafted','previewed','awaiting_decisions','authorized','committing')`),
  ],
);

export const CONTINUITY_DECISION_PARTIES = [
  "source_guardian",
  "source_admin",
  "destination_admin",
  "destination_guardian",
  "platform_reviewer",
  "second_guardian",
] as const;

/** One recorded, attributed decision per party per transition. */
export const learnerContinuityDecisions = pgTable(
  "learner_continuity_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transitionId: uuid("transition_id")
      .notNull()
      .references(() => learnerContinuityTransitions.id, { onDelete: "cascade" }),
    party: varchar("party", { length: 32 }).notNull(),
    /** approve | reject */
    decision: varchar("decision", { length: 16 }).notNull(),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    actorTenantId: uuid("actor_tenant_id"),
    /** How the actor was verified for this decision: jwt | step_up | guardian_verification | admin_review */
    verificationMethod: varchar("verification_method", { length: 40 }).notNull(),
    /** The preview version the actor saw; a stale decision is refused. */
    previewVersion: integer("preview_version").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_lcd_transition_party").on(t.transitionId, t.party)],
);

export const CONTINUITY_EFFECT_KINDS = [
  "record_link_created",
  "record_link_ended",
  "access_grant_created",
  "access_grant_revoked",
  "affiliation_updated",
  "plan_assignment_transitioned",
  "reassessment_routed",
  "manager_recovered",
  "duplicate_dismissed",
  "duplicate_linked",
  "realtime_reauthorized",
] as const;

/** Per-effect receipt for a commit (and its compensation, when any). */
export const learnerContinuityReceipts = pgTable(
  "learner_continuity_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transitionId: uuid("transition_id")
      .notNull()
      .references(() => learnerContinuityTransitions.id, { onDelete: "cascade" }),
    /** Deterministic per-effect idempotency key (`<transitionId>:<effect>:<target>`). */
    effectKey: text("effect_key").notNull(),
    effectKind: varchar("effect_kind", { length: 40 }).notNull(),
    /** applied | skipped_already_applied | compensated | not_compensable | failed */
    outcome: varchar("outcome", { length: 32 }).notNull(),
    targetKind: varchar("target_kind", { length: 40 }),
    targetId: text("target_id"),
    detail: jsonb("detail").notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lcrcp_effect").on(t.effectKey),
    index("idx_lcrcp_transition").on(t.transitionId),
  ],
);

/**
 * Explicit, scoped custody link between a learner record (custody stays in
 * `tenant_id` = learners.tenant_id) and a school programme in `linked_tenant_id`.
 * `scope` names exactly which record classes are shared; everything else is
 * private. Source provenance and the curriculum/assessment versions at link
 * time are retained so a later exit keeps the permitted history readable.
 */
export const learnerRecordLinks = pgTable(
  "learner_record_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    linkedTenantId: uuid("linked_tenant_id").notNull(),
    linkedSchoolId: uuid("linked_school_id"),
    /** e.g. ["progress_summary","mastery_estimates","accommodations_active"] — closed list in the contract. */
    scope: jsonb("scope").notNull().default([]),
    /** active | ended */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    sourceTransitionId: uuid("source_transition_id"),
    endedTransitionId: uuid("ended_transition_id"),
    /** { curriculumVersionId, curriculumFramework, assessmentVersions, profileRevisionId } at link time. */
    provenance: jsonb("provenance").notNull().default({}),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lrl_active")
      .on(t.learnerId, t.linkedTenantId)
      .where(sql`${t.status} = 'active'`),
    index("idx_lrl_linked_tenant").on(t.linkedTenantId, t.status),
    index("idx_lrl_learner").on(t.learnerId),
  ],
);

/**
 * Duplicate-record review. Signals are HASHED matches (never raw values);
 * a candidate is resolved by a reviewer into `linked` (a scoped link, both
 * records kept), `dismissed` (distinct people) or `escalated`. There is no
 * merge outcome by design.
 */
export const learnerDuplicateCandidates = pgTable(
  "learner_duplicate_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Deterministic pair key: sorted learner ids joined by ':'. */
    pairKey: text("pair_key").notNull(),
    learnerAId: uuid("learner_a_id").notNull(),
    learnerBId: uuid("learner_b_id").notNull(),
    tenantAId: uuid("tenant_a_id").notNull(),
    tenantBId: uuid("tenant_b_id").notNull(),
    /** [{ signal: 'external_id'|'guardian_email_hash'|'dob_hash'|'name_hash'|'payment_fingerprint', match: bool }] */
    signals: jsonb("signals").notNull().default([]),
    /** verified_external_id | guardian_verified | unverified */
    verificationLevel: varchar("verification_level", { length: 32 }).notNull().default("unverified"),
    /** open | linked | dismissed | escalated */
    status: varchar("status", { length: 16 }).notNull().default("open"),
    resolvedTransitionId: uuid("resolved_transition_id"),
    resolvedBy: varchar("resolved_by", { length: 128 }),
    resolvedAt: timestamp("resolved_at"),
    resolutionReason: text("resolution_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_ldc_open_pair")
      .on(t.pairKey)
      .where(sql`${t.status} = 'open'`),
    index("idx_ldc_learner_a").on(t.learnerAId),
    index("idx_ldc_learner_b").on(t.learnerBId),
  ],
);

/** Whether a scoped field class is shared by a link (closed list, contract §F2). */
export const LEARNER_RECORD_LINK_SCOPES = [
  "profile_basics",
  "progress_summary",
  "mastery_estimates",
  "accommodations_active",
  "assessment_history",
  "iep_documents",
  "conversations",
] as const;
export type LearnerRecordLinkScope = (typeof LEARNER_RECORD_LINK_SCOPES)[number];

/** Scopes a family→school link may never carry (private by construction). */
export const LEARNER_RECORD_LINK_NEVER_SHARED: readonly LearnerRecordLinkScope[] = [
  "conversations",
];

export type LearnerContinuityTransition = typeof learnerContinuityTransitions.$inferSelect;
export type LearnerRecordLink = typeof learnerRecordLinks.$inferSelect;

