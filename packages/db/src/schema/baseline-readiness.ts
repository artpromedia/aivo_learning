/**
 * Care-Team Baseline Readiness — canonical requirement domain (ADR 0014).
 *
 * The ONE durable model for "who must contribute before this learner's
 * baseline may start or finalize". Owned by assessment-svc; consumed by the
 * web/mobile BFF, brain-svc (clone worker recheck) and reporting. Replaces
 * every ad-hoc gate (web-only `requiredContributions`, unfiltered
 * "any submitted learner assessment = parent assessment" projections, and
 * frontend-only waiting states).
 *
 * Truth rules enforced by assessment-svc (pinned by tests):
 *   * ACTIVE requirement sets are immutable — edits create a new version
 *     with `supersedes_id` lineage; the superseded row keeps its history.
 *   * Requirement completion is NEVER stored as the only source of truth:
 *     the readiness resolver re-derives it from canonical evidence rows
 *     (parent_assessments / teacher_assessments / therapist_assessments /
 *     iep_profiles) on every evaluation. `baseline_requirement_evidence_links`
 *     is an attribution ledger, not a completion cache.
 *   * A baseline session pins {requirement_set_id, version, policy_hash,
 *     readiness_snapshot_id} at start; finalize re-evaluates the PINNED set.
 *   * Optional requirements (`required = false`) never block; they exist so
 *     parents can track expected-but-optional contributions.
 *   * A local client draft, a `submitted=true` BFF row, or an unacknowledged
 *     outbox row NEVER satisfies a requirement — only canonical completion
 *     owned by assessment-svc counts (fail closed).
 *
 * Mirrors migration 0186_baseline_readiness_domain.sql.
 */
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  boolean,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { adaptiveBaselineSessions } from "./assessments.js";

/** Requirement-set lifecycle. ACTIVE sets are immutable (edits = new version). */
export const BASELINE_REQUIREMENT_SET_STATUSES = [
  "draft",
  "active",
  "superseded",
  "archived",
] as const;

/** Who authored a set / requirement. Parents may not remove district rows. */
export const BASELINE_POLICY_SOURCES = [
  "system",
  "parent",
  "district",
  "school",
  "programme",
] as const;

/** Whether school staff may proctor the learner's discovery run. */
export const BASELINE_SCHOOL_PROCTORING = ["not_permitted", "permitted"] as const;
export type BaselineSchoolProctoring = (typeof BASELINE_SCHOOL_PROCTORING)[number];

/** Evidence a requirement can demand. */
export const BASELINE_EVIDENCE_TYPES = [
  "parent_assessment",
  "caregiver_assessment",
  "teacher_assessment",
  "therapist_assessment",
  "iep_document",
  "support_plan",
  "other_authorized_evidence",
] as const;

/** How a requirement anchors to people. */
export const BASELINE_REQUIREMENT_SCOPES = [
  "member_specific",
  "role_any",
  "discipline_any",
] as const;

/**
 * One versioned readiness policy per learner. Exactly one ACTIVE set per
 * learner (partial unique below); rebaseline / policy edits create the next
 * version and mark this one SUPERSEDED. `policy_hash` is a stable digest of
 * the set + its requirements so pinned sessions can detect drift without
 * re-reading every row.
 */
