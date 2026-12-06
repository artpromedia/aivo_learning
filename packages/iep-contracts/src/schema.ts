/**
 * Zod runtime validation for every V1 IEP contract, built from the constants
 * in the zero-dependency modules so the two entries cannot drift.
 *
 * All object schemas are `.strict()`: unknown keys are rejected, which is how
 * the contract keeps out-of-vocabulary fields (and out-of-union patch kinds
 * such as placement or eligibility changes) from being smuggled into records
 * that must never carry them.
 *
 * Issue-list validators return `string[]` of problems (empty = valid) so the
 * release gates can render every defect at once instead of failing on the
 * first.
 */

import { z } from "zod";

import {
  AGENT_ACTIONS,
  AGENT_AUDIENCES,
  AGENT_MODES,
  AGENT_REASON_CODES,
  AGENT_REFUSAL_CODES,
  AGENT_TOOLS,
  AGENT_TURN_STATES,
  ATTENDANCE_STATUSES,
  COMPLIANCE_FINDING_SEVERITIES,
  COMPLIANCE_PACK_STATES,
  COMPLIANCE_RULE_LAYERS,
  CONSENT_KINDS,
  CONSENT_STATES,
  DATA_CLASSIFICATIONS,
  DELIVERY_STATES,
  EVIDENCE_STATES,
  GOAL_PROGRESS_STATUSES,
  DECISION_RULE_KINDS,
  LEGACY_DECISION_RULE_ALIASES,
  LEGACY_DECISION_RULES_NEEDING_CHOICE,
  isDecisionRuleKind,
  isLegacyDecisionRuleKind,
  IDEA_EVENT_TYPES,
  IEP_LIFECYCLE_STATES,
  IEP_VERSION_STATES,
  MEASUREMENT_DIRECTIONS,
  MEETING_TYPES,
  METRIC_TYPES,
  MIGRATION_CONFLICT_KINDS,
  MIGRATION_RUN_STATES,
  NOTICE_TYPES,
  OBSERVATION_CHANNELS,
  PROVENANCE_LABELS,
  RECOMMENDATION_DECISION_OUTCOMES,
  RECOMMENDATION_MATERIALITY,
  RETENTION_CLASSES,
  SERVICE_SESSION_OUTCOMES,
  SIGNATURE_VALIDITY,
  SOURCE_DOCUMENT_STATES,
  TEAM_ROLES,
  TRANSLATION_STATES,
} from "./vocabulary.js";
import { RECORD_SOURCES } from "./scoping.js";
import type { EvidenceRef } from "./scoping.js";
import type {
  IdeaEvent,
  IepGoal,
  IepGoalMeasurementPlan,
  IepGoalObservation,
  IepGoalProgressSnapshot,
  IepObjective,
  IepPlan,
  IepPresentLevel,
  IepProgressReport,
  IepVersion,
} from "./domain-core.js";
import type {
  IepAccommodation,
  IepAssessmentParticipation,
  IepAssistiveTechnology,
  IepBehaviorSupport,
  IepEsyDecision,
  IepModification,
  IepPlacement,
  IepServiceDelivery,
  IepServicePrescription,
  IepSpecialFactors,
  IepSupplementaryAid,
  IepTransitionPlan,
  IepTransportation,
} from "./domain-supports.js";
import type {
  IepComplianceResult,
  IepConsent,
  IepExcusal,
  IepImplementationResponsibility,
  IepMeeting,
  IepMeetingParticipant,
  IepMigrationReceipt,
  IepNotice,
  IepParentParticipationAttempt,
  IepPriorWrittenNotice,
  IepRecommendation,
  IepRecommendationDecision,
  IepSignature,
  IepSourceDocument,
  IepTeamMembership,
} from "./domain-process.js";
import { IEP_PATCH_KINDS } from "./patches.js";
import type {
  IepAccommodationDraft,
  IepAssessmentParticipationDraft,
  IepAssistiveTechnologyDraft,
  IepBehaviorSupportDraft,
  IepEsyDecisionDraft,
  IepGoalDraft,
  IepMeasurementPlanDraft,
  IepModificationDraft,
  IepPatch,
  IepServicePrescriptionDraft,
  IepSupplementaryAidDraft,
  IepTransitionPlanDraft,
  IepTransportationDraft,
} from "./patches.js";
import type {
  AgentAnswerSegment,
  AgentProposal,
  AgentRefusal,
  AgentResponseEnvelope,
  AgentToolReceipt,
  AgentTurnRecord,
  AgentTurnRequest,
  AgentTurnResponse,
  ModelTurnRequest,
  ModelTurnResult,
} from "./agent.js";

/* ------------------------------ Primitives ------------------------------ */

const uuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "must be a UUID",
  );
const id = z.string().min(1);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a YYYY-MM-DD date");
const rfc3339 = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
    "must be an RFC3339 timestamp",
  );
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, "must be lowercase hex SHA-256");

/* -------------------------- Vocabulary schemas -------------------------- */

export const iepLifecycleStateSchema = z.enum(IEP_LIFECYCLE_STATES);
export const iepVersionStateSchema = z.enum(IEP_VERSION_STATES);
export const ideaEventTypeSchema = z.enum(IDEA_EVENT_TYPES);
export const provenanceLabelSchema = z.enum(PROVENANCE_LABELS);
export const evidenceStateSchema = z.enum(EVIDENCE_STATES);
export const agentAudienceSchema = z.enum(AGENT_AUDIENCES);
export const agentModeSchema = z.enum(AGENT_MODES);
export const agentActionSchema = z.enum(AGENT_ACTIONS);
export const agentToolNameSchema = z.enum(AGENT_TOOLS);
export const agentRefusalCodeSchema = z.enum(AGENT_REFUSAL_CODES);
export const agentTurnStateSchema = z.enum(AGENT_TURN_STATES);
export const metricTypeSchema = z.enum(METRIC_TYPES);
export const measurementDirectionSchema = z.enum(MEASUREMENT_DIRECTIONS);
export const observationChannelSchema = z.enum(OBSERVATION_CHANNELS);
export const goalProgressStatusSchema = z.enum(GOAL_PROGRESS_STATUSES);
export const recommendationMaterialitySchema = z.enum(RECOMMENDATION_MATERIALITY);
export const recommendationDecisionOutcomeSchema = z.enum(RECOMMENDATION_DECISION_OUTCOMES);
export const complianceRuleLayerSchema = z.enum(COMPLIANCE_RULE_LAYERS);
export const compliancePackStateSchema = z.enum(COMPLIANCE_PACK_STATES);
export const complianceFindingSeveritySchema = z.enum(COMPLIANCE_FINDING_SEVERITIES);
export const meetingTypeSchema = z.enum(MEETING_TYPES);
export const teamRoleSchema = z.enum(TEAM_ROLES);
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export const consentKindSchema = z.enum(CONSENT_KINDS);
export const consentStateSchema = z.enum(CONSENT_STATES);
export const signatureValiditySchema = z.enum(SIGNATURE_VALIDITY);
export const noticeTypeSchema = z.enum(NOTICE_TYPES);
export const deliveryStateSchema = z.enum(DELIVERY_STATES);
export const translationStateSchema = z.enum(TRANSLATION_STATES);
export const serviceSessionOutcomeSchema = z.enum(SERVICE_SESSION_OUTCOMES);
export const migrationRunStateSchema = z.enum(MIGRATION_RUN_STATES);
export const migrationConflictKindSchema = z.enum(MIGRATION_CONFLICT_KINDS);
export const sourceDocumentStateSchema = z.enum(SOURCE_DOCUMENT_STATES);
export const dataClassificationSchema = z.enum(DATA_CLASSIFICATIONS);
export const retentionClassSchema = z.enum(RETENTION_CLASSES);
export const agentReasonCodeSchema = z.enum(AGENT_REASON_CODES);
export const recordSourceSchema = z.enum(RECORD_SOURCES);
export const iepPatchKindSchema = z.enum(IEP_PATCH_KINDS);

