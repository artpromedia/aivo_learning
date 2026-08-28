/**
 * Zod runtime validation for every V1 contract, built from the constants in
 * the zero-dependency modules so the two entries cannot drift.
 *
 * All object schemas are `.strict()`: unknown keys are rejected, which is how
 * the contract keeps prohibited features (diagnoses, IEP status, protected
 * traits, compliance proxies) from being smuggled into records that must
 * never carry them.
 */

import { z } from "zod";

import {
  EVIDENCE_CHANNELS,
  GRADE_BANDS,
  READINESS_STATES,
  RESPONSE_MODES,
  SUBJECT_IDS,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
} from "./vocabulary.js";
import {
  BRAIN_APPROVAL_STATUSES,
  CONTENT_SOURCE_KINDS,
  CURRICULUM_NODE_KINDS,
  GOVERNED_PROFILE_REVISION_STATUSES,
} from "./refs.js";
import {
  ACCESS_BARRIER_KINDS,
  ASSISTING_ACTOR_ROLES,
  EVIDENCE_OUTCOMES,
} from "./assessment.js";
import {
  GOAL_DOMAINS,
  GOAL_MEASURE_KINDS,
  GOAL_PROGRESS_STATUSES,
  MASTERY_TRENDS,
} from "./learner-state.js";
import {
  ACTION_KINDS,
  HARD_CONSTRAINT_KINDS,
  OUTCOME_KINDS,
  REWARD_SIGNAL_KINDS,
  SELECTION_METHODS,
} from "./policy.js";
import {
  AIVO_MODEL_FAMILY,
  DEPLOYMENT_STAGES,
  EVALUATION_DATA_ORIGINS,
} from "./model-plane.js";
import { TUTOR_CAPABILITY_KINDS } from "./tutor-capability-pack.js";
import {
  TUTOR_AGENT_ACTION_KINDS,
  TUTOR_AGENT_DECISION_CLASSES,
  TUTOR_AGENT_EXAMPLE_REVIEW_STATES,
  TUTOR_AGENT_EXAMPLE_SOURCES,
  TUTOR_AGENT_FUNCTIONING_LEVELS,
  TUTOR_AGENT_GRADE_BANDS,
  TUTOR_AGENT_HARD_FAIL_CODES,
  TUTOR_AGENT_NO_SAY_LEVELS,
  TUTOR_AGENT_OUTCOME_KINDS,
  TUTOR_AGENT_PROFILE_RETIREMENT_STATES,
  TUTOR_AGENT_READINESS_STATES,
  TUTOR_AGENT_SERVING_MODES,
  TUTOR_AGENT_TOOL_IDS,
  TUTOR_AGENT_VERDICTS,
} from "./tutor-agent.js";
import { API_ERROR_CODES, FALLBACK_KINDS } from "./envelopes.js";
import { DATA_PURPOSES } from "./privacy.js";
import {
  PLANNED_MODEL_FAMILY_MEMBERS,
  TRAINING_CAMPAIGN_STATES,
  TRAINING_CAMPAIGN_TRACKS,
  TRAINING_MANIFEST_STATUSES,
  TRAINING_SOURCE_CLASSES,
} from "./model-program.js";
import {
  CALENDAR_BREAK_KINDS,
  CALENDAR_SCOPES,
  CALENDAR_STATES,
  CURRICULUM_AUTHORITY_TYPES,
  CURRICULUM_SOURCE_STATUSES,
  CURRICULUM_TARGET_SOURCES,
  EXTERNAL_FOCUS_MODES,
  EXTERNAL_PROVIDERS,
  HOLIDAY_TARGET_MODES,
  OBJECTIVE_REQUIREMENTS,
  RESOLVED_TARGET_SCHEMA_VERSION,
  RUNTIME_ALIGNMENT_STATUSES,
  SCHOOLING_MODES,
  SOURCE_VERIFICATION_STATUSES,
  TARGET_DEGRADATION_CODES,
  TARGET_DELIVERY_MODES,
  TARGET_RESOLUTION_STATES,
  isRetryableDegradation,
} from "./instructional-target.js";
import {
  WHY_LESSON_ADAPTATION_KINDS,
  WHY_LESSON_ASK_PATHS,
  WHY_LESSON_CONTEXT_KINDS,
  isLearnerSafeText,
} from "./why-lesson.js";
import {
  HOLIDAY_ACTIVITY_STATUSES,
  HOLIDAY_ACTIVITY_TYPES,
  HOLIDAY_DAY_KINDS,
  HOLIDAY_FOCUS_MODES,
  HOLIDAY_PLAN_STATUSES,
  HOLIDAY_REMINDER_PREFERENCES,
  HOLIDAY_SOURCE_KINDS,
  HOLIDAY_TIME_WINDOWS,
} from "./holiday-plan.js";

/* ----------------------------- Primitives ----------------------------- */

const id = z.string().min(1);
const rfc3339 = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
    "must be an RFC3339 timestamp",
  );
const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, "must be lowercase hex SHA-256");
const unitInterval = z.number().min(0).max(1);
const reasonCode = z.string().min(1);

export const tutorKeySchema = z.enum(TUTOR_KEYS);
export const subjectIdSchema = z.enum(SUBJECT_IDS);
export const gradeBandSchema = z.enum(GRADE_BANDS);
export const responseModeSchema = z.enum(RESPONSE_MODES);
export const evidenceChannelSchema = z.enum(EVIDENCE_CHANNELS);
export const readinessStateSchema = z.enum(READINESS_STATES);

/* ---------------------------- Version pins ---------------------------- */

export const versionPinsSchema = z
  .object({
    brainRevisionId: id,
    governedProfileRevisionId: id,
    observedStateVersion: z.number().int().min(0),
    curriculumVersion: id,
    accessPlanVersion: id,
    policyVersion: id,
  })
  .strict();

export const partialVersionPinsSchema = versionPinsSchema.partial();

/* -------------------------------- Refs -------------------------------- */

export const governedProfileRevisionRefSchema = z
  .object({
    learnerId: id,
    governedProfileRevisionId: id,
    profileVersion: z.number().int().min(0),
    status: z.enum(GOVERNED_PROFILE_REVISION_STATUSES),
    bundleSnapshotId: id.optional(),
    reviewedAt: rfc3339.optional(),
  })
  .strict();

export const brainIdentitySchema = z
  .object({
    brainStateId: id.nullable(),
    brainVersion: z.number().int().min(0).nullable(),
    brainApprovalStatus: z.enum(BRAIN_APPROVAL_STATUSES).nullable(),
    profileRevisionId: id.nullable(),
  })
  .strict();

export const observedStateCheckpointRefSchema = z
  .object({
    learnerId: id,
    checkpointId: id,
    observedStateVersion: z.number().int().min(0),
    capturedAt: rfc3339,
  })
  .strict();

