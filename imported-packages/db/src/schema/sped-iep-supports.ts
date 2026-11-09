/**
 * Canonical IEP legal record — supports, services, participation, placement,
 * transition, and special factors (`sped_` family, contracts
 * domain-supports.ts).
 *
 * Service-delivery fidelity is modeled here; Medicaid/payer billing is a
 * SEPARATE optional subsystem — no dollar-per-minute figure exists anywhere
 * in this schema.
 *
 * Every table is version-bound (spedIepScope) except `sped_service_deliveries`,
 * which is a learner-scoped operational ledger pinned to the version that was
 * active when the session happened.
 */
import {
  boolean,
  date,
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
import {
  spedAudit,
  spedGovernance,
  spedIepPlans,
  spedIepScope,
  spedIepVersions,
  spedLearnerScope,
  spedLineage,
  spedMigrationProvenance,
} from "./sped-iep-core.js";

/* ------------------------------- Supports -------------------------------- */

/** Accommodation: changes HOW the learner accesses instruction/assessment (not the expectation). */
export const spedAccommodations = pgTable(
  "sped_accommodations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description").notNull(),
    /** Members of: instruction | assessment | environment | behavior | communication. */
    contexts: jsonb("contexts").notNull().default([]),
    frequency: varchar("frequency", { length: 120 }),
    settings: jsonb("settings").notNull().default([]),
    /** EvidenceRef[]. */
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_accommodations_version_idx").on(t.versionId),
    index("sped_accommodations_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Modification: changes WHAT the learner is expected to learn; `curriculum_impact` states how. */
export const spedModifications = pgTable(
  "sped_modifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description").notNull(),
    curriculumImpact: text("curriculum_impact").notNull(),
    settings: jsonb("settings").notNull().default([]),
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_modifications_version_idx").on(t.versionId),
    index("sped_modifications_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Supplementary aids / program modifications / personnel supports (`kind` discriminates). */
export const spedSupplementaryAids = pgTable(
  "sped_supplementary_aids",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description").notNull(),
    settings: jsonb("settings").notNull().default([]),
    frequency: varchar("frequency", { length: 120 }),
    /** supplementary_aid | program_modification | personnel_support. */
    kind: varchar("kind", { length: 30 }).notNull(),
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_supplementary_aids_version_idx").on(t.versionId),
    index("sped_supplementary_aids_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Assistive technology device or service (`kind` discriminates; services cover AT evaluation/training). */
export const spedAssistiveTechnology = pgTable(
  "sped_assistive_technology",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    device: varchar("device", { length: 200 }).notNull(),
    purpose: text("purpose").notNull(),
    /** device | service. */
    kind: varchar("kind", { length: 12 }).notNull(),
    settings: jsonb("settings").notNull().default([]),
    trainingRequired: text("training_required"),
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_assistive_technology_version_idx").on(t.versionId),
    index("sped_assistive_technology_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* -------------------------------- Services -------------------------------- */

/**
 * Prescribed special-education / related service line. `category` is
 * special_education | related_service | supplementary; `frequency_period` is
 * daily | weekly | biweekly | monthly; `group_size` is individual |
 * small_group | class. `goal_ids` lists the goals the service supports.
 */
export const spedServicePrescriptions = pgTable(
  "sped_service_prescriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    serviceType: varchar("service_type", { length: 120 }).notNull(),
    category: varchar("category", { length: 30 }).notNull(),
    providerRole: varchar("provider_role", { length: 80 }).notNull(),
    providerId: uuid("provider_id"),
    frequencyCount: integer("frequency_count").notNull(),
    frequencyPeriod: varchar("frequency_period", { length: 12 }).notNull(),
    sessionMinutes: integer("session_minutes").notNull(),
    location: varchar("location", { length: 120 }).notNull(),
    groupSize: varchar("group_size", { length: 20 }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    goalIds: jsonb("goal_ids").notNull().default([]),
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_service_prescriptions_version_idx").on(t.versionId),
    index("sped_service_prescriptions_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_service_prescriptions_provider_idx").on(t.tenantId, t.providerId),
  ],
);

/**
 * One delivered (or missed) session against a prescription — the fidelity
 * ledger. `outcome` is a SERVICE_SESSION_OUTCOMES member; provider-cancelled
 * sessions ALWAYS set `makeup_required`, and a delivered make-up points back
 * via `makeup_of_delivery_id`. Idempotent on (tenant_id, source_event_id) so
 * schedule/attendance streams can be consumed durably. The `note` is fidelity
 * documentation, not clinical documentation.
 */
export const spedServiceDeliveries = pgTable(
  "sped_service_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    versionId: uuid("version_id")
      .notNull()
      .references(() => spedIepVersions.id),
    servicePrescriptionId: uuid("service_prescription_id")
      .notNull()
      .references(() => spedServicePrescriptions.id),
    providerId: uuid("provider_id").notNull(),
    providerCredentialId: uuid("provider_credential_id"),
    supervisorId: uuid("supervisor_id"),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    outcome: varchar("outcome", { length: 40 }).notNull(),
    deliveredMinutes: integer("delivered_minutes").notNull().default(0),
    learnerAttended: boolean("learner_attended").notNull(),
    providerAttended: boolean("provider_attended").notNull(),
    cancellationReason: text("cancellation_reason"),
    makeupRequired: boolean("makeup_required").notNull().default(false),
    makeupOfDeliveryId: uuid("makeup_of_delivery_id"),
    note: text("note"),
    goalIds: jsonb("goal_ids").notNull().default([]),
    sourceEventId: varchar("source_event_id", { length: 160 }).notNull(),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    uniqueIndex("sped_service_deliveries_source_event_uq").on(t.tenantId, t.sourceEventId),
    index("sped_service_deliveries_prescription_idx").on(t.servicePrescriptionId, t.scheduledFor),
    index("sped_service_deliveries_tenant_learner_idx").on(t.tenantId, t.learnerId, t.scheduledFor),
    index("sped_service_deliveries_outcome_idx").on(t.tenantId, t.outcome),
  ],
);

/* ----------------------- Assessment participation ------------------------- */

/**
 * State/district assessment participation decision per program.
 * `participation` is standard | with_accommodations | alternate_assessment;
 * the alternate rationale is required upstream when alternate is chosen.
 */
export const spedAssessmentParticipation = pgTable(
  "sped_assessment_participation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    assessmentProgram: varchar("assessment_program", { length: 160 }).notNull(),
    participation: varchar("participation", { length: 30 }).notNull(),
    accommodations: jsonb("accommodations").notNull().default([]),
    alternateAssessmentRationale: text("alternate_assessment_rationale"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_assessment_participation_version_idx").on(t.versionId),
    index("sped_assessment_participation_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* -------------------------------- Placement ------------------------------- */

/**
 * Placement / LRE statement — DECIDED BY THE TEAM; no AI pathway proposes
 * placement. `general_education_percent` is the % of the day with
 * nondisabled peers; `options_considered` preserves rejected options with
 * reasons.
 */
export const spedPlacements = pgTable(
  "sped_placements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    placementDescription: text("placement_description").notNull(),
    lreStatement: text("lre_statement").notNull(),
    generalEducationPercent: real("general_education_percent"),
    nonparticipationExplanation: text("nonparticipation_explanation").notNull(),
    /** [{option, rejectedReason?}]. */
    optionsConsidered: jsonb("options_considered").notNull().default([]),
    decidedByMeetingId: uuid("decided_by_meeting_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_placements_version_idx").on(t.versionId),
    index("sped_placements_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ------------------------------- Transition -------------------------------- */

/**
 * Secondary transition plan. `learner_voice_text` is the learner's own words,
 * quoted verbatim — never rewritten by any pathway. Postsecondary goals are
 * per-area (education | employment | independent_living).
 */
export const spedTransitionPlans = pgTable(
  "sped_transition_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    /** EvidenceRef[] — age-appropriate transition assessments relied on. */
    transitionAssessments: jsonb("transition_assessments").notNull().default([]),
    /** [{area, goal}]. */
    postsecondaryGoals: jsonb("postsecondary_goals").notNull().default([]),
    /** [{service, provider?, timeline?}]. */
    transitionServices: jsonb("transition_services").notNull().default([]),
    coursesOfStudy: jsonb("courses_of_study").notNull().default([]),
    learnerVoiceText: text("learner_voice_text"),
    learnerVoiceRecordedAt: timestamp("learner_voice_recorded_at", { withTimezone: true }),
    /** [{agency, consentObtained, invitedAt?}] — outside-agency invitations need consent. */
    agencyInvitations: jsonb("agency_invitations").notNull().default([]),
    ageOfMajorityRequiredBy: date("age_of_majority_required_by"),
    ageOfMajorityProvidedAt: timestamp("age_of_majority_provided_at", { withTimezone: true }),
    ageOfMajorityNoticeId: uuid("age_of_majority_notice_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_transition_plans_version_idx").on(t.versionId),
    index("sped_transition_plans_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* --------------------------- Behavior & factors ---------------------------- */

/** Behavior support (`kind`: positive_supports | fba_reference | behavior_intervention_plan). */
export const spedBehaviorSupports = pgTable(
  "sped_behavior_supports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    kind: varchar("kind", { length: 40 }).notNull(),
    description: text("description").notNull(),
    /** EvidenceRef[] — FBA evidence behind the plan. */
    fbaEvidence: jsonb("fba_evidence").notNull().default([]),
    strategies: jsonb("strategies").notNull().default([]),
    crisisPlanReference: text("crisis_plan_reference"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_behavior_supports_version_idx").on(t.versionId),
    index("sped_behavior_supports_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Extended School Year decision with the regression evidence it rests on.
 * `services` is [{serviceType, frequency, period:{start,end?}}] when eligible.
 */
export const spedEsyDecisions = pgTable(
  "sped_esy_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    eligible: boolean("eligible").notNull(),
    rationale: text("rationale").notNull(),
    regressionEvidence: jsonb("regression_evidence").notNull().default([]),
    services: jsonb("services"),
    decidedByMeetingId: uuid("decided_by_meeting_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_esy_decisions_version_idx").on(t.versionId),
    index("sped_esy_decisions_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Transportation as a related service (`kind`: regular_route | special_route | aide_supported | reimbursement). */
export const spedTransportation = pgTable(
  "sped_transportation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    required: boolean("required").notNull(),
    kind: varchar("kind", { length: 30 }),
    details: text("details"),
    equipmentNeeds: jsonb("equipment_needs").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_transportation_version_idx").on(t.versionId),
    index("sped_transportation_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * The five IDEA special factors, considered per version. Consideration flags
 * are first-class booleans (compliance rules query them); `*_addressed_by`
 * states where in the document each considered factor is addressed.
 */
export const spedSpecialFactors = pgTable(
  "sped_special_factors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    behaviorConsidered: boolean("behavior_considered").notNull().default(false),
    behaviorAddressedBy: text("behavior_addressed_by"),
    lepConsidered: boolean("lep_considered").notNull().default(false),
    lepAddressedBy: text("lep_addressed_by"),
    brailleConsidered: boolean("braille_considered").notNull().default(false),
    brailleAddressedBy: text("braille_addressed_by"),
    communicationConsidered: boolean("communication_considered").notNull().default(false),
    communicationAddressedBy: text("communication_addressed_by"),
    assistiveTechnologyConsidered: boolean("assistive_technology_considered")
      .notNull()
      .default(false),
    assistiveTechnologyAddressedBy: text("assistive_technology_addressed_by"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_special_factors_version_idx").on(t.versionId),
    index("sped_special_factors_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type SpedAccommodationRow = typeof spedAccommodations.$inferSelect;
export type SpedModificationRow = typeof spedModifications.$inferSelect;
export type SpedSupplementaryAidRow = typeof spedSupplementaryAids.$inferSelect;
export type SpedAssistiveTechnologyRow = typeof spedAssistiveTechnology.$inferSelect;
export type SpedServicePrescriptionRow = typeof spedServicePrescriptions.$inferSelect;
export type SpedServiceDeliveryRow = typeof spedServiceDeliveries.$inferSelect;
export type SpedAssessmentParticipationRow = typeof spedAssessmentParticipation.$inferSelect;
export type SpedPlacementRow = typeof spedPlacements.$inferSelect;
export type SpedTransitionPlanRow = typeof spedTransitionPlans.$inferSelect;
export type SpedBehaviorSupportRow = typeof spedBehaviorSupports.$inferSelect;
export type SpedEsyDecisionRow = typeof spedEsyDecisions.$inferSelect;
export type SpedTransportationRow = typeof spedTransportation.$inferSelect;
export type SpedSpecialFactorsRow = typeof spedSpecialFactors.$inferSelect;