/* --------------------------- Scoping & lineage --------------------------- */

const learnerScopeShape = {
  tenantId: uuid,
  districtId: uuid,
  schoolId: uuid,
  learnerId: uuid,
};

const iepScopeShape = {
  ...learnerScopeShape,
  planId: uuid,
  versionId: uuid.optional(),
};

const auditFieldsShape = {
  createdAt: rfc3339,
  createdBy: uuid,
  source: recordSourceSchema,
  updatedAt: rfc3339.optional(),
  updatedBy: uuid.optional(),
};

const lineageShape = {
  supersedesId: uuid.optional(),
  supersededById: uuid.optional(),
  correctionOfId: uuid.optional(),
  correctionReason: z.string().min(1).optional(),
};

const canonicalRecordShape = {
  ...auditFieldsShape,
  ...lineageShape,
  id: uuid,
  dataClassification: dataClassificationSchema,
  retentionClass: retentionClassSchema,
};

export const effectivePeriodSchema = z
  .object({ start: isoDate, end: isoDate.optional() })
  .strict();

export const evidenceRefSchema = z
  .object({
    evidenceId: uuid,
    kind: z.enum([
      "evidence_snapshot_item",
      "goal_observation",
      "assessment",
      "progress_report",
      "service_delivery",
      "meeting_record",
      "parent_input",
      "learner_input",
      "team_observation",
      "source_document_extract",
      "brain_profile_revision",
      "curriculum_objective",
    ]),
    anchor: z.string().min(1).optional(),
  })
  .strict() satisfies z.ZodType<EvidenceRef>;

export const migrationProvenanceSchema = z
  .object({
    sourceSystem: id,
    sourceTable: id,
    sourceId: id,
    migrationRunId: uuid,
    sourceDigest: sha256Hex,
  })
  .strict();

const standardRefSchema = z
  .object({ framework: id, code: id, description: z.string().optional() })
  .strict();
const planStandardRefSchema = z.object({ framework: id, code: id }).strict();
const skillRefSchema = z.object({ skillGraphId: id, skillId: id }).strict();

/* ---------------------------- Domain: core ------------------------------ */

export const ideaEventSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid.optional(),
    eventType: ideaEventTypeSchema,
    occurredAt: rfc3339,
    startsDeadline: z.object({ timelineRuleId: id, dueDate: isoDate }).strict().optional(),
    satisfiesDeadline: z.object({ timelineRuleId: id, ideaEventId: uuid }).strict().optional(),
    note: z.string().optional(),
    compliancePackVersionId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IdeaEvent>;

export const iepPlanSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    lifecycleState: iepLifecycleStateSchema,
    activeVersionId: uuid.optional(),
    effectivePeriod: effectivePeriodSchema.optional(),
    annualReviewDue: isoDate.optional(),
    reevaluationDue: isoDate.optional(),
    eligibilityDecision: z
      .object({
        primaryCategory: id,
        secondaryCategory: id.optional(),
        decidedAt: isoDate,
        decidedByMeetingId: uuid.optional(),
        enteredBy: uuid,
      })
      .strict()
      .optional(),
    compliancePackVersionId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepPlan>;

export const iepVersionSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionNumber: z.number().int().min(0),
    state: iepVersionStateSchema,
    contentHash: sha256Hex,
    evidenceSnapshotId: uuid.optional(),
    evidenceSnapshotHash: sha256Hex.optional(),
    effectivePeriod: effectivePeriodSchema.optional(),
    amendmentOfVersionId: uuid.optional(),
    reason: z.enum([
      "initial",
      "annual_review",
      "reevaluation",
      "amendment",
      "correction",
      "migration",
    ]),
    activatedAt: rfc3339.optional(),
    supersededAt: rfc3339.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepVersion>;

export const iepPresentLevelSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    area: id,
    narrative: z.string(),
    generalCurriculumImpact: z.string().optional(),
    strengths: z.array(z.string()),
    needs: z.array(z.string()),
    parentInput: z.string().optional(),
    learnerInput: z.string().optional(),
    evidence: z.array(evidenceRefSchema),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepPresentLevel>;

const goalContentShape = {
  statement: z.string().min(1),
  domain: id,
  standardRefs: z.array(standardRefSchema),
  skillRefs: z.array(skillRefSchema),
  baselineStatement: z.string().min(1),
  targetStatement: z.string().min(1),
  measurementPlanId: uuid.optional(),
  objectivesRequired: z.boolean(),
  evidence: z.array(evidenceRefSchema),
};

export const iepGoalSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...goalContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepGoal>;

export const iepObjectiveLinksSchema = z.object({
  standardRefs: goalContentShape.standardRefs.optional(),
  skillRefs: goalContentShape.skillRefs.optional(),
}).strict();

export const iepObjectiveSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    goalId: uuid,
    statement: z.string().min(1),
    sequence: z.number().int().min(0),
    criterion: z.string().min(1),
    ...iepObjectiveLinksSchema.shape,
    targetDate: isoDate.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepObjective>;

export const canonicalDecisionRuleKindSchema = z.enum(DECISION_RULE_KINDS);
const legacyDecisionRuleKindSchema = z.enum([
  ...(Object.keys(LEGACY_DECISION_RULE_ALIASES) as [keyof typeof LEGACY_DECISION_RULE_ALIASES]),
  ...LEGACY_DECISION_RULES_NEEDING_CHOICE,
]);
/**
 * Stored plans may carry a legacy name (signed versions are never
 * rewritten); every new or changed plan is held to the canonical set by
 * `validateMeasurementPlan` and the draft schema below.
 */
const decisionRuleKindSchema = z.union([canonicalDecisionRuleKindSchema, legacyDecisionRuleKindSchema]);

/* Plan content reused by the entity schema and the patch draft schema. */
const measurementPlanContentShape = {
  objectiveId: uuid.optional(),
  skillRefs: z.array(skillRefSchema),
  standardRefs: z.array(planStandardRefSchema),
  instrument: id,
  metricType: metricTypeSchema,
  unit: z.string(),
  direction: measurementDirectionSchema,
  baseline: z
    .object({ value: z.number(), asOf: isoDate, note: z.string().optional() })
    .strict(),
  target: z
    .object({ value: z.number(), by: isoDate, note: z.string().optional() })
    .strict(),
  expectedTrajectory: z.array(z.object({ at: isoDate, value: z.number() }).strict()),
  decisionRule: z
    .object({
      kind: decisionRuleKindSchema,
      params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
    })
    .strict(),
  cadence: z
    .object({
      period: z.enum(["daily", "weekly", "biweekly", "monthly", "quarterly"]),
      perPeriod: z.number().int().min(1),
    })
    .strict(),
  settings: z.array(z.string()),
  responsibleCollector: z.object({ personId: uuid.optional(), role: id }).strict(),
  minimumObservations: z.number().int(),
  channels: z.array(observationChannelSchema),
  generalizationSettings: z.array(z.string()),
  maintenanceIntervalDays: z.number().int().min(1).optional(),
  dataQualityRules: z.array(z.string()),
  effectivePeriod: effectivePeriodSchema,
};

export const iepGoalMeasurementPlanSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    goalId: uuid,
    planVersion: z.number().int().min(1),
    ...measurementPlanContentShape,
    approvedByTeamAt: rfc3339.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepGoalMeasurementPlan>;

export const iepGoalObservationSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid,
    goalId: uuid,
    objectiveId: uuid.optional(),
    measurementPlanId: uuid,
    measurementPlanVersion: z.number().int().min(1),
    sourceKind: z.enum([
      "probe",
      "teacher_entry",
      "provider_entry",
      "tutor_session",
      "mastery_evidence",
      "cbm",
      "work_sample",
      "external_assessment",
    ]),
    instrument: id,
    skillRefs: z.array(skillRefSchema),
    observerId: uuid.optional(),
    observerRole: id,
    setting: id,
    channel: observationChannelSchema,
    supportDetail: z.string().optional(),
    accessBarriers: z.array(z.string()),
    value: z
      .object({
        // null = explicit unknown (no measurement reported) — never a 0.
        raw: z.number().nullable(),
        numerator: z.number().optional(),
        denominator: z.number().optional(),
      })
      .strict(),
    normalizedValue: z.number().optional(),
    quality: z.enum(["high", "medium", "low"]),
    observedAt: rfc3339,
    evidenceArtifact: evidenceRefSchema.optional(),
    sourceEventId: id,
    excluded: z.object({ reason: z.string().min(1), by: uuid, at: rfc3339 }).strict().optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepGoalObservation>;

export const iepGoalProgressSnapshotSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid,
    goalId: uuid,
    objectiveId: uuid.optional(),
    measurementPlanId: uuid,
    measurementPlanVersion: z.number().int().min(1),
    computedAt: rfc3339,
    status: goalProgressStatusSchema,
    currentLevel: z.record(
      observationChannelSchema,
      z.object({ value: z.number(), asOf: rfc3339 }).strict(),
    ),
    trend: z.record(
      observationChannelSchema,
      z
        .object({ slopePerWeek: z.number(), observationCount: z.number().int().min(0) })
        .strict()
        .nullable(),
    ),
    expectedValueNow: z.number().optional(),
    sufficiency: z.string().min(1),
    observationCount: z.number().int().min(0),
    includedObservationIds: z.array(uuid),
    excludedObservationIds: z.array(uuid),
    maintenance: z.object({ lastCheckAt: rfc3339, maintained: z.boolean() }).strict().optional(),
    generalization: z
      .object({ settings: z.array(z.string()), demonstratedIn: z.array(z.string()) })
      .strict()
      .optional(),
    dataFreshAsOf: rfc3339,
    interventionPhase: z.string().optional(),
    decisionTrace: z.object({ rule: id, fired: z.array(z.string()) }).strict(),
  })
  .strict() satisfies z.ZodType<IepGoalProgressSnapshot>;

export const iepProgressReportSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid,
    reportingPeriod: z.object({ start: isoDate, end: isoDate, label: id }).strict(),
    goals: z.array(
      z
        .object({
          goalId: uuid,
          measurementPlanId: uuid,
          measurementPlanVersion: z.number().int().min(1),
          progressSnapshotId: uuid,
          status: goalProgressStatusSchema,
          narrative: z.string().min(1),
          narrativeProvenance: z.enum(["ai_summary", "team"]),
          evidence: z.array(evidenceRefSchema),
        })
        .strict(),
    ),
    serviceFidelityContext: z.array(
      z
        .object({
          servicePrescriptionId: uuid,
          prescribedMinutes: z.number().int().min(0),
          deliveredMinutes: z.number().int().min(0),
          missedSessions: z.number().int().min(0),
          makeupOwed: z.number().int().min(0),
        })
        .strict(),
    ),
    reviewedBy: uuid.optional(),
    releasedBy: uuid.optional(),
    releasedAt: rfc3339.optional(),
    deliveryMethod: z.string().optional(),
    deliveredAt: rfc3339.optional(),
    acknowledgedBy: uuid.optional(),
    acknowledgedAt: rfc3339.optional(),
    language: id,
    translation: translationStateSchema,
    contentHash: sha256Hex,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepProgressReport>;

/* --------------------------- Domain: supports --------------------------- */

const accommodationContentShape = {
  name: z.string().min(1),
  description: z.string().min(1),
  context: z.array(z.string()),
  frequency: z.string().optional(),
  settings: z.array(z.string()),
  evidence: z.array(evidenceRefSchema),
};

export const iepAccommodationSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...accommodationContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepAccommodation>;

const modificationContentShape = {
  name: z.string().min(1),
  description: z.string().min(1),
  curriculumImpact: z.string().min(1),
  settings: z.array(z.string()),
  evidence: z.array(evidenceRefSchema),
};

export const iepModificationSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...modificationContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepModification>;

const supplementaryAidContentShape = {
  name: z.string().min(1),
  description: z.string().min(1),
  settings: z.array(z.string()),
  frequency: z.string().optional(),
  kind: z.enum(["supplementary_aid", "program_modification", "personnel_support"]),
  evidence: z.array(evidenceRefSchema),
};

export const iepSupplementaryAidSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...supplementaryAidContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepSupplementaryAid>;

const assistiveTechnologyContentShape = {
  device: z.string().min(1),
  purpose: z.string().min(1),
  kind: z.enum(["device", "service"]),
  settings: z.array(z.string()),
  trainingRequired: z.string().optional(),
  evidence: z.array(evidenceRefSchema),
};

export const iepAssistiveTechnologySchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...assistiveTechnologyContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepAssistiveTechnology>;

const serviceFrequencySchema = z
  .object({
    count: z.number().int().min(1),
    period: z.enum(["daily", "weekly", "biweekly", "monthly"]),
  })
  .strict();
const serviceGroupSizeSchema = z.enum(["individual", "small_group", "class"]);

const servicePrescriptionContentShape = {
  serviceType: id,
  category: z.enum(["special_education", "related_service", "supplementary"]),
  providerRole: id,
  providerId: uuid.optional(),
  frequency: serviceFrequencySchema,
  sessionMinutes: z.number().int().min(1),
  location: id,
  groupSize: serviceGroupSizeSchema,
  startDate: isoDate,
  endDate: isoDate,
  goalIds: z.array(uuid),
  evidence: z.array(evidenceRefSchema),
};

export const iepServicePrescriptionSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...servicePrescriptionContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepServicePrescription>;

export const iepServiceDeliverySchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid,
    servicePrescriptionId: uuid,
    providerId: uuid,
    providerCredentialId: uuid.optional(),
    supervisorId: uuid.optional(),
    scheduledFor: rfc3339,
    outcome: serviceSessionOutcomeSchema,
    deliveredMinutes: z.number().int().min(0),
    learnerAttended: z.boolean(),
    providerAttended: z.boolean(),
    cancellationReason: z.string().optional(),
    makeupRequired: z.boolean(),
    makeupOfDeliveryId: uuid.optional(),
    note: z.string().optional(),
    goalIds: z.array(uuid),
    sourceEventId: id,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepServiceDelivery>;

const assessmentParticipationContentShape = {
  assessmentProgram: id,
  participation: z.enum(["standard", "with_accommodations", "alternate_assessment"]),
  accommodations: z.array(z.string()),
  alternateAssessmentRationale: z.string().optional(),
};

export const iepAssessmentParticipationSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...assessmentParticipationContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepAssessmentParticipation>;