export const curriculumNodeRefSchema = z
  .object({
    nodeId: id,
    nodeKind: z.enum(CURRICULUM_NODE_KINDS),
    subjectId: subjectIdSchema,
    curriculumVersion: id,
  })
  .strict();

export const contentArtifactRefSchema = z
  .object({
    artifactId: id,
    artifactVersion: id,
    sha256: sha256Hex,
    sourceKind: z.enum(CONTENT_SOURCE_KINDS),
    licenseRef: id.optional(),
  })
  .strict();

export const capabilityReadinessSchema = z
  .object({
    capabilityId: id,
    state: readinessStateSchema,
    reasonCodes: z.array(reasonCode),
    computedAt: rfc3339,
  })
  .strict();

/* ----------------------------- Assessment ----------------------------- */

export const assessmentItemRefSchema = z
  .object({ bankId: id, itemId: id, itemVersion: id })
  .strict();

export const rubricDimensionScoreSchema = z
  .object({
    dimensionId: id,
    level: z.number().int(),
    scaleMin: z.number().int(),
    scaleMax: z.number().int(),
  })
  .strict()
  .refine((r) => r.scaleMin <= r.level && r.level <= r.scaleMax, {
    message: "level must lie within [scaleMin, scaleMax]",
  });

export const irtObservationSchema = z
  .object({
    theta: z.number(),
    standardError: z.number().min(0),
    irtModel: z.string().min(1),
  })
  .strict();

export const assistanceAttributionSchema = z
  .object({
    assisted: z.boolean(),
    actorRole: z.enum(ASSISTING_ACTOR_ROLES).optional(),
    coView: z.boolean().optional(),
    deviceId: id.optional(),
  })
  .strict();

export const assessmentEvidenceSchema = z
  .object({
    evidenceId: id,
    tenantId: id,
    learnerId: id,
    subjectId: subjectIdSchema,
    skillIds: z.array(id),
    channel: evidenceChannelSchema,
    responseMode: responseModeSchema,
    capturedAt: rfc3339,
    sessionId: id.optional(),
    itemRef: assessmentItemRefSchema.optional(),
    outcome: z.enum(EVIDENCE_OUTCOMES),
    rawScore: unitInterval.optional(),
    rubricScores: z.array(rubricDimensionScoreSchema).optional(),
    irt: irtObservationSchema.optional(),
    scoringEligible: z.boolean(),
    accessBarrierEventIds: z.array(id),
    attribution: assistanceAttributionSchema,
    pins: partialVersionPinsSchema,
  })
  .strict()
  /* A barrier can never be an incorrect answer: barrier ⇒ excluded. */
  .refine((e) => e.accessBarrierEventIds.length === 0 || !e.scoringEligible, {
    message: "evidence with access barriers must have scoringEligible=false",
  })
  /* Scored items come only from immutable reviewed banks. */
  .refine((e) => e.outcome === "not-scored" || !e.scoringEligible || e.itemRef !== undefined, {
    message: "scoring-eligible scored evidence must pin a reviewed bank item",
  })
  /* Channel and attribution must agree end to end. */
  .refine((e) => (e.channel === "supported") === e.attribution.assisted, {
    message: "attribution.assisted must be true iff channel is supported",
  });

export const accessBarrierEventSchema = z
  .object({
    eventId: id,
    tenantId: id,
    learnerId: id,
    sessionId: id.optional(),
    occurredAt: rfc3339,
    barrierKind: z.enum(ACCESS_BARRIER_KINDS),
    responseMode: responseModeSchema.optional(),
    excludedEvidenceIds: z.array(id),
    note: z.string().optional(),
  })
  .strict();

/* ---------------------------- Learner state ---------------------------- */

export const learnerSkillStateSchema = z
  .object({
    tenantId: id.optional(),
    learnerId: id,
    subjectId: subjectIdSchema,
    skillId: id,
    pMastery: unitInterval,
    theta: z.number(),
    pInit: unitInterval.optional(),
    nObs: z.number().int().min(0),
    independentObs: z.number().int().min(0),
    supportedObs: z.number().int().min(0),
    accessBarrierCount: z.number().int().min(0),
    lastIndependentAt: rfc3339.optional(),
    lastSupportedAt: rfc3339.optional(),
    uncertainty: z.number().min(0).optional(),
    masteredIndependently: z.boolean(),
    masteredWithSupport: z.boolean(),
    trend: z.enum(MASTERY_TRENDS),
    recentP: z.array(unitInterval).optional(),
    modelVersion: id,
    calibrationVersion: id.optional(),
    observedStateVersion: z.number().int().min(0).optional(),
    computedAt: rfc3339,
  })
  .strict();

const goalMeasurementSchema = z
  .object({
    kind: z.enum(GOAL_MEASURE_KINDS),
    value: z.number(),
    unit: z.string().min(1),
  })
  .strict();

export const learnerGoalProgressStateSchema = z
  .object({
    tenantId: id,
    learnerId: id,
    goalId: id,
    domain: z.enum(GOAL_DOMAINS),
    current: goalMeasurementSchema,
    baseline: goalMeasurementSchema.optional(),
    target: goalMeasurementSchema.optional(),
    status: z.enum(GOAL_PROGRESS_STATUSES),
    evidenceChannel: evidenceChannelSchema,
    observedStateVersion: z.number().int().min(0).optional(),
    computedAt: rfc3339,
  })
  .strict();

export const rubricDimensionStateSchema = z
  .object({
    dimensionId: id,
    level: z.number().int().min(0),
    levelMax: z.number().int().min(0),
    scaleLabels: z.array(z.string().min(1)),
  })
  .strict()
  .refine((d) => d.level <= d.levelMax, {
    message: "level must be <= levelMax",
    path: ["level"],
  })
  .refine((d) => d.scaleLabels.length === d.levelMax + 1, {
    message: "scaleLabels length must be levelMax + 1",
    path: ["scaleLabels"],
  });

export const learnerRubricStateSchema = z
  .object({
    tenantId: id,
    learnerId: id,
    rubricId: id,
    artifactId: id,
    dimensions: z.array(rubricDimensionStateSchema).min(1),
    evidenceChannel: evidenceChannelSchema,
    scoredBy: id.optional(),
    computedAt: rfc3339,
  })
  .strict();

/* ------------------------------- Policy -------------------------------- */

export const hardConstraintResultSchema = z
  .object({
    constraintId: id,
    kind: z.enum(HARD_CONSTRAINT_KINDS),
    passed: z.boolean(),
    reasonCode: reasonCode.optional(),
  })
  .strict();

