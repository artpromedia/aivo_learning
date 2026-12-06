import { pgTable, uuid, varchar, timestamp, jsonb, text, integer, real, bigint } from "drizzle-orm/pg-core";
import {
  brainApprovalStatusEnum,
  snapshotTriggerEnum,
  recommendationTypeEnum,
  recommendationStatusEnum,
  milestoneStatusEnum,
} from "./enums.js";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";

/**
 * The central "master brain" store (P3). One versioned row per functioning level holding the shared
 * template (mastery skills + accommodations + tutors + functional curriculum) and the KT priors
 * mastery-svc cold-starts from. Each learner brain derives from a specific `version`; bumping the
 * version is a master-brain upgrade that propagates to learners via approve/amend/deny.
 */
export const brainSeedTemplates = pgTable("brain_seed_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  gradeBand: varchar("grade_band", { length: 50 }).notNull(),
  functioningLevel: varchar("functioning_level", { length: 50 }).notNull(),
  template: jsonb("template").notNull(),
  /** Monotonic master-brain version for this functioning level; lineage links here. */
  version: integer("version").notNull().default(1),
  /** Per-subject BKT priors the model cold-starts from (versioned with the template). */
  ktPriors: jsonb("kt_priors").default({}),
  /**
   * DB-16 (migration 0482): `legacy_level` marks the retired per-level seeds
   * (kept for lineage and D12 amendments); `support_profile_v1` marks seeds
   * that are the same for every level. The database requires a
   * `support_profile_v1` row to carry the full academic domains and tutors,
   * no accommodations, no curriculum focus and no priors, and refuses any
   * other row at or above a level's neutral version. Rows are never updated.
   */
  seedGeneration: varchar("seed_generation", { length: 32 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const brainStates = pgTable("brain_states", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  masteryLevels: jsonb("mastery_levels").default({}),
  disabilitySignals: jsonb("disability_signals").default({}),
  functioningLevelProfile: jsonb("functioning_level_profile").default({}),
  iepProfile: jsonb("iep_profile").default({}),
  sensoryProfile: jsonb("sensory_profile").default({}),
  activeAccommodations: jsonb("active_accommodations").default([]),
  curriculumAlignment: jsonb("curriculum_alignment").default({}),
  /**
   * Per-skill scaffold ladder state (Phase 3, G3):
   * { [skillCode]: { level: 0..3, streak: number, updatedAt: ISO } }.
   * Level 3 = full supports, 0 = none extra. Faded one rung after sustained
   * unaided success, restored on struggle. Learning supports ONLY — IEP
   * accommodations (active_accommodations) are never auto-faded.
   */
  scaffoldLevels: jsonb("scaffold_levels").default({}),
  activeTutors: jsonb("active_tutors").default([]),
  functionalCurriculum: jsonb("functional_curriculum").default({}),
  episodicMemory: jsonb("episodic_memory").default([]),
  visualIdentity: jsonb("visual_identity").default({}),
  approvalStatus: brainApprovalStatusEnum("approval_status").default("pending_parent_review"),
  xaiExplanation: jsonb("xai_explanation").default({}),
  parentNotes: text("parent_notes"),
  version: integer("version").default(1),
  /**
   * ADR 0009 §6 — the approved learner_adaptive_profiles revision this brain
   * state was built from (id + version + pinned evidence bundle). The clone
   * pipeline consumes profile revisions, not raw assessment ids.
   */
  learningProfileRevisionId: uuid("learning_profile_revision_id"),
  learningProfileVersion: integer("learning_profile_version"),
  bundleSnapshotId: uuid("bundle_snapshot_id"),
  /**
   * CC-08 (migration 0252): monotonic per-row sequence bumped by brain-svc
   * on every inbox-applied command. Producers may pin it as
   * `expectedStateSeq`; brain-svc records the applied value on the command.
   */
  stateSeq: bigint("state_seq", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const brainStateSnapshots = pgTable("brain_state_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  brainStateId: uuid("brain_state_id")
    .references(() => brainStates.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  version: integer("version").notNull(),
  trigger: snapshotTriggerEnum("trigger").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const brainRecommendations = pgTable("brain_recommendations", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  type: recommendationTypeEnum("type").notNull(),
  status: recommendationStatusEnum("status").default("PENDING"),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  payload: jsonb("payload").default({}),
  amendedPayload: jsonb("amended_payload"),
  appliedPayload: jsonb("applied_payload"),
  evidence: jsonb("evidence").default({}),
  sourceSignals: jsonb("source_signals").default([]),
  confidence: real("confidence"),
  applyError: text("apply_error"),
  appliedAt: timestamp("applied_at"),
  resolvedBy: uuid("resolved_by"),
  parentNotes: text("parent_notes"),
  resolvedAt: timestamp("resolved_at"),
  /**
   * ADR 0011 §5: set when migration 0177 (or the runtime bridge) carried
   * this open legacy row into profile_recommendations_v2 — the row is a
   * read-only mirror from then on, never a competing system of record.
   */
  supersededByV2Id: uuid("superseded_by_v2_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const brainInsights = pgTable("brain_insights", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  // Sprint 2 (collaborator invites): tenant + author role attribution.
  // Nullable — legacy rows and other writers (family-goals) predate this;
  // the collaboration insight route stamps them going forward.
  tenantId: uuid("tenant_id").references(() => tenants.id),
  source: varchar("source", { length: 50 }).notNull(),
  sourceUserId: uuid("source_user_id"),
  authorRole: varchar("author_role", { length: 50 }),
  insightText: text("insight_text").notNull(),
  domain: varchar("domain", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const functionalMilestones = pgTable("functional_milestones", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  domain: varchar("domain", { length: 100 }).notNull(),
  milestone: varchar("milestone", { length: 255 }).notNull(),
  status: milestoneStatusEnum("status").default("not_started"),
  evidenceNotes: text("evidence_notes"),
  achievedAt: timestamp("achieved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const parentReportedEvents = pgTable("parent_reported_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  eventType: varchar("event_type", { length: 100 }).notNull(),
  description: text("description"),
  occurredAt: timestamp("occurred_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const causalAnalyses = pgTable("causal_analyses", {
  id: uuid("id").defaultRandom().primaryKey(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  domain: varchar("domain", { length: 100 }).notNull(),
  masteryDrop: real("mastery_drop").notNull(),
  previousMastery: real("previous_mastery").notNull(),
  currentMastery: real("current_mastery").notNull(),
  detectedAt: timestamp("detected_at").defaultNow().notNull(),
  correlatedFactors: jsonb("correlated_factors").default([]),
  hypothesis: text("hypothesis"),
  confidence: real("confidence"),
  status: varchar("status", { length: 20 }).default("DETECTED").notNull(),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