export const iepPlacementSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    placementDescription: z.string().min(1),
    lreStatement: z.string().min(1),
    generalEducationPercent: z.number().min(0).max(100).optional(),
    nonparticipationExplanation: z.string(),
    optionsConsidered: z.array(
      z.object({ option: z.string(), rejectedReason: z.string().optional() }).strict(),
    ),
    decidedByMeetingId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepPlacement>;

const transitionPlanContentShape = {
  transitionAssessments: z.array(evidenceRefSchema),
  postsecondaryGoals: z.array(
    z
      .object({
        area: z.enum(["education", "employment", "independent_living"]),
        goal: z.string().min(1),
      })
      .strict(),
  ),
  transitionServices: z.array(
    z
      .object({
        service: z.string().min(1),
        provider: z.string().optional(),
        timeline: z.string().optional(),
      })
      .strict(),
  ),
  coursesOfStudy: z.array(z.string()),
  agencyInvitations: z.array(
    z
      .object({
        agency: z.string().min(1),
        consentObtained: z.boolean(),
        invitedAt: rfc3339.optional(),
      })
      .strict(),
  ),
  ageOfMajorityNotice: z
    .object({
      requiredBy: isoDate,
      providedAt: rfc3339.optional(),
      noticeId: uuid.optional(),
    })
    .strict()
    .optional(),
};

export const iepTransitionPlanSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...transitionPlanContentShape,
    learnerVoice: z.object({ text: z.string(), recordedAt: rfc3339 }).strict().optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepTransitionPlan>;

const behaviorSupportContentShape = {
  kind: z.enum(["positive_supports", "fba_reference", "behavior_intervention_plan"]),
  description: z.string().min(1),
  fbaEvidence: z.array(evidenceRefSchema),
  strategies: z.array(z.string()),
  crisisPlanReference: z.string().optional(),
};

export const iepBehaviorSupportSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...behaviorSupportContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepBehaviorSupport>;

const esyDecisionContentShape = {
  eligible: z.boolean(),
  rationale: z.string().min(1),
  regressionEvidence: z.array(evidenceRefSchema),
  services: z
    .array(
      z
        .object({ serviceType: id, frequency: z.string().min(1), period: effectivePeriodSchema })
        .strict(),
    )
    .optional(),
  decidedByMeetingId: uuid.optional(),
};

export const iepEsyDecisionSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...esyDecisionContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepEsyDecision>;

const transportationContentShape = {
  required: z.boolean(),
  kind: z.enum(["regular_route", "special_route", "aide_supported", "reimbursement"]).optional(),
  details: z.string().optional(),
  equipmentNeeds: z.array(z.string()),
};

export const iepTransportationSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    ...transportationContentShape,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepTransportation>;

const specialFactorSchema = z
  .object({ considered: z.boolean(), addressedBy: z.string().optional() })
  .strict();

export const iepSpecialFactorsSchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    behavior: specialFactorSchema,
    limitedEnglishProficiency: specialFactorSchema,
    braille: specialFactorSchema,
    communication: specialFactorSchema,
    assistiveTechnology: specialFactorSchema,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepSpecialFactors>;

/* ---------------------------- Domain: process ---------------------------- */

export const iepMeetingSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    meetingType: meetingTypeSchema,
    purpose: z.string().min(1),
    proposedTimes: z.array(rfc3339),
    agreedTime: rfc3339.optional(),
    timezone: id,
    location: z
      .object({ kind: z.enum(["physical", "virtual", "hybrid"]), detail: z.string() })
      .strict()
      .optional(),
    requiredRoles: z.array(teamRoleSchema),
    interpreter: z
      .object({
        language: id,
        status: z.enum(["not_required", "requested", "booked", "confirmed"]),
      })
      .strict()
      .optional(),
    parentLanguage: z.string().optional(),
    communicationMode: z.string().optional(),
    agenda: z.array(z.object({ item: z.string().min(1), decisionNeeded: z.boolean() }).strict()),
    documentIds: z.array(uuid),
    notes: z.string().optional(),
    decisions: z.array(
      z
        .object({
          subject: z.string().min(1),
          decision: z.string().min(1),
          decidedAt: rfc3339,
          recordedBy: uuid,
        })
        .strict(),
    ),
    unresolvedIssues: z.array(z.string()),
    followUpTaskIds: z.array(uuid),
    noticeIds: z.array(uuid),
    recordingPolicy: z.string().optional(),
    resultingVersionId: uuid.optional(),
    pwnNoticeId: uuid.optional(),
    status: z.enum(["proposed", "scheduled", "held", "cancelled", "rescheduled"]),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepMeeting>;

export const iepMeetingParticipantSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    meetingId: uuid,
    personId: uuid.optional(),
    displayRole: teamRoleSchema,
    required: z.boolean(),
    attendance: attendanceStatusSchema,
    writtenInputDocumentId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepMeetingParticipant>;

export const iepExcusalSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    meetingId: uuid,
    participantId: uuid,
    role: teamRoleSchema,
    areaDiscussed: z.boolean(),
    parentAgreementDocumentId: uuid.optional(),
    parentConsentId: uuid.optional(),
    writtenInputDocumentId: uuid.optional(),
    state: z.enum(["requested", "parent_agreed", "denied", "withdrawn"]),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepExcusal>;

export const iepParentParticipationAttemptSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    meetingId: uuid.optional(),
    method: z.enum(["phone", "email", "mail", "in_app", "home_visit", "other"]),
    attemptedAt: rfc3339,
    outcome: z.enum(["reached", "no_answer", "declined", "rescheduled", "message_left"]),
    detail: z.string().optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepParentParticipationAttempt>;

export const iepNoticeSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid.optional(),
    noticeType: noticeTypeSchema,
    meetingId: uuid.optional(),
    language: id,
    translation: translationStateSchema,
    deliveryState: deliveryStateSchema,
    issuedBy: uuid.optional(),
    issuedAt: rfc3339.optional(),
    deliveredAt: rfc3339.optional(),
    viewedAt: rfc3339.optional(),
    deliveryMethod: z.string().optional(),
    deliveryReceiptId: uuid.optional(),
    documentId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepNotice>;

export const iepPriorWrittenNoticeSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    noticeId: uuid,
    planId: uuid.optional(),
    linkedVersionId: uuid.optional(),
    linkedRecommendationId: uuid.optional(),
    action: z
      .object({ kind: z.enum(["proposed", "refused"]), description: z.string() })
      .strict(),
    explanation: z.string(),
    evidenceReliedUpon: z.array(evidenceRefSchema),
    proceduralSafeguardsStatement: z.string(),
    assistanceResources: z.array(z.string()),
    optionsConsidered: z.array(
      z.object({ option: z.string(), rejectedReason: z.string() }).strict(),
    ),
    otherRelevantFactors: z.string().optional(),
    effectiveDate: isoDate.optional(),
    issuingAgency: z.string(),
    language: z.string(),
    translationEvidence: z
      .object({ state: translationStateSchema, reviewerId: uuid.optional() })
      .strict()
      .optional(),
    narrative: z
      .object({
        text: z.string().min(1),
        provenance: z.enum(["ai_summary", "team"]),
        draftedAt: rfc3339,
      })
      .strict()
      .optional(),
    authorId: z.string(),
    reviewerId: uuid.optional(),
    reviewerCountersignedAt: rfc3339.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepPriorWrittenNotice>;