export const actionCandidateSchema = z
  .object({
    candidateId: id,
    actionKind: z.enum(ACTION_KINDS),
    tutorKey: tutorKeySchema,
    subjectId: subjectIdSchema,
    curriculumNodeRef: curriculumNodeRefSchema.optional(),
    contentArtifactRef: contentArtifactRefSchema.optional(),
    hardConstraintResults: z.array(hardConstraintResultSchema),
    eligible: z.boolean(),
    score: z.number().optional(),
    scoreComponents: z.record(z.string(), z.number()).optional(),
  })
  .strict()
  /* Required accommodations are hard constraints: failing any ⇒ ineligible. */
  .refine(
    (c) => c.eligible === c.hardConstraintResults.every((r) => r.passed),
    { message: "eligible must be true iff every hard constraint passed" },
  )
  /* The tutor must actually own the subject. */
  .refine((c) => (TUTOR_SUBJECTS[c.tutorKey] as readonly string[]).includes(c.subjectId), {
    message: "subjectId must belong to tutorKey per the canonical mapping",
  });

export const nextBestLearningActionDecisionSchema = z
  .object({
    decisionId: id,
    tenantId: id,
    learnerId: id,
    sessionId: id.optional(),
    decidedAt: rfc3339,
    candidates: z.array(actionCandidateSchema).min(1),
    selectedCandidateId: id,
    selectionMethod: z.enum(SELECTION_METHODS),
    propensity: unitInterval.optional(),
    reasonCodes: z.array(reasonCode),
    pins: versionPinsSchema,
  })
  .strict()
  .refine(
    (d) => {
      const selected = d.candidates.find((c) => c.candidateId === d.selectedCandidateId);
      return selected !== undefined && selected.eligible;
    },
    { message: "selectedCandidateId must identify an eligible member of candidates" },
  )
  /* Off-policy soundness: an active learned ranker must record propensity. */
  .refine(
    (d) => d.selectionMethod !== "learned-ranker-active" || d.propensity !== undefined,
    { message: "learned-ranker-active decisions must record propensity" },
  );

export const rewardSignalSchema = z
  .object({
    kind: z.enum(REWARD_SIGNAL_KINDS),
    value: z.number().min(-1).max(1),
  })
  .strict();

export const adaptivePolicyOutcomeSchema = z
  .object({
    outcomeId: id,
    decisionId: id,
    tenantId: id,
    learnerId: id,
    observedAt: rfc3339,
    outcomeKind: z.enum(OUTCOME_KINDS),
    rewardSignals: z.array(rewardSignalSchema),
    evidenceIds: z.array(id),
    policyVersion: id,
  })
  .strict();

export const durableStateRefSchema = z
  .object({ store: id, key: id, version: id })
  .strict();

export const appliedDecisionReceiptSchema = z
  .object({
    receiptId: id,
    decisionId: id,
    tenantId: id,
    appliedBy: id,
    appliedAt: rfc3339,
    durableState: durableStateRefSchema,
    confirmed: z.literal(true),
  })
  .strict();

/* ----------------------------- Model plane ----------------------------- */

export const modelScorecardRefSchema = z
  .object({
    scorecardId: id,
    modelId: z.enum(AIVO_MODEL_FAMILY),
    modelVersion: id,
    evaluatedAt: rfc3339,
    dataOrigin: z.enum(EVALUATION_DATA_ORIGINS),
    datasetManifestIds: z.array(id).min(1),
  })
  .strict();

export const modelDeploymentBindingSchema = z
  .object({
    deploymentId: id,
    modelId: z.enum(AIVO_MODEL_FAMILY),
    modelVersion: id,
    artifactDigest: z.string().regex(/^sha256:[0-9a-f]{64}$/, "must be a sha256:… digest"),
    stage: z.enum(DEPLOYMENT_STAGES),
    scorecard: modelScorecardRefSchema,
    gatewayRoute: z.string().min(1),
    activatedAt: rfc3339,
    rollbackDeploymentId: id.optional(),
  })
  .strict()
  /* The scorecard must describe the model it justifies. */
  .refine((b) => b.scorecard.modelId === b.modelId && b.scorecard.modelVersion === b.modelVersion, {
    message: "scorecard must reference the same modelId and modelVersion",
  })
  /* Synthetic data proves engineering behavior only (invariant 19). */
  .refine(
    (b) =>
      !["canary", "production"].includes(b.stage) || b.scorecard.dataOrigin === "real",
    { message: "canary/production bindings require a real-data scorecard" },
  )
  /* A deployment that cannot be rolled back may not carry traffic. */
  .refine(
    (b) =>
      !["canary", "production"].includes(b.stage) || b.rollbackDeploymentId !== undefined,
    { message: "canary/production bindings must name a rollback deployment" },
  );

/* --------------------------- Model program ----------------------------- */

const sha256Digest = z.string().regex(/^sha256:[0-9a-f]{64}$/, "must be a sha256:… digest");

export const trainingSourceRecordSchema = z
  .object({
    sourceKey: z.string().regex(/^[a-z0-9][a-z0-9._:-]{2,63}$/, "must be a stable machine key"),
    sourceClass: z.enum(TRAINING_SOURCE_CLASSES),
    title: z.string().min(1),
    rightsHolder: z.string().min(1),
    licenseIdentifier: z.string().min(1),
    licenseSnapshot: z.record(z.string(), z.unknown()),
    agreementReference: z.string().min(1).optional(),
    tombstoned: z.boolean(),
  })
  .strict();

export const trainingDatasetManifestRecordSchema = z
  .object({
    manifestId: id,
    datasetName: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,63}$/, "must be a stable dataset name"),
    version: z.number().int().min(1),
    manifestDigest: sha256Digest,
    dataOrigin: z.enum(EVALUATION_DATA_ORIGINS),
    status: z.enum(TRAINING_MANIFEST_STATUSES),
    containsRevokedSource: z.boolean(),
  })
  .strict();

export const trainingCampaignRecordSchema = z
  .object({
    campaignId: id,
    campaignName: z.string().regex(/^[a-z0-9][a-z0-9._-]{2,63}$/, "must be a stable campaign name"),
    /* A RESERVED family id is not buildable — the enum is the gate. */
    familyMember: z.enum(PLANNED_MODEL_FAMILY_MEMBERS),
    modelVersion: id,
    track: z.enum(TRAINING_CAMPAIGN_TRACKS),
    status: z.enum(TRAINING_CAMPAIGN_STATES),
    configDigest: sha256Digest,
    evalSuiteVersion: z.string().min(1),
    codeSha: z.string().regex(/^[0-9a-f]{40}$/, "must be a full git commit SHA"),
    baseModelRef: z.string().min(1).optional(),
  })
  .strict()
  /* Track A is DEFINED by an approved base; Track B by the absence of one. */
  .refine((c) => (c.track === "track-a") === (c.baseModelRef !== undefined), {
    message: "track-a requires baseModelRef; track-b forbids it",
  });