export const baselineRequirementSets = pgTable(
  "baseline_requirement_sets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    version: integer("version").notNull().default(1),
    /** BASELINE_REQUIREMENT_SET_STATUSES member. */
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    /** BASELINE_POLICY_SOURCES member — highest-authority contributor to this set. */
    source: varchar("source", { length: 16 }).notNull().default("system"),
    /** District/school/programme scope row that mandated org requirements, when any. */
    sourceScopeId: uuid("source_scope_id"),
    /** strict = start blocked until required evidence canonical; advisory = warn only. */
    startGate: varchar("start_gate", { length: 12 }).notNull().default("strict"),
    /** Finalize is ALWAYS strict — column kept explicit so the pin is self-describing. */
    finalizeGate: varchar("finalize_gate", { length: 12 }).notNull().default("strict"),
    /** Whether the primary parent may waive parent-selected requirements in this set. */
    allowParentWaiver: boolean("allow_parent_waiver").notNull().default(true),
    /**
     * BASELINE_SCHOOL_PROCTORING member (migration 0394). `permitted` lets
     * school staff with a current relationship to the learner PROCTOR the
     * discovery run (open, pause, hand the device over); only a district or
     * school policy can set it. `not_permitted` (default): a roster link or a
     * progress read never confers run authority.
     */
    schoolProctoring: varchar("school_proctoring", { length: 16 }).notNull().default("not_permitted"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    /** Null for system-backfilled sets. */
    createdBy: uuid("created_by").references(() => users.id),
    activatedBy: uuid("activated_by").references(() => users.id),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    /** Version lineage — the set this one replaced. */
    supersedesId: uuid("supersedes_id"),
    /** sha256:<hex> over the canonical serialization of set + requirements. */
    policyHash: varchar("policy_hash", { length: 80 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("baseline_requirement_sets_learner_version_uq").on(t.learnerId, t.version),
    // Exactly one ACTIVE policy per learner at any moment.
    uniqueIndex("baseline_requirement_sets_learner_active_uq")
      .on(t.learnerId)
      .where(sql`status = 'active'`),
    index("baseline_requirement_sets_tenant_idx").on(t.tenantId, t.status),
    index("baseline_requirement_sets_learner_idx").on(t.learnerId, t.createdAt),
  ],
);

/**
 * One row per demanded (or explicitly tracked-optional) contribution inside a
 * set. Rows are immutable once the parent set is ACTIVE except for the waiver
 * columns, which are the audited runtime lever (waive / reinstate).
 */
export const baselineRequirements = pgTable(
  "baseline_requirements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requirementSetId: uuid("requirement_set_id")
      .references(() => baselineRequirementSets.id, { onDelete: "cascade" })
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** BASELINE_EVIDENCE_TYPES member. */
    evidenceType: varchar("evidence_type", { length: 32 }).notNull(),
    /** parent | caregiver | teacher | therapist — null for document evidence. */
    relationshipRole: varchar("relationship_role", { length: 16 }),
    /**
     * Anchor to a specific relationship row (learner_parents / learner_teachers /
     * learner_caregivers / learner_therapists id) for member_specific scope.
     * No FK on purpose: four possible parents, and revoked relationships must
     * keep the historical anchor readable.
     */
    relationshipId: uuid("relationship_id"),
    /** The specific adult (users.id) for member_specific scope, when known. */
    assessorUserId: uuid("assessor_user_id"),
    /** BASELINE_REQUIREMENT_SCOPES member. */
    requirementScope: varchar("requirement_scope", { length: 20 })
      .notNull()
      .default("member_specific"),
    /** speech | occupational | physical | behavioral | other — discipline_any anchor. */
    discipline: varchar("discipline", { length: 40 }),
    subject: varchar("subject", { length: 60 }),
    /** required=false rows are tracked-optional: NEVER block start/finalize. */
    required: boolean("required").notNull().default(true),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** BASELINE_POLICY_SOURCES member — who demanded this row. */
    source: varchar("source", { length: 16 }).notNull().default("parent"),
    /** District-mandated rows set false: the parent cannot waive them. */
    waiverAllowed: boolean("waiver_allowed").notNull().default(true),
    waivedAt: timestamp("waived_at", { withTimezone: true }),
    waivedBy: uuid("waived_by").references(() => users.id),
    waiverReason: varchar("waiver_reason", { length: 500 }),
    reinstatedAt: timestamp("reinstated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("baseline_requirements_set_idx").on(t.requirementSetId),
    index("baseline_requirements_learner_idx").on(t.learnerId, t.evidenceType),
    index("baseline_requirements_relationship_idx").on(t.relationshipId),
  ],
);

/**
 * Attribution ledger: which canonical evidence row satisfied (or attempted to
 * satisfy) a requirement, with full provenance. Append-only; a link is never
 * deleted — revocation/invalidations stamp `invalidated_at` + reason and the
 * resolver stops counting it. Historical baselines keep their links forever.
 */
export const baselineRequirementEvidenceLinks = pgTable(
  "baseline_requirement_evidence_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requirementId: uuid("requirement_id")
      .references(() => baselineRequirements.id, { onDelete: "cascade" })
      .notNull(),
    /** parent_assessments | teacher_assessments | therapist_assessments | iep_profiles | assessment_evidence */
    canonicalSourceType: varchar("canonical_source_type", { length: 40 }).notNull(),
    /** Id in the canonical source table (uuid there; varchar here for cross-store ids). */
    canonicalSourceId: varchar("canonical_source_id", { length: 160 }).notNull(),
    sourceInstrumentVersion: varchar("source_instrument_version", { length: 60 }),
    respondentUserId: uuid("respondent_user_id"),
    relationshipId: uuid("relationship_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    validatedAt: timestamp("validated_at", { withTimezone: true }),
    /** sha256:<hex> over the canonical evidence payload at link time. */
    contentHash: varchar("content_hash", { length: 80 }),
    linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    /** relationship_revoked | relationship_suspended | superseded | instrument_retracted | admin_invalidated */
    invalidationReason: varchar("invalidation_reason", { length: 160 }),
  },
  (t) => [
    index("baseline_req_evidence_requirement_idx").on(t.requirementId),
    index("baseline_req_evidence_source_idx").on(t.canonicalSourceType, t.canonicalSourceId),
  ],
);

/**
 * Immutable readiness evaluations. One row per computed projection that was
 * acted on (baseline start, finalize, clone recheck, parent view on demand is
 * NOT snapshotted). `blockers`/`evidence` are the exact JSON served, so every
 * historical gate decision is replayable.
 */
export const baselineReadinessSnapshots = pgTable(
  "baseline_readiness_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    baselineSessionId: uuid("baseline_session_id").references(() => adaptiveBaselineSessions.id),
    requirementSetId: uuid("requirement_set_id")
      .references(() => baselineRequirementSets.id)
      .notNull(),
    requirementSetVersion: integer("requirement_set_version").notNull(),
    policyHash: varchar("policy_hash", { length: 80 }).notNull(),
    canStart: boolean("can_start").notNull(),
    canFinalize: boolean("can_finalize").notNull(),
    /** ReadinessBlocker[] — structured, PII-safe blocker codes. */
    blockers: jsonb("blockers").notNull().default([]),
    /** Per-requirement evidence resolution at evaluation time. */
    evidence: jsonb("evidence").notNull().default([]),
    /** sha256:<hex> over {policyHash, canStart, canFinalize, blockers, evidence}. */
    snapshotHash: varchar("snapshot_hash", { length: 80 }).notNull(),
    /** baseline_start | baseline_finalize | clone_recheck | requirements_changed | event_recompute */
    trigger: varchar("trigger", { length: 40 }).notNull().default("event_recompute"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("baseline_readiness_snapshots_learner_idx").on(t.learnerId, t.createdAt),
    index("baseline_readiness_snapshots_session_idx").on(t.baselineSessionId),
  ],
);

export type BaselineRequirementSetRow = typeof baselineRequirementSets.$inferSelect;
export type BaselineRequirementRow = typeof baselineRequirements.$inferSelect;
export type BaselineRequirementEvidenceLinkRow =
  typeof baselineRequirementEvidenceLinks.$inferSelect;
export type BaselineReadinessSnapshotRow = typeof baselineReadinessSnapshots.$inferSelect;