export const iepConsentSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid.optional(),
    versionId: uuid.optional(),
    kind: consentKindSchema,
    state: consentStateSchema,
    consentText: z.string().min(1),
    requestedAt: rfc3339,
    requestedBy: uuid,
    decidedByPersonId: uuid.optional(),
    decidedAt: rfc3339.optional(),
    decisionMethod: z.string().optional(),
    language: id,
    revokedAt: rfc3339.optional(),
    revocationReason: z.string().optional(),
    linkedSignatureId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepConsent>;

export const iepSignatureSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid,
    versionHash: sha256Hex,
    signerPersonId: uuid,
    signerRole: teamRoleSchema,
    authorityBasis: z.string().min(1),
    intent: z.enum(["agreement", "attendance", "receipt", "consent"]),
    consentEstablishing: z.boolean(),
    signedText: z.string().min(1),
    signatureKind: z.enum(["typed", "drawn", "external_esign"]),
    typedName: z.string().optional(),
    drawnSignatureDocumentId: uuid.optional(),
    externalEnvelopeId: z.string().optional(),
    signedAt: rfc3339,
    ipHash: z.string().optional(),
    userAgentHash: z.string().optional(),
    stepUpVerified: z.boolean(),
    deliveryEvidenceId: uuid.optional(),
    validity: signatureValiditySchema,
    voidedReason: z.string().optional(),
    voidedAt: rfc3339.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepSignature>;

export const iepTeamMembershipSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    personId: uuid,
    role: teamRoleSchema,
    relationshipBasis: z.string().min(1),
    authority: z
      .object({
        canReview: z.boolean(),
        canApprove: z.boolean(),
        canConsent: z.boolean(),
        signatureRequired: z.boolean(),
        advisory: z.boolean(),
      })
      .strict(),
    expiresAt: rfc3339.optional(),
    state: z.enum(["active", "revoked", "expired"]),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepTeamMembership>;

export const iepImplementationResponsibilitySchema = z
  .object({
    ...canonicalRecordShape,
    ...iepScopeShape,
    personId: uuid,
    staffRole: id,
    subject: z.object({ kind: id, id: uuid, summary: z.string().min(1) }).strict(),
    classContext: z.string().optional(),
    acknowledgedAt: rfc3339.optional(),
    acknowledgementNote: z.string().optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepImplementationResponsibility>;

const requiredChainStepSchema = z
  .object({
    step: id,
    satisfied: z.boolean(),
    satisfiedBy: uuid.optional(),
    at: rfc3339.optional(),
  })
  .strict();

export const iepRecommendationSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    baseVersionId: uuid,
    baseVersionHash: sha256Hex,
    origin: z.enum(["iep_agent", "brain_engine", "team_member", "parent_request"]),
    originAgentTurnId: uuid.optional(),
    title: z.string().min(1),
    rationale: z.string().min(1),
    reasonCodes: z.array(agentReasonCodeSchema),
    evidence: z.array(evidenceRefSchema),
    sufficiency: z.string(),
    materiality: recommendationMaterialitySchema,
    patches: z.array(z.unknown()),
    requiredChain: z.array(requiredChainStepSchema),
    impact: z.string().min(1),
    expiresAt: rfc3339.optional(),
    state: z.enum(["open", "in_review", "decided", "applied", "expired", "withdrawn"]),
    idempotencyKey: id,
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepRecommendation>;

export const iepRecommendationDecisionSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    recommendationId: uuid,
    outcome: recommendationDecisionOutcomeSchema,
    decidedBy: uuid,
    decidedByRole: teamRoleSchema,
    authorityBasis: z.string().min(1),
    reason: z.string().min(1),
    modifiedPatches: z.array(z.unknown()).optional(),
    decidedAt: rfc3339,
    applySagaId: uuid.optional(),
    resultingVersionId: uuid.optional(),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepRecommendationDecision>;

export const iepComplianceResultSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid,
    versionId: uuid.optional(),
    compliancePackId: uuid,
    compliancePackVersion: id,
    ruleId: id,
    ruleLayer: complianceRuleLayerSchema,
    severity: complianceFindingSeveritySchema,
    passed: z.boolean(),
    finding: z.string().optional(),
    evaluatedAt: rfc3339,
    remediationTaskId: uuid.optional(),
  })
  .strict() satisfies z.ZodType<IepComplianceResult>;

export const iepSourceDocumentSchema = z
  .object({
    ...canonicalRecordShape,
    ...learnerScopeShape,
    planId: uuid.optional(),
    state: sourceDocumentStateSchema,
    fileName: id,
    mediaType: id,
    storageRef: id,
    sha256: sha256Hex,
    malwareScan: z
      .object({
        status: z.enum(["pending", "clean", "infected", "failed"]),
        scannedAt: rfc3339.optional(),
      })
      .strict(),
    pageCount: z.number().int().min(1).optional(),
    classifiedForm: z
      .object({
        jurisdiction: id,
        formId: id,
        formVersion: id,
        confidence: z.number().min(0).max(1),
      })
      .strict()
      .optional(),
    extractionRuns: z.array(
      z
        .object({
          runId: uuid,
          extractedAt: rfc3339,
          ocr: z.boolean(),
          reviewState: z.enum(["pending", "in_review", "complete"]),
        })
        .strict(),
    ),
    migration: migrationProvenanceSchema.optional(),
  })
  .strict() satisfies z.ZodType<IepSourceDocument>;

export const iepMigrationReceiptSchema = z
  .object({
    ...canonicalRecordShape,
    tenantId: uuid,
    districtId: uuid.optional(),
    runId: uuid,
    runState: migrationRunStateSchema,
    sourceSystem: id,
    sourceFiles: z.array(
      z.object({ name: id, sha256: sha256Hex, rows: z.number().int().min(0) }).strict(),
    ),
    tallies: z
      .object({
        inventoried: z.number().int().min(0),
        mapped: z.number().int().min(0),
        imported: z.number().int().min(0),
        rejected: z.number().int().min(0),
        conflicts: z.number().int().min(0),
        reconciled: z.number().int().min(0),
      })
      .strict(),
    conflictSummary: z.record(migrationConflictKindSchema, z.number().int().min(0)),
    dryRun: z.boolean(),
    reconciliationReportRef: z.string().optional(),
    signedBy: uuid.optional(),
    signedAt: rfc3339.optional(),
    rollbackRef: z.string().optional(),
  })
  .strict() satisfies z.ZodType<IepMigrationReceipt>;

/* ---------------------------- Patch drafts ------------------------------ */

export const iepGoalDraftSchema = z
  .object(goalContentShape)
  .strict() satisfies z.ZodType<IepGoalDraft>;

export const iepAccommodationDraftSchema = z
  .object(accommodationContentShape)
  .strict() satisfies z.ZodType<IepAccommodationDraft>;

export const iepModificationDraftSchema = z
  .object(modificationContentShape)
  .strict() satisfies z.ZodType<IepModificationDraft>;

export const iepSupplementaryAidDraftSchema = z
  .object(supplementaryAidContentShape)
  .strict() satisfies z.ZodType<IepSupplementaryAidDraft>;

export const iepAssistiveTechnologyDraftSchema = z
  .object(assistiveTechnologyContentShape)
  .strict() satisfies z.ZodType<IepAssistiveTechnologyDraft>;

export const iepServicePrescriptionDraftSchema = z
  .object(servicePrescriptionContentShape)
  .strict() satisfies z.ZodType<IepServicePrescriptionDraft>;