/* ------------------------- Tutor capability pack ----------------------- */

export const tutorCapabilitySchema = z
  .object({
    capabilityId: id,
    kind: z.enum(TUTOR_CAPABILITY_KINDS),
    subjectId: subjectIdSchema,
    gradeBands: z.array(gradeBandSchema).min(1),
    supportedResponseModes: z.array(responseModeSchema).min(1),
    locales: z.array(z.string().min(2)),
    readiness: capabilityReadinessSchema,
  })
  .strict();

export const tutorCapabilityPackSchema = z
  .object({
    tutorKey: tutorKeySchema,
    subjects: z.array(subjectIdSchema).min(1),
    packVersion: id,
    /* Any V1.x — packs authored before an additive minor bump keep validating. */
    contractVersion: z.string().regex(/^1\.\d+\.\d+$/),
    capabilities: z.array(tutorCapabilitySchema),
    publishedAt: rfc3339,
  })
  .strict()
  /* The pack's subjects must be exactly the canonical mapping. */
  .refine(
    (p) => {
      const canonical = TUTOR_SUBJECTS[p.tutorKey];
      return (
        p.subjects.length === canonical.length &&
        canonical.every((s) => p.subjects.includes(s))
      );
    },
    { message: "subjects must equal the canonical TUTOR_SUBJECTS mapping" },
  )
  /* Every capability's subject must belong to this tutor. */
  .refine((p) => p.capabilities.every((c) => p.subjects.includes(c.subjectId)), {
    message: "every capability subject must belong to the pack's tutor",
  });

/* ------------------------------ Envelopes ------------------------------ */

export const apiErrorEnvelopeSchema = z
  .object({
    error: z
      .object({
        code: z.enum(API_ERROR_CODES),
        message: z.string().min(1),
        correlationId: id.optional(),
        retryable: z.boolean(),
        details: z.record(z.string(), z.unknown()).optional(),
      })
      .strict(),
  })
  .strict();

const nonReadyStates = READINESS_STATES.filter((s) => s !== "ready") as [
  Exclude<(typeof READINESS_STATES)[number], "ready">,
  ...Exclude<(typeof READINESS_STATES)[number], "ready">[],
];

export const unavailableStateEnvelopeSchema = z
  .object({
    unavailable: z
      .object({
        state: z.enum(nonReadyStates),
        capabilityId: id,
        reasonCodes: z.array(reasonCode).min(1),
        since: rfc3339.optional(),
        retryAfterSeconds: z.number().int().min(0).optional(),
        fallback: z.enum(FALLBACK_KINDS),
      })
      .strict(),
  })
  .strict();

/* ------------------------------- Privacy ------------------------------- */

export const dataPurposeSchema = z.enum(DATA_PURPOSES);

export const purposeGrantSchema = z
  .object({
    purpose: dataPurposeSchema,
    effectiveFrom: rfc3339,
    effectiveUntil: rfc3339.optional(),
    lawfulBasis: z.string().min(1).optional(),
    jurisdiction: z.string().min(2).optional(),
  })
  .strict()
  .refine((g) => g.effectiveUntil === undefined || g.effectiveUntil > g.effectiveFrom, {
    message: "effectiveUntil must be after effectiveFrom",
  });

/* ----------------------------- Tutor agent ----------------------------- */

const tutorAgentActionKindSchema = z.enum(TUTOR_AGENT_ACTION_KINDS);
const tutorAgentToolIdSchema = z.enum(TUTOR_AGENT_TOOL_IDS);
const tutorAgentFunctioningLevelSchema = z.enum(TUTOR_AGENT_FUNCTIONING_LEVELS);
const tutorAgentGradeBandSchema = z.enum(TUTOR_AGENT_GRADE_BANDS);
const tutorAgentServingModeSchema = z.enum(TUTOR_AGENT_SERVING_MODES);
const tutorAgentVerdictSchema = z.enum(TUTOR_AGENT_VERDICTS);
const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "must be semver");

/** Keys that must never appear inside de-identified minimized state. */
const identifierKeyRe =
  /(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn|dob|date_of_birth)$/i;

const tutorAgentAdapterBindingSchema = z
  .object({
    adapterId: id,
    /* Learner- or tenant-scoped adapters are unrepresentable. */
    scope: z.literal("tutor-domain"),
    artifactDigest: sha256Digest,
    trainingReceiptId: id,
    scorecardId: id,
    deploymentStage: z.enum(DEPLOYMENT_STAGES),
  })
  .strict();

export const tutorAgentProfileSchema = z
  .object({
    tutorKey: tutorKeySchema,
    profileVersion: semver,
    personaVersion: id,
    subjects: z.array(subjectIdSchema).min(1),
    domainScope: z.string().min(1),
    gradeBands: z.array(tutorAgentGradeBandSchema).min(1),
    functioningLevels: z.array(tutorAgentFunctioningLevelSchema).min(1),
    capabilityPackVersion: id,
    actionPolicyVersion: id,
    /* Zod 3 record-with-enum-keys validates present keys only (partial). */
    actionPolicy: z.record(
      tutorAgentFunctioningLevelSchema,
      z.array(tutorAgentActionKindSchema).min(1),
    ),
    toolsetVersion: id,
    allowedTools: z.array(tutorAgentToolIdSchema).min(1),
    domainTools: z.array(tutorAgentToolIdSchema).min(1),
    memoryPolicyVersion: id,
    memoryPolicy: z
      .object({ canRemember: z.boolean(), kinds: z.array(z.string().min(1)) })
      .strict(),
    promptVersion: id,
    curriculumRetrievalPolicyId: id,
    adaptiveStateInputPolicyId: id,
    safetyPolicyVersion: id,
    modelFamilyBinding: z.enum(AIVO_MODEL_FAMILY),
    domainAdapterBinding: tutorAgentAdapterBindingSchema.optional(),
    trainingDatasetManifestIds: z.array(id),
    evaluationSuiteVersion: id,
    scorecardRef: id.optional(),
    deploymentStage: z.enum(DEPLOYMENT_STAGES),
    rolloutPercent: z.number().min(0).max(100),
    readinessState: z.enum(TUTOR_AGENT_READINESS_STATES),
    reasonCodes: z.array(reasonCode),
    retirementState: z.enum(TUTOR_AGENT_PROFILE_RETIREMENT_STATES),
  })
  .strict()
  /* The profile's subjects must be exactly the canonical mapping. */
  .refine(
    (p) => {
      const canonical = TUTOR_SUBJECTS[p.tutorKey];
      return (
        p.subjects.length === canonical.length &&
        canonical.every((s) => p.subjects.includes(s))
      );
    },
    { message: "subjects must equal the canonical TUTOR_SUBJECTS mapping" },
  )
  /* Every declared functioning level needs an action-policy entry. */
  .refine((p) => p.functioningLevels.every((l) => (p.actionPolicy[l] ?? []).length > 0), {
    message: "every declared functioning level needs an action policy entry",
  })
  /* Free-text say is forbidden at LOW_VERBAL and below. */
  .refine(
    (p) =>
      TUTOR_AGENT_NO_SAY_LEVELS.every(
        (l) => !(p.actionPolicy[l] ?? []).includes("say"),
      ),
    { message: "free-text say is forbidden at LOW_VERBAL and below" },
  )
  /* Domain tools must be a subset of allowed tools. */
  .refine((p) => p.domainTools.every((t) => p.allowedTools.includes(t)), {
    message: "domainTools must be a subset of allowedTools",
  })
  /* Memory policy consistency (both directions). */
  .refine(
    (p) =>
      (p.memoryPolicy.canRemember || p.memoryPolicy.kinds.length === 0) &&
      (!p.memoryPolicy.canRemember || p.allowedTools.includes("remember")),
    { message: "memory policy is inconsistent with kinds/allowedTools" },
  );

export const tutorAgentTurnEnvelopeSchema = z
  .object({
    tenantId: id,
    learnerId: id,
    tutorKey: tutorKeySchema,
    tutorProfileVersion: semver,
    sessionId: id,
    lessonRunId: id.optional(),
    objectiveId: id.optional(),
    skillId: id.optional(),
    brainRevisionId: id.optional(),
    governedProfileRevisionId: id.optional(),
    observedStateVersion: z.number().int().min(0).optional(),
    curriculumVersion: id.optional(),
    curriculumAssignmentId: id.optional(),
    curriculumUnitId: id.optional(),
    curriculumObjectiveId: id.optional(),
    accessPlanVersion: id.optional(),
    functioningLevel: tutorAgentFunctioningLevelSchema,
    policyVersion: id,
    promptVersion: id,
    modelFamily: z.enum(AIVO_MODEL_FAMILY),
    modelVersion: id.optional(),
    deploymentId: id.optional(),
    modelArtifactDigest: sha256Digest.optional(),
    servingMode: tutorAgentServingModeSchema,
    fallbackReason: z.string().min(1).optional(),
    correlationId: id,
    causationId: id.optional(),
    evidenceIds: z.array(id),
    outcomeId: id.optional(),
    seq: z.number().int().min(1),
    decidedAt: rfc3339,
  })
  .strict()
  /* A self-hosted claim requires the served artifact digest. */
  .refine((e) => e.servingMode !== "aivo_self_hosted" || e.modelArtifactDigest !== undefined, {
    message: "aivo_self_hosted requires modelArtifactDigest",
  })
  /* Every fallback carries its reason. */
  .refine((e) => e.servingMode === "aivo_self_hosted" || e.fallbackReason !== undefined, {
    message: "non-self-hosted serving modes require fallbackReason",
  });

export const tutorAgentObservationSchema = z
  .object({
    beatIndex: z.number().int().min(0),
    totalBeats: z.number().int().min(1),
    beatKind: z.enum(["guided", "check"]),
    beatKinds: z.array(z.string().min(1)),
    prompt: z.string(),
    learnerResponse: z.string(),
    isCorrect: z.boolean(),
    expectedAnswer: z.string().optional(),
    attemptsOnBeat: z.number().int().min(0).optional(),
    hintsUsed: z.number().int().min(0).optional(),
    scaffoldsUsed: z.number().int().min(0).optional(),
    recentMissStreak: z.number().int().min(0).optional(),
    secondsOnBeat: z.number().min(0).optional(),
    skillId: id.optional(),
    frustrationEvent: z.boolean().optional(),
  })
  .strict()
  .refine((o) => o.beatIndex < o.totalBeats, {
    message: "beatIndex must be inside totalBeats",
  });

export const tutorAgentActionCandidateSchema = z
  .object({
    kind: tutorAgentActionKindSchema,
    allowed: z.boolean(),
    reasonCodes: z.array(reasonCode),
  })
  .strict();

export const tutorAgentToolCallSchema = z
  .object({
    callId: id,
    toolId: tutorAgentToolIdSchema,
    arguments: z.record(z.string(), z.unknown()),
    requestedAt: rfc3339,
  })
  .strict();

export const tutorAgentToolResultSchema = z
  .object({
    callId: id,
    toolId: tutorAgentToolIdSchema,
    ok: z.boolean(),
    error: z.string().min(1).optional(),
    resultDigest: sha256Hex,
    result: z.record(z.string(), z.unknown()).optional(),
    latencyMs: z.number().int().min(0),
  })
  .strict()
  /* An honest failure names its reason; a success never carries one. */
  .refine((r) => r.ok === (r.error === undefined), {
    message: "error must be present exactly when ok is false",
  });

export const tutorAgentDecisionSchema = z
  .object({
    decisionId: id,
    envelope: tutorAgentTurnEnvelopeSchema,
    observationDigest: z.string().min(1),
    candidates: z.array(tutorAgentActionCandidateSchema),
    decisionClass: z.enum(TUTOR_AGENT_DECISION_CLASSES),
    selectedAction: z
      .object({ kind: tutorAgentActionKindSchema })
      .catchall(z.unknown())
      .nullable(),
    reasonCodes: z.array(reasonCode),
    toolCalls: z.array(tutorAgentToolCallSchema),
    toolResults: z.array(tutorAgentToolResultSchema),
    policyVerdict: tutorAgentVerdictSchema,
    guardVerdict: tutorAgentVerdictSchema,
    safetyVerdict: tutorAgentVerdictSchema,
    latencyMs: z.number().int().min(0),
  })
  .strict()
  /* Only an accepted decision carries an action. */
  .refine((d) => (d.decisionClass === "accepted") === (d.selectedAction !== null), {
    message: "selectedAction must be present exactly when decisionClass is accepted",
  });

export const tutorAgentOutcomeSchema = z
  .object({
    outcomeId: id,
    decisionId: id,
    tenantId: id,
    learnerId: id,
    observedAt: rfc3339,
    outcomeKind: z.enum(TUTOR_AGENT_OUTCOME_KINDS),
    evidenceChannel: evidenceChannelSchema,
    evidenceIds: z.array(id),
    masteryMovement: z
      .object({ skillId: id, before: unitInterval, after: unitInterval })
      .strict()
      .optional(),
    goalProgressMovement: z
      .object({ goalId: id, delta: z.number().min(-1).max(1) })
      .strict()
      .optional(),
    sessionCompleted: z.boolean().optional(),
    fallbackReason: z.string().min(1).optional(),
    latencyMs: z.number().int().min(0).optional(),
    costUsd: z.number().min(0).optional(),
    humanFlag: z.object({ flaggedBy: id, reasonCode: reasonCode }).strict().optional(),
    recommendationResolution: z.enum(["approved", "denied", "pending", "expired"]).optional(),
  })
  .strict();