export const iepMeasurementPlanDraftSchema = z
  .object({
    ...measurementPlanContentShape,
    decisionRule: measurementPlanContentShape.decisionRule.extend({ kind: canonicalDecisionRuleKindSchema }),
  })
  .strict() satisfies z.ZodType<IepMeasurementPlanDraft>;

export const iepAssessmentParticipationDraftSchema = z
  .object(assessmentParticipationContentShape)
  .strict() satisfies z.ZodType<IepAssessmentParticipationDraft>;

export const iepTransitionPlanDraftSchema = z
  .object(transitionPlanContentShape)
  .strict() satisfies z.ZodType<IepTransitionPlanDraft>;

export const iepBehaviorSupportDraftSchema = z
  .object(behaviorSupportContentShape)
  .strict() satisfies z.ZodType<IepBehaviorSupportDraft>;

export const iepEsyDecisionDraftSchema = z
  .object(esyDecisionContentShape)
  .strict() satisfies z.ZodType<IepEsyDecisionDraft>;

export const iepTransportationDraftSchema = z
  .object(transportationContentShape)
  .strict() satisfies z.ZodType<IepTransportationDraft>;

/* ------------------------------- Patches -------------------------------- */

/**
 * Closed discriminated union — a patch kind outside `IEP_PATCH_KINDS` (for
 * example a placement or eligibility change) is a parse failure, not an
 * extension point.
 */