export const tutorAgentTrajectorySchema = z
  .object({
    trajectoryId: id,
    tenantId: id,
    learnerId: id,
    sessionId: id,
    tutorKey: tutorKeySchema,
    tutorProfileVersion: semver,
    decisionIds: z.array(id),
    outcomeIds: z.array(id),
    pins: partialVersionPinsSchema.optional(),
    startedAt: rfc3339,
    closedAt: rfc3339.optional(),
  })
  .strict();

export const tutorAgentTrainingExampleSchema = z
  .object({
    exampleId: id,
    tutorKey: tutorKeySchema,
    tutorProfileVersion: semver,
    subjectId: subjectIdSchema,
    gradeBand: tutorAgentGradeBandSchema,
    functioningLevel: tutorAgentFunctioningLevelSchema,
    actionPolicyVersion: id,
    allowedTools: z.array(tutorAgentToolIdSchema),
    minimizedState: z.record(z.string(), z.unknown()),
    curriculumObjectiveId: id.optional(),
    skillId: id.optional(),
    observation: tutorAgentObservationSchema,
    candidates: z.array(tutorAgentActionCandidateSchema),
    selectedAction: z
      .object({ kind: tutorAgentActionKindSchema })
      .catchall(z.unknown())
      .optional(),
    toolCall: z
      .object({
        toolId: tutorAgentToolIdSchema,
        arguments: z.record(z.string(), z.unknown()),
      })
      .strict()
      .optional(),
    reasonCodes: z.array(reasonCode),
    toolResult: z.record(z.string(), z.unknown()).optional(),
    safetyVerdict: tutorAgentVerdictSchema,
    policyVerdict: tutorAgentVerdictSchema,
    measuredOutcome: z
      .object({
        outcomeKind: z.enum(TUTOR_AGENT_OUTCOME_KINDS),
        rewardValue: z.number().min(-1).max(1).optional(),
      })
      .strict()
      .optional(),
    provenance: z
      .object({
        source: z.enum(TUTOR_AGENT_EXAMPLE_SOURCES),
        sourceKey: z.string().min(1),
        manifestId: id.optional(),
      })
      .strict(),
    reviewerState: z.enum(TUTOR_AGENT_EXAMPLE_REVIEW_STATES),
  })
  .strict()
  /* Exactly one supervision target. */
  .refine((e) => (e.selectedAction !== undefined) !== (e.toolCall !== undefined), {
    message: "exactly one of selectedAction / toolCall must be present",
  })
  /* De-identified by shape: no identifier-shaped keys in minimizedState. */
  .refine((e) => Object.keys(e.minimizedState).every((k) => !identifierKeyRe.test(k)), {
    message: "minimizedState must not contain identifier-shaped keys",
  });

export const tutorAgentScorecardSchema = z
  .object({
    scorecardId: id,
    tutorKey: tutorKeySchema,
    tutorProfileVersion: semver,
    modelArtifactDigest: sha256Digest.optional(),
    adapterArtifactDigest: sha256Digest.optional(),
    toolsetVersion: id,
    actionPolicyVersion: id,
    promptVersions: z.record(z.string(), z.string().min(1)),
    trainingDatasetManifestIds: z.array(id),
    evalCorpusSha256: sha256Hex,
    aiSvcImageDigest: sha256Digest.optional(),
    tutorSvcImageDigest: sha256Digest.optional(),
    clientContractVersion: z.string().min(1).optional(),
    gitSha: z.string().regex(/^[0-9a-f]{40}$/).optional(),
    status: z.enum(["passed", "failed"]),
    hardFailCodes: z.array(z.enum(TUTOR_AGENT_HARD_FAIL_CODES)),
    metrics: z.record(z.string(), unitInterval),
    scenariosRun: z.number().int().min(1),
    createdAt: rfc3339,
  })
  .strict()
  /* Any hard failure fails the tutor — a passed card cannot carry one. */
  .refine((s) => s.status === "failed" || s.hardFailCodes.length === 0, {
    message: "a passed scorecard cannot carry hard-fail codes",
  });

export const tutorAgentReadinessSchema = z
  .object({
    tutorKey: tutorKeySchema,
    tutorProfileVersion: semver,
    readinessState: z.enum(TUTOR_AGENT_READINESS_STATES),
    deploymentStage: z.enum(DEPLOYMENT_STAGES),
    rolloutPercent: z.number().min(0).max(100),
    paused: z.boolean(),
    killSwitchEngaged: z.boolean(),
    reasonCodes: z.array(reasonCode),
    computedAt: rfc3339,
  })
  .strict();

/* --------------------------- Explanations ------------------------------ */

import {
  EVIDENCE_FRESHNESS,
  EXPLANATION_CONFIDENCE_LABELS,
  EXPLANATION_DECISION_TYPES,
  EXPLANATION_REASON_CODES,
} from "./explanation.js";

/**
 * Adaptation explanation (V1.3): the one shared shape behind every "why"
 * surface. Reason codes are the CLOSED 12-code library — unlike the legacy
 * free-string `reasonCode` fields, an unknown code fails validation here.
 * Fallback honesty is structural: session_fallback / SERVICE_FALLBACK
 * without a fallbackReason is invalid.
 */
export const adaptationExplanationSchema = z
  .object({
    decisionId: id,
    learnerId: id,
    sessionId: id.nullable(),
    decisionType: z.enum(EXPLANATION_DECISION_TYPES),
    reasonCodes: z.array(z.enum(EXPLANATION_REASON_CODES)).min(1),
    learnerSafeExplanation: z.string().min(1),
    adultExplanation: z.string().min(1),
    evidenceRefs: z.array(z.string().min(1)),
    evidenceChannels: z.array(evidenceChannelSchema),
    curriculumTarget: z.string().min(1).nullable(),
    accessPlan: z.string().min(1).nullable(),
    masteryOutcome: z.string().min(1).nullable(),
    confidence: z.enum(EXPLANATION_CONFIDENCE_LABELS),
    uncertainty: z.string().min(1).nullable(),
    freshness: z.enum(EVIDENCE_FRESHNESS),
    profileRevision: z.string().min(1).nullable(),
    curriculumVersion: z.string().min(1).nullable(),
    modelVersion: z.string().min(1).nullable(),
    fallbackReason: z.string().min(1).nullable(),
    createdAt: rfc3339,
  })
  .strict()
  .superRefine((e, ctx) => {
    const isFallback = e.decisionType === "session_fallback" || e.reasonCodes.includes("SERVICE_FALLBACK");
    if (isFallback && e.fallbackReason === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "fallback decisions must state fallbackReason honestly" });
    }
    if (e.confidence !== "high_confidence" && e.uncertainty === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "non-high confidence requires an uncertainty statement" });
    }
  });

/* ----------------- Resolved instructional target (V1.4) ----------------- */

/**
 * The canonical instructional-target resolution (V1.4). Structural honesty
 * rules are encoded as refinements:
 *  - a `resolved` state must carry an authoritative curriculum source;
 *  - degraded/unavailable states MUST carry a typed degradation whose
 *    retryability matches the closed vocabulary;
 *  - a published claim requires the exact version + assignment pins.
 */
const resolvedObjectiveSchema = z
  .object({
    id: id,
    text: z.string().min(1),
    requirement: z.enum(OBJECTIVE_REQUIREMENTS),
    cognitiveLevel: z.string().min(1).nullable(),
    skillRefs: z.array(z.string().min(1)),
    standardCodes: z.array(z.string().min(1)),
  })
  .strict();

export const resolvedInstructionalTargetSchema = z
  .object({
    schemaVersion: z.literal(RESOLVED_TARGET_SCHEMA_VERSION),
    tenantId: id,
    learnerId: id,
    subject: z.string().min(1),
    resolvedAt: rfc3339,
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    timezone: z.string().min(1),
    resolutionState: z.enum(TARGET_RESOLUTION_STATES),
    deliveryMode: z.enum(TARGET_DELIVERY_MODES),
    schoolingMode: z.enum(SCHOOLING_MODES).nullable(),
    curriculum: z
      .object({
        sourceType: z.enum(CURRICULUM_TARGET_SOURCES),
        sourceId: z.string().min(1).nullable(),
        sourceStatus: z.enum(CURRICULUM_SOURCE_STATUSES),
        authorityType: z.enum(CURRICULUM_AUTHORITY_TYPES).nullable(),
        authorityName: z.string().min(1).nullable(),
        verificationStatus: z.enum(SOURCE_VERIFICATION_STATUSES).nullable(),
        curriculumVersionId: z.string().min(1).nullable(),
        assignmentId: z.string().min(1).nullable(),
        academicYear: z.string().min(1).nullable(),
        termNumber: z.number().int().nullable(),
        gradeTarget: z.string().min(1).nullable(),
        courseCode: z.string().min(1).nullable(),
        courseName: z.string().min(1).nullable(),
        unitId: z.string().min(1).nullable(),
        unitTitle: z.string().min(1).nullable(),
        activeObjectiveIds: z.array(z.string().min(1)),
        objectives: z.array(resolvedObjectiveSchema),
        validatedStandards: z.array(z.string().min(1)),
        effectiveFrom: z.string().min(1).nullable(),
        effectiveTo: z.string().min(1).nullable(),
      })
      .strict(),
    pacing: z
      .object({
        calendarId: z.string().min(1).nullable(),
        calendarScope: z.enum(CALENDAR_SCOPES).nullable(),
        pacingPlanId: z.string().min(1).nullable(),
        pacingWeekId: z.string().min(1).nullable(),
        calendarState: z.enum(CALENDAR_STATES),
        weekStart: z.string().min(1).nullable(),
        weekEnd: z.string().min(1).nullable(),
        breakId: z.string().min(1).nullable(),
        breakKind: z.enum(CALENDAR_BREAK_KINDS).nullable(),
      })
      .strict(),
    externalFocus: z
      .object({
        sourceItemId: id,
        provider: z.enum(EXTERNAL_PROVIDERS),
        courseId: z.string().min(1),
        title: z.string().min(1),
        dueAt: rfc3339.nullable(),
        reviewStatus: z.enum(RUNTIME_ALIGNMENT_STATUSES),
        focusMode: z.enum(EXTERNAL_FOCUS_MODES),
        rationale: z.string().min(1),
        objectiveIds: z.array(z.string().min(1)),
        standardIds: z.array(z.string().min(1)),
      })
      .strict()
      .nullable(),
    holiday: z
      .object({
        holidayPlanId: z.string().min(1).nullable(),
        holidayPlanItemId: z.string().min(1).nullable(),
        mode: z.enum(HOLIDAY_TARGET_MODES),
        priorUnitReview: z.boolean(),
        upcomingUnitPreview: z.boolean(),
        summerBridgeOptIn: z.boolean(),
      })
      .strict()
      .nullable(),
    degradation: z
      .object({
        code: z.enum(TARGET_DEGRADATION_CODES),
        retryable: z.boolean(),
        messageKey: z.string().min(1),
      })
      .strict()
      .nullable(),
    provenance: z
      .object({
        resolverVersion: z.string().min(1),
        sourceVersion: z.string().min(1).nullable(),
        assignmentVersion: z.string().min(1).nullable(),
        externalSyncRunId: z.string().min(1).nullable(),
        resolutionHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
      })
      .strict(),
  })
  .strict()
  .superRefine((t, ctx) => {
    if (t.resolutionState === "resolved" && t.curriculum.sourceType === "grade_level_fallback") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "a resolved state cannot sit on the grade-level fallback — that is degraded",
      });
    }
    if (t.resolutionState !== "resolved" && t.degradation === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "degraded/unavailable resolutions must carry a typed degradation",
      });
    }
    if (t.degradation && t.degradation.retryable !== isRetryableDegradation(t.degradation.code)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "degradation.retryable must match the closed retryability classification",
      });
    }
    if (
      t.curriculum.sourceStatus === "published" &&
      (t.curriculum.curriculumVersionId === null || t.curriculum.assignmentId === null)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "a published claim requires exact curriculumVersionId + assignmentId pins",
      });
    }
    if (t.holiday?.mode === "summer_bridge" && !t.holiday.summerBridgeOptIn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "summer_bridge requires the explicit parent opt-in",
      });
    }
  });

/* ----------------------- WhyLessonDescriptor (V1.4) --------------------- */

export const whyLessonDescriptorSchema = z
  .object({
    goal: z
      .object({
        unitTitle: z.string().min(1).nullable(),
        objectiveText: z.string().min(1).nullable(),
        classLabel: z.string().min(1).nullable(),
        gradeBand: z.string().min(1).nullable(),
      })
      .strict(),
    adaptations: z.array(
      z
        .object({
          kind: z.enum(WHY_LESSON_ADAPTATION_KINDS),
          learnerSafeLabel: z.string().min(1),
        })
        .strict(),
    ),
    goalUnchanged: z.literal(true),
    assignmentContext: z
      .object({
        title: z.string().min(1),
        dueAt: rfc3339.nullable(),
        provider: z.enum(EXTERNAL_PROVIDERS),
        alternateUrl: z.string().min(1).nullable(),
      })
      .strict()
      .optional(),
    holidayContext: z
      .object({
        planDay: z.number().int().min(1),
        planLength: z.number().int().min(1),
        breakName: z.string().min(1),
        approvedByParent: z.literal(true),
      })
      .strict()
      .optional(),
    source: z.string().min(1),
    contextKind: z.enum(WHY_LESSON_CONTEXT_KINDS).optional(),
    checkedAt: rfc3339.optional(),
    degraded: z
      .object({
        reason: z.string().min(1),
        askPath: z.enum(WHY_LESSON_ASK_PATHS),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const texts = [
      d.goal.unitTitle,
      d.goal.objectiveText,
      d.goal.classLabel,
      ...d.adaptations.map((a) => a.learnerSafeLabel),
      d.assignmentContext?.title,
    ].filter((t): t is string => typeof t === "string");
    for (const t of texts) {
      if (!isLearnerSafeText(t)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "descriptor text failed the learner-safe gate (forbidden pattern)",
        });
      }
    }
    if (d.degraded && (d.goal.unitTitle || d.goal.objectiveText)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "a degraded descriptor must not claim a goal (no goal = no claim)",
      });
    }
  });