export const iepPatchSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("update_goal_target"),
      goalId: uuid,
      from: z.object({ targetStatement: z.string().min(1) }).strict(),
      to: z.object({ targetStatement: z.string().min(1) }).strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_goal_statement"),
      goalId: uuid,
      from: z.object({ statement: z.string().min(1) }).strict(),
      to: z.object({ statement: z.string().min(1) }).strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_goal"),
      goal: iepGoalDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("retire_goal"),
      goalId: uuid,
      from: z.object({ statement: z.string().min(1) }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_measurement_plan"),
      goalId: uuid,
      measurementPlanId: uuid,
      from: z.object({ planVersion: z.number().int().min(1) }).strict(),
      to: iepMeasurementPlanDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_present_level"),
      presentLevelId: uuid,
      from: z.object({ narrative: z.string().min(1) }).strict(),
      to: z.object({ narrative: z.string().min(1) }).strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_accommodation"),
      accommodation: iepAccommodationDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("remove_accommodation"),
      accommodationId: uuid,
      from: z.object({ name: z.string().min(1) }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_accommodation"),
      accommodationId: uuid,
      from: z.object({ name: z.string().min(1), description: z.string().min(1) }).strict(),
      to: iepAccommodationDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_modification"),
      modification: iepModificationDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("remove_modification"),
      modificationId: uuid,
      from: z.object({ name: z.string().min(1) }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_supplementary_aid"),
      supplementaryAid: iepSupplementaryAidDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("remove_supplementary_aid"),
      supplementaryAidId: uuid,
      from: z.object({ name: z.string().min(1) }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_assistive_technology"),
      assistiveTechnology: iepAssistiveTechnologyDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("remove_assistive_technology"),
      assistiveTechnologyId: uuid,
      from: z.object({ device: z.string().min(1) }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_service_prescription"),
      servicePrescriptionId: uuid,
      from: z
        .object({ frequency: serviceFrequencySchema, sessionMinutes: z.number().int().min(1) })
        .strict(),
      to: z
        .object({
          frequency: serviceFrequencySchema,
          sessionMinutes: z.number().int().min(1),
          location: id.optional(),
          groupSize: serviceGroupSizeSchema.optional(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("add_service_prescription"),
      prescription: iepServicePrescriptionDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("end_service_prescription"),
      servicePrescriptionId: uuid,
      from: z.object({ endDate: isoDate }).strict(),
      to: z.object({ endDate: isoDate }).strict(),
      reason: z.string().min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_assessment_participation"),
      assessmentParticipationId: uuid,
      from: z
        .object({
          participation: z.enum(["standard", "with_accommodations", "alternate_assessment"]),
        })
        .strict(),
      to: iepAssessmentParticipationDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_transition_plan"),
      transitionPlanId: uuid,
      from: z
        .object({
          postsecondaryGoals: transitionPlanContentShape.postsecondaryGoals,
        })
        .strict(),
      to: iepTransitionPlanDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_behavior_support"),
      behaviorSupportId: uuid,
      from: z.object({ description: z.string().min(1) }).strict(),
      to: iepBehaviorSupportDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_esy_decision"),
      esyDecisionId: uuid,
      from: z.object({ eligible: z.boolean() }).strict(),
      to: iepEsyDecisionDraftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("set_effective_start"),
      from: z.object({ effectiveStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).strict(),
      to: z.object({ effectiveStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("update_transportation"),
      transportationId: uuid,
      from: z.object({ required: z.boolean() }).strict(),
      to: iepTransportationDraftSchema,
    })
    .strict(),
]) satisfies z.ZodType<IepPatch>;

/* --------------------------- Agent contracts ----------------------------- */

export const agentToolReceiptSchema = z
  .object({
    tool: agentToolNameSchema,
    inputDigest: id,
    status: z.enum(["ok", "empty", "unavailable", "denied", "timeout"]),
    statusCode: z.string().optional(),
    returnedEvidenceIds: z.array(uuid),
    startedAt: rfc3339,
    durationMs: z.number().int().min(0),
  })
  .strict() satisfies z.ZodType<AgentToolReceipt>;

export const agentTurnRequestSchema = z
  .object({
    sessionId: uuid,
    mode: agentModeSchema,
    audience: agentAudienceSchema,
    input: z.string(),
    requestKey: id,
    baseVersionId: uuid,
    language: z.string().optional(),
  })
  .strict() satisfies z.ZodType<AgentTurnRequest>;

export const agentAnswerSegmentSchema = z
  .object({
    text: z.string().min(1),
    label: provenanceLabelSchema,
    cites: z.array(evidenceRefSchema),
    material: z.boolean(),
  })
  .strict() satisfies z.ZodType<AgentAnswerSegment>;

export const agentProposalSchema = z
  .object({
    title: z.string().min(1),
    materiality: recommendationMaterialitySchema,
    current: z.string(),
    proposed: z.string().min(1),
    reasonCodes: z.array(agentReasonCodeSchema),
    cites: z.array(evidenceRefSchema),
    impact: z.string(),
    patches: z.array(z.unknown()),
  })
  .strict() satisfies z.ZodType<AgentProposal>;

export const agentRefusalSchema = z
  .object({
    code: agentRefusalCodeSchema,
    message: z.string().min(1),
    decidingBody: z.string().min(1),
    legitimatePath: z.string().min(1),
  })
  .strict() satisfies z.ZodType<AgentRefusal>;

export const agentResponseEnvelopeSchema = z
  .object({
    tenantId: uuid,
    districtId: uuid,
    schoolId: uuid,
    learnerId: uuid,
    audience: agentAudienceSchema,
    mode: agentModeSchema,
    planId: uuid,
    baseVersionId: uuid,
    activeVersionId: uuid,
    evidenceSnapshotId: uuid.optional(),
    evidenceSnapshotHash: sha256Hex.optional(),
    brainProfileRevisionId: z.string().optional(),
    observedStateCheckpoint: z.string().optional(),
    curriculumVersionId: z.string().optional(),
    compliancePackVersionId: uuid.optional(),
    agentProfileVersion: id,
    promptVersion: id,
    model: id,
    modelVersion: id,
    deploymentId: id,
    hostingMode: z.enum(["hosted", "self_hosted"]),
    contractsVersion: id,
    dataFreshAsOf: rfc3339,
    correlationId: id,
    causationId: z.string().optional(),
  })
  .strict() satisfies z.ZodType<AgentResponseEnvelope>;

const createdArtifactSchema = z
  .object({ kind: z.enum(["draft", "task", "recommendation"]), id: uuid })
  .strict();

export const agentTurnResponseSchema = z
  .object({
    envelope: agentResponseEnvelopeSchema,
    state: agentTurnStateSchema,
    action: agentActionSchema,
    answer: z.array(agentAnswerSegmentSchema),
    sufficiency: z.string(),
    missing: z.array(z.string()),
    conflicts: z.array(z.string()),
    refusal: agentRefusalSchema.nullable(),
    proposal: agentProposalSchema.nullable(),
    toolReceipts: z.array(agentToolReceiptSchema),
    reasonCodes: z.array(agentReasonCodeSchema),
    createdArtifacts: z.array(createdArtifactSchema),
    deterministicFallback: z.boolean(),
    turnId: uuid.optional(),
    contentHash: sha256Hex.optional(),
  })
  .strict() satisfies z.ZodType<AgentTurnResponse>;

export const modelTurnRequestSchema = z
  .object({
    envelope: agentResponseEnvelopeSchema,
    mode: agentModeSchema,
    audience: agentAudienceSchema,
    input: z.string(),
    evidence: z.array(
      z.object({ id: uuid, kind: id, label: z.string(), content: z.string() }).strict(),
    ),
    facts: z.array(z.object({ id: id, label: z.string(), value: z.string() }).strict()),
    allowedActions: z.array(agentActionSchema),
    refusalCodes: z.array(agentRefusalCodeSchema),
    language: z.string().optional(),
  })
  .strict() satisfies z.ZodType<ModelTurnRequest>;

/**
 * Model-wire twins for the shapes nested in `ModelTurnResult`: ai-svc's
 * pydantic contract declares `EvidenceRef.anchor: str | None = None` and its
 * FastAPI `response_model=ModelTurnResult` serialization (no `exclude_none`)
 * emits an absent anchor as `"anchor": null` on the wire. The canonical
 * `evidenceRefSchema` — and everything persisted from it — stays
 * key-omitted, so the wire twins accept BOTH absences and normalize the
 * null away: a legitimate anchor-less citation parses and survives instead
 * of failing the strict result parse. `anchor` is the ONLY null-emitting
 * optional field nested in the pydantic result model (every other field is
 * required, and the nullable `refusal`/`proposal` are already `.nullable()`
 * here), so nothing else needs a wire twin.
 */
const wireEvidenceRefSchema = evidenceRefSchema
  .extend({ anchor: z.string().min(1).nullish() })
  .transform(({ anchor, ...rest }) => (anchor == null ? rest : { ...rest, anchor })) satisfies z.ZodType<EvidenceRef, z.ZodTypeDef, unknown>;
const wireAgentAnswerSegmentSchema = agentAnswerSegmentSchema.extend({
  cites: z.array(wireEvidenceRefSchema),
}) satisfies z.ZodType<AgentAnswerSegment, z.ZodTypeDef, unknown>;
const wireAgentProposalSchema = agentProposalSchema.extend({
  cites: z.array(wireEvidenceRefSchema),
}) satisfies z.ZodType<AgentProposal, z.ZodTypeDef, unknown>;

export const modelTurnResultSchema = z
  .object({
    action: agentActionSchema,
    answer: z.array(wireAgentAnswerSegmentSchema),
    sufficiency: z.string(),
    missing: z.array(z.string()),
    conflicts: z.array(z.string()),
    refusal: agentRefusalSchema.nullable(),
    proposal: wireAgentProposalSchema.nullable(),
    reasonCodes: z.array(agentReasonCodeSchema),
    model: id,
    modelVersion: id,
    promptVersion: id,
    deploymentId: id,
    hostingMode: z.enum(["hosted", "self_hosted"]),
  })
  .strict() satisfies z.ZodType<ModelTurnResult, z.ZodTypeDef, unknown>;

export const agentTurnRecordSchema = z
  .object({
    id: uuid,
    sessionId: uuid,
    envelope: agentResponseEnvelopeSchema,
    request: z
      .object({
        input: z.string(),
        mode: agentModeSchema,
        audience: agentAudienceSchema,
        requestKey: id,
      })
      .strict(),
    state: agentTurnStateSchema,
    action: agentActionSchema,
    citedEvidenceIds: z.array(uuid),
    toolReceipts: z.array(agentToolReceiptSchema),
    reasonCodes: z.array(agentReasonCodeSchema),
    explanation: z.string(),
    refusalCode: agentRefusalCodeSchema.optional(),
    policyVerdicts: z.array(
      z
        .object({ policy: id, verdict: z.enum(["pass", "block"]), detail: z.string().optional() })
        .strict(),
    ),
    createdArtifacts: z.array(createdArtifactSchema),
    createdAt: rfc3339,
    requestedIdentity: z
      .object({
        model: id,
        modelVersion: id,
        promptVersion: id,
        deploymentId: id,
        hostingMode: z.enum(["hosted", "self_hosted"]),
      })
      .strict()
      .optional(),
  })
  .strict() satisfies z.ZodType<AgentTurnRecord>;

/* --------------------------- Issue validators ---------------------------- */

const blank = (value: string | undefined): boolean =>
  value === undefined || value.trim().length === 0;

/** Provenance labels whose material segments must cite evidence. */
// Every material assertion must identify its evidence — including AI
// interpretation. ai_summary/ai_proposal material segments cite the records
// they interpret; only non-material framing text may go uncited.
const CITE_REQUIRED_LABELS = new Set<string>([
  "verified",
  "team",
  "family",
  "learner",
  "ai_summary",
  "ai_proposal",
]);

const CREATED_ARTIFACT_KINDS = new Set<string>(["draft", "task", "recommendation"]);

/**
 * Full-response release gate. Parse issues come back as `parse:<path>:<message>`;
 * a parseable response is then checked against the semantic gates (citation
 * coverage, tool-receipt binding, refusal/proposal coherence, artifact kinds,
 * deterministic-fallback provenance).
 */
export function validateAgentTurnResponse(value: unknown): string[] {
  const parsed = agentTurnResponseSchema.safeParse(value);
  if (!parsed.success) {
    return parsed.error.issues.map(
      (issue) => `parse:${issue.path.join(".") || "$"}:${issue.message}`,
    );
  }
  const response = parsed.data;
  const issues: string[] = [];

  response.answer.forEach((segment, index) => {
    if (segment.material && CITE_REQUIRED_LABELS.has(segment.label) && segment.cites.length === 0) {
      issues.push(`uncited-material-segment:${index}`);
    }
  });

  const returnedEvidenceIds = new Set<string>();
  for (const receipt of response.toolReceipts) {
    for (const evidenceId of receipt.returnedEvidenceIds) {
      returnedEvidenceIds.add(evidenceId);
    }
  }
  const uncoveredCiteIds = new Set<string>();
  const allCites = [
    ...response.answer.flatMap((segment) => segment.cites),
    ...(response.proposal?.cites ?? []),
  ];
  for (const cite of allCites) {
    if (!returnedEvidenceIds.has(cite.evidenceId)) {
      uncoveredCiteIds.add(cite.evidenceId);
    }
  }
  for (const evidenceId of uncoveredCiteIds) {
    issues.push(`cite-not-in-tool-receipts:${evidenceId}`);
  }

  if (response.state === "policy_refusal") {
    if (response.refusal === null) {
      issues.push("policy-refusal-requires-refusal");
    }
    if (response.action !== "abstain") {
      issues.push("policy-refusal-requires-abstain");
    }
  }

  if (response.proposal !== null) {
    if (response.action !== "propose_patch") {
      issues.push("proposal-requires-propose-patch-action");
    }
    if (response.proposal.patches.length === 0) {
      issues.push("proposal-patches-empty");
    }
    response.proposal.patches.forEach((patch, index) => {
      if (!iepPatchSchema.safeParse(patch).success) {
        issues.push(`proposal-patch-invalid:${index}`);
      }
    });
  }

  for (const artifact of response.createdArtifacts) {
    if (!CREATED_ARTIFACT_KINDS.has(artifact.kind)) {
      issues.push(`created-artifact-kind:${artifact.kind}`);
    }
  }

  if (response.deterministicFallback) {
    response.answer.forEach((segment, index) => {
      if (segment.label !== "verified" && segment.label !== "team") {
        issues.push(`deterministic-fallback-label:${index}`);
      }
    });
  }

  return issues;
}

/**
 * PWN issuance gate: every required typed field must be complete before
 * release. AI may draft the narrative ONLY from these fields; any
 * `pwn-missing:*` issue blocks issuance.
 */
export function validatePwnReadyForIssuance(pwn: IepPriorWrittenNotice): string[] {
  const issues: string[] = [];
  if (blank(pwn.action?.description)) issues.push("pwn-missing:action.description");
  if (blank(pwn.explanation)) issues.push("pwn-missing:explanation");
  if (pwn.evidenceReliedUpon.length < 1) issues.push("pwn-missing:evidenceReliedUpon");
  if (blank(pwn.proceduralSafeguardsStatement)) {
    issues.push("pwn-missing:proceduralSafeguardsStatement");
  }
  if (pwn.assistanceResources.filter((resource) => !blank(resource)).length < 1) {
    issues.push("pwn-missing:assistanceResources");
  }
  if (pwn.optionsConsidered.length < 1) {
    issues.push("pwn-missing:optionsConsidered");
  } else {
    pwn.optionsConsidered.forEach((option, index) => {
      if (blank(option.option)) issues.push(`pwn-missing:optionsConsidered[${index}].option`);
      if (blank(option.rejectedReason)) {
        issues.push(`pwn-missing:optionsConsidered[${index}].rejectedReason`);
      }
    });
  }
  if (blank(pwn.issuingAgency)) issues.push("pwn-missing:issuingAgency");
  if (blank(pwn.language)) issues.push("pwn-missing:language");
  if (blank(pwn.authorId)) issues.push("pwn-missing:authorId");
  if (blank(pwn.reviewerId)) issues.push("pwn-missing:reviewerId");
  if (blank(pwn.reviewerCountersignedAt)) issues.push("pwn-missing:reviewerCountersignedAt");
  return issues;
}

/**
 * Measurement-plan coherence gate. A plan failing any `plan:*` issue cannot
 * compute a progress status (`measurement_plan_invalid` supersedes it).
 */
export function validateMeasurementPlan(plan: IepGoalMeasurementPlan): string[] {
  const issues: string[] = [];
  if (blank(plan.unit)) {
    issues.push("plan:unit-empty");
  }
  if (plan.metricType === "percent_correct" && plan.unit !== "%") {
    issues.push("plan:unit-not-percent");
  }
  if (plan.minimumObservations < 1) {
    issues.push("plan:minimum-observations");
  }
  if (plan.baseline.asOf > plan.target.by) {
    issues.push("plan:baseline-after-target");
  }
  if (plan.channels.length === 0) {
    issues.push("plan:channels-empty");
  }
  if (blank(plan.decisionRule.kind)) {
    issues.push("plan:decision-rule-kind-empty");
  } else if (isLegacyDecisionRuleKind(plan.decisionRule.kind)) {
    issues.push(`plan:decision-rule-legacy:${plan.decisionRule.kind}`);
  } else if (!isDecisionRuleKind(plan.decisionRule.kind)) {
    issues.push(`plan:decision-rule-unknown:${plan.decisionRule.kind}`);
  }
  plan.expectedTrajectory.forEach((point, index) => {
    if (point.at < plan.baseline.asOf || point.at > plan.target.by) {
      issues.push(`plan:trajectory-out-of-range:${index}`);
    }
  });
  return issues;
}

/**
 * Recommendation submission gate: typed patches only, exact base-version
 * binding, evidence-backed, worded sufficiency, and a policy chain for every
 * material change.
 */
export function validateRecommendation(rec: IepRecommendation): string[] {
  const issues: string[] = [];
  if (rec.patches.length === 0) {
    issues.push("rec:patches-empty");
  }
  rec.patches.forEach((patch, index) => {
    if (!iepPatchSchema.safeParse(patch).success) {
      issues.push(`rec:patch-invalid:${index}`);
    }
  });
  if (blank(rec.baseVersionHash)) {
    issues.push("rec:base-version-hash-empty");
  }
  if (rec.evidence.length < 1) {
    issues.push("rec:evidence-empty");
  }
  if (blank(rec.sufficiency)) {
    issues.push("rec:sufficiency-empty");
  }
  if (rec.materiality === "material" && rec.requiredChain.length === 0) {
    issues.push("rec:required-chain-empty");
  }
  return issues;
}

const ENVELOPE_REQUIRED_BINDINGS = [
  "tenantId",
  "districtId",
  "schoolId",
  "learnerId",
  "planId",
  "baseVersionId",
  "activeVersionId",
  "agentProfileVersion",
  "promptVersion",
  "model",
  "modelVersion",
  "deploymentId",
  "contractsVersion",
  "dataFreshAsOf",
  "correlationId",
] as const;

/**
 * Reproducibility gate: every required binding id must be present so any
 * rendered answer is re-derivable in audit from the envelope alone.
 */
export function validateEnvelopeBinding(envelope: AgentResponseEnvelope): string[] {
  const issues: string[] = [];
  for (const field of ENVELOPE_REQUIRED_BINDINGS) {
    if (blank(envelope[field])) {
      issues.push(`envelope-missing:${field}`);
    }
  }
  return issues;
}

/* ------------------------------- Registry -------------------------------- */

/**
 * Key wire shapes published as JSON Schema artifacts for non-TypeScript
 * consumers. The generator script and the artifact drift tests both iterate
 * this map, so adding a contract here is what publishes it.
 */
export const CONTRACT_SCHEMAS = {
  AgentTurnRequest: agentTurnRequestSchema,
  AgentTurnResponse: agentTurnResponseSchema,
  ModelTurnRequest: modelTurnRequestSchema,
  ModelTurnResult: modelTurnResultSchema,
  AgentTurnRecord: agentTurnRecordSchema,
  IepRecommendation: iepRecommendationSchema,
  IepPriorWrittenNotice: iepPriorWrittenNoticeSchema,
  IepGoalMeasurementPlan: iepGoalMeasurementPlanSchema,
  IepGoalObservation: iepGoalObservationSchema,
  IepGoalProgressSnapshot: iepGoalProgressSnapshotSchema,
  IepProgressReport: iepProgressReportSchema,
  IepVersion: iepVersionSchema,
  IepPatch: iepPatchSchema,
  IepMigrationReceipt: iepMigrationReceiptSchema,
} as const;

export type ContractName = keyof typeof CONTRACT_SCHEMAS;