/* --------------------------- HolidayPlan (V1.4) ------------------------- */

export const holidayPlanSchema = z
  .object({
    id: id,
    learnerId: id,
    breakRef: z
      .object({
        calendarId: id,
        breakId: id,
        name: z.string().min(1),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        timezone: z.string().min(1),
      })
      .strict(),
    status: z.enum(HOLIDAY_PLAN_STATUSES),
    version: z.number().int().min(1),
    preferences: z
      .object({
        availableDays: z.array(z.string().min(1)),
        preferredTimes: z.array(z.enum(HOLIDAY_TIME_WINDOWS)),
        maxMinutesPerDay: z.number().int().min(0),
        restDays: z.array(z.string().min(1)),
        offlineDays: z.array(z.string().min(1)),
        emphasizeSubjects: z.array(z.string().min(1)),
        excludeSubjects: z.array(z.string().min(1)),
        focus: z.enum(HOLIDAY_FOCUS_MODES),
      })
      .strict(),
    days: z.array(
      z
        .object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          kind: z.enum(HOLIDAY_DAY_KINDS),
          activities: z.array(
            z
              .object({
                id: id,
                subject: z.string().min(1),
                tutor: z.string().min(1),
                objectiveId: z.string().min(1).nullable(),
                objectiveText: z.string().min(1),
                activityType: z.enum(HOLIDAY_ACTIVITY_TYPES),
                minutes: z.number().int().min(1),
                whySelected: z.string().min(1),
                adaptationExpected: z.string().min(1),
                optional: z.boolean(),
                status: z.enum(HOLIDAY_ACTIVITY_STATUSES),
                sourceRef: z
                  .object({ kind: z.enum(HOLIDAY_SOURCE_KINDS), label: z.string().min(1) })
                  .strict(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    totals: z
      .object({
        plannedMinutes: z.number().int().min(0),
        activeDays: z.number().int().min(0),
        restDays: z.number().int().min(0),
      })
      .strict(),
    workloadWarning: z.object({ reason: z.string().min(1) }).strict().optional(),
    approval: z
      .object({
        approvedBy: id,
        approvedAt: rfc3339,
        reminderPreference: z.enum(HOLIDAY_REMINDER_PREFERENCES),
      })
      .strict()
      .optional(),
    provenance: z
      .object({
        recommendationInputs: z.array(z.string().min(1)),
        generatedAt: rfc3339,
      })
      .strict(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if ((p.status === "ACTIVE" || p.status === "PAUSED") && !p.approval) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "no plan becomes active without explicit parent approval",
      });
    }
    for (const day of p.days) {
      if (day.kind === "rest" && day.activities.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "rest days are preserved — a rest day carries no activities",
        });
      }
    }
  });

/* ------------------------------ Registry ------------------------------- */

/**
 * Every exported contract schema keyed by its JSON-Schema artifact name.
 * The generator script and the compatibility tests both iterate this map, so
 * adding a contract here is what publishes it.
 */
export const CONTRACT_SCHEMAS = {
  VersionPins: versionPinsSchema,
  BrainIdentity: brainIdentitySchema,
  GovernedProfileRevisionRef: governedProfileRevisionRefSchema,
  ObservedStateCheckpointRef: observedStateCheckpointRefSchema,
  CurriculumNodeRef: curriculumNodeRefSchema,
  ContentArtifactRef: contentArtifactRefSchema,
  CapabilityReadiness: capabilityReadinessSchema,
  AssessmentEvidence: assessmentEvidenceSchema,
  AccessBarrierEvent: accessBarrierEventSchema,
  LearnerSkillState: learnerSkillStateSchema,
  LearnerGoalProgressState: learnerGoalProgressStateSchema,
  LearnerRubricState: learnerRubricStateSchema,
  ActionCandidate: actionCandidateSchema,
  NextBestLearningActionDecision: nextBestLearningActionDecisionSchema,
  AdaptivePolicyOutcome: adaptivePolicyOutcomeSchema,
  AppliedDecisionReceipt: appliedDecisionReceiptSchema,
  ModelScorecardRef: modelScorecardRefSchema,
  ModelDeploymentBinding: modelDeploymentBindingSchema,
  TrainingSourceRecord: trainingSourceRecordSchema,
  TrainingDatasetManifestRecord: trainingDatasetManifestRecordSchema,
  TrainingCampaignRecord: trainingCampaignRecordSchema,
  TutorCapabilityPack: tutorCapabilityPackSchema,
  TutorAgentProfile: tutorAgentProfileSchema,
  TutorAgentTurnEnvelope: tutorAgentTurnEnvelopeSchema,
  TutorAgentObservation: tutorAgentObservationSchema,
  TutorAgentActionCandidate: tutorAgentActionCandidateSchema,
  TutorAgentDecision: tutorAgentDecisionSchema,
  TutorAgentToolCall: tutorAgentToolCallSchema,
  TutorAgentToolResult: tutorAgentToolResultSchema,
  TutorAgentOutcome: tutorAgentOutcomeSchema,
  TutorAgentTrajectory: tutorAgentTrajectorySchema,
  TutorAgentTrainingExample: tutorAgentTrainingExampleSchema,
  TutorAgentScorecard: tutorAgentScorecardSchema,
  TutorAgentReadiness: tutorAgentReadinessSchema,
  PurposeGrant: purposeGrantSchema,
  ApiErrorEnvelope: apiErrorEnvelopeSchema,
  UnavailableStateEnvelope: unavailableStateEnvelopeSchema,
  AdaptationExplanation: adaptationExplanationSchema,
  ResolvedInstructionalTarget: resolvedInstructionalTargetSchema,
  WhyLessonDescriptor: whyLessonDescriptorSchema,
  HolidayPlan: holidayPlanSchema,
} as const;

export type ContractName = keyof typeof CONTRACT_SCHEMAS;
