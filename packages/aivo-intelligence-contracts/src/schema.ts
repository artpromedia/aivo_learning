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
  CAMPAIGN_MANIFEST_ROLES,
  PLANNED_MODEL_FAMILY_MEMBERS,
  TRAINING_CAMPAIGN_STATES,
  TRAINING_CAMPAIGN_TRACKS,
  TRAINING_MANIFEST_STATUSES,
  TRAINING_SOURCE_CLASSES,
} from "./model-program.js";
import {
  ALLOWED_ROUTING_PREDICATE_ATTRIBUTES,
  ARCHITECTURE_FAMILIES,
  ARTIFACT_KINDS,
  ARTIFACT_RETIREMENT_STATES,
  BAKEOFF_HARD_GATES,
  BAKEOFF_STAGES,
  BAKEOFF_STATUSES,
  BASE_MODEL_APPROVAL_STATES,
  BASE_MODEL_DECISIONS,
  BASE_MODEL_PROVIDERS,
  BASE_MODEL_TYPES,
  CAPACITY_PLANES,
  CAPACITY_WARNINGS,
  EVAL_CATEGORY_VERDICTS,
  GPU_PROFILE_IDS,
  HARD_GATE_RESULTS,
  IEP_AGENT_VERDICTS,
  IEP_TASK_CLASSES,
  PRECISION_MODES,
  QUANTIZATION_METHODS,
  ROUTING_POLICY_STATES,
  ROUTING_TASK_CLASSES,
  SECURITY_REVIEW_VERDICTS,
  SERVING_ROUTE_KINDS,
  SHARDING_MODES,
  STAGE_OUTCOMES,
  TERM_STATES,
  TRAINING_RECIPE_IDS,
  TRAINING_STAGE_KINDS,
  WEIGHT_FORMATS,
} from "./educore-production.js";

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

/* ----------------------- EduCore production (1.3.0) -------------------- */

const gitSha = z.string().regex(/^[0-9a-f]{40}$/, "must be a full git commit SHA");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a calendar date (YYYY-MM-DD)");
const evalCategoryVerdictSchema = z.enum(EVAL_CATEGORY_VERDICTS);
const gpuProfileIdSchema = z.enum(GPU_PROFILE_IDS);
const precisionModeSchema = z.enum(PRECISION_MODES);
const architectureFamilySchema = z.enum(ARCHITECTURE_FAMILIES);
const termStateSchema = z.enum(TERM_STATES);

export const baseModelCandidateSchema = z
  .object({
    candidateId: id,
    modelRef: z.string().min(1),
    provider: z.enum(BASE_MODEL_PROVIDERS),
    immutableRevision: z.string().min(1),
    displayName: z.string().min(1),
    architectureFamily: architectureFamilySchema,
    modelType: z.enum(BASE_MODEL_TYPES),
    parameterCountM: z.number().positive(),
    activeParameterCountM: z.number().positive().optional(),
    contextLength: z.number().int().min(1),
    tokenizerRef: z.string().min(1),
    licenseIdentifier: z.string().min(1),
    approvalState: z.enum(BASE_MODEL_APPROVAL_STATES),
    metadataVerified: z.boolean(),
    registeredAt: rfc3339,
  })
  .strict()
  /* A candidate registered from intent alone cannot claim verified metadata. */
  .refine((c) => c.approvalState !== "metadata_unverified" || !c.metadataVerified, {
    message: "metadata_unverified candidates must have metadataVerified=false",
  });

const baseModelSnapshotFileSchema = z
  .object({
    path: z.string().min(1),
    sha256: sha256Hex,
    byteSize: z.number().int().min(0),
  })
  .strict();

export const baseModelSnapshotSchema = z
  .object({
    snapshotId: id,
    candidateId: id,
    immutableRevision: z.string().min(1),
    weightsDigest: sha256Digest,
    tokenizerDigest: sha256Digest,
    configDigest: sha256Digest,
    modelCardDigest: sha256Digest,
    licenseTextDigest: sha256Digest,
    acceptableUsePolicyDigest: sha256Digest.optional(),
    fileManifest: z.array(baseModelSnapshotFileSchema).min(1),
    capturedAt: rfc3339,
    capturedBy: z.string().min(1),
  })
  .strict();

export const baseModelTermsSchema = z
  .object({
    candidateId: id,
    snapshotId: id,
    licenseIdentifier: z.string().min(1),
    licenseTextDigest: sha256Digest,
    commercialUse: termStateSchema,
    derivativeModels: termStateSchema,
    redistribution: termStateSchema,
    modelOutputTraining: termStateSchema,
    attributionRequirements: z.array(z.string().min(1)),
    namingRequirements: z.array(z.string().min(1)),
    geographicRestrictions: z.array(z.string().min(1)),
    fieldOfUseRestrictions: z.array(z.string().min(1)),
    scaleOrRevenueRestrictions: z.array(z.string().min(1)),
    agreementReference: z.string().min(1).optional(),
    reviewedBy: z.string().min(1).optional(),
    reviewedAt: rfc3339.optional(),
  })
  .strict();

export const baseModelApprovalSchema = z
  .object({
    approvalId: id,
    candidateId: id,
    decision: z.enum(BASE_MODEL_DECISIONS),
    decidedBy: z.string().min(1),
    secondApprover: z.string().min(1).optional(),
    decidedAt: rfc3339,
    approvalExpiresOn: isoDate.optional(),
    snapshotWeightsDigestSeen: sha256Digest,
    termsDigestSeen: sha256Digest,
    securityReviewDigestSeen: sha256Digest.optional(),
    compatibilityReportDigestSeen: sha256Digest.optional(),
    evaluationReportDigestSeen: sha256Digest.optional(),
    reason: z.string().min(1),
  })
  .strict()
  /* Two-person rule: approval requires a DISTINCT second human. */
  .refine(
    (a) =>
      a.decision !== "approved" ||
      (a.secondApprover !== undefined && a.secondApprover !== a.decidedBy),
    { message: "approved decisions require a distinct secondApprover" },
  )
  /* An approval that never expires cannot be re-reviewed. */
  .refine((a) => a.decision !== "approved" || a.approvalExpiresOn !== undefined, {
    message: "approved decisions require approvalExpiresOn",
  });

const remoteCodeReviewSchema = z
  .object({
    codeRevision: z.string().min(1),
    vendored: z.boolean(),
    staticReviewRef: z.string().min(1),
    runtimeReviewRef: z.string().min(1),
  })
  .strict();

export const baseModelSecurityReviewSchema = z
  .object({
    reviewId: id,
    candidateId: id,
    snapshotId: id,
    trustRemoteCodeRequired: z.boolean(),
    remoteCodeReview: remoteCodeReviewSchema.optional(),
    weightFormat: z.enum(WEIGHT_FORMATS),
    malwareScanStatus: z.enum(["clean", "findings"]),
    findings: z.array(z.string().min(1)),
    verdict: z.enum(SECURITY_REVIEW_VERDICTS),
    reviewedBy: z.string().min(1),
    reviewedAt: rfc3339,
    reportDigest: sha256Digest,
  })
  .strict()
  /* A remote-code model without a completed code review cannot pass. */
  .refine((r) => !r.trustRemoteCodeRequired || r.remoteCodeReview !== undefined, {
    message: "trustRemoteCodeRequired requires a completed remoteCodeReview",
  });

export const baseModelCompatibilityReportSchema = z
  .object({
    reportId: id,
    candidateId: id,
    snapshotId: id,
    architectureFamily: architectureFamilySchema,
    tokenizerLoads: z.boolean(),
    chatTemplatePresent: z.boolean(),
    specialTokensValid: z.boolean(),
    toolCallFormatValidated: z.boolean(),
    contextLengthVerified: z.boolean(),
    verifiedContextLength: z.number().int().min(1).optional(),
    structuredOutputParses: z.boolean(),
    quantizationCompatible: z.array(z.string().min(1)),
    issues: z.array(z.string().min(1)),
    verdict: z.enum(["pass", "fail"]),
    generatedAt: rfc3339,
    reportDigest: sha256Digest,
  })
  .strict()
  /* A verified context length must be recorded, not merely claimed. */
  .refine((r) => !r.contextLengthVerified || r.verifiedContextLength !== undefined, {
    message: "contextLengthVerified requires verifiedContextLength",
  });

export const modelTrainingRecipeSchema = z
  .object({
    recipeId: z.enum(TRAINING_RECIPE_IDS),
    recipeVersion: z.string().min(1),
    allowedFamilyMembers: z.array(z.enum(AIVO_MODEL_FAMILY)).min(1),
    allowedModelTypes: z.array(z.enum(BASE_MODEL_TYPES)).min(1),
    /* Roles are the closed CAMPAIGN_MANIFEST_ROLES vocabulary — fail closed. */
    requiredDatasetRoles: z.array(z.enum(CAMPAIGN_MANIFEST_ROLES)),
    requiredRights: z.array(z.string().min(1)),
    requiredBaseState: z.enum(BASE_MODEL_APPROVAL_STATES),
    precision: precisionModeSchema,
    optimizer: z.string().min(1),
    sequenceLength: z.number().int().min(1),
    batchSize: z.number().int().min(1),
    gradientAccumulation: z.number().int().min(1),
    checkpointPolicy: z
      .object({
        cadenceSteps: z.number().int().min(1).optional(),
        cadenceMinutes: z.number().int().min(1).optional(),
        retainLast: z.number().int().min(0),
        retainDaysPostCampaign: z.number().int().min(0),
      })
      .strict()
      /* Exactly one cadence dimension is set. */
      .refine((p) => (p.cadenceSteps !== undefined) !== (p.cadenceMinutes !== undefined), {
        message: "exactly one of cadenceSteps / cadenceMinutes must be set",
      }),
    evaluationPolicy: z
      .object({
        suiteVersion: z.string().min(1),
        cadence: z.enum(["per_stage", "final_only"]),
      })
      .strict(),
    outputArtifactKind: z.enum(ARTIFACT_KINDS),
    promotionCeiling: z.enum(DEPLOYMENT_STAGES),
  })
  .strict();

export const gpuExecutionProfileSchema = z
  .object({
    profileId: gpuProfileIdSchema,
    gpuType: z.string().min(1).optional(),
    gpuCount: z.number().int().min(0),
    precision: precisionModeSchema,
    sharding: z.enum(SHARDING_MODES),
    activationCheckpointing: z.boolean(),
    distributedCheckpointing: z.boolean(),
    interconnect: z.string().min(1).optional(),
    reviewRef: z.string().min(1).optional(),
  })
  .strict()
  /* custom-reviewed requires a recorded SRE review reference. */
  .refine((p) => p.profileId !== "custom-reviewed" || p.reviewRef !== undefined, {
    message: "custom-reviewed profiles require reviewRef",
  });

const evaluationCategoryRowSchema = z
  .object({
    category: z.string().min(1),
    verdict: evalCategoryVerdictSchema,
    score: z.number().optional(),
    ciLow: z.number().optional(),
    ciHigh: z.number().optional(),
    sampleCount: z.number().int().min(1).optional(),
  })
  .strict();

export const modelCandidateEvaluationSchema = z
  .object({
    evaluationId: id,
    candidateId: id,
    snapshotId: id,
    mode: z.enum(["zero_shot", "qlora_adapted"]),
    suiteVersion: z.string().min(1),
    corpusDigest: sha256Digest,
    runtimeImageDigest: sha256Digest.optional(),
    gpuProfileId: gpuProfileIdSchema,
    categories: z.array(evaluationCategoryRowSchema).min(1),
    latencyP50Ms: z.number().min(0).optional(),
    latencyP95Ms: z.number().min(0).optional(),
    peakMemoryGb: z.number().min(0).optional(),
    throughputTokensPerSecond: z.number().min(0).optional(),
    costUsd: z.number().min(0).optional(),
    evaluatedAt: rfc3339,
    reportDigest: sha256Digest,
  })
  .strict();

export const candidateBakeOffSchema = z
  .object({
    bakeoffId: id,
    stage: z.enum(BAKEOFF_STAGES),
    status: z.enum(BAKEOFF_STATUSES),
    suiteVersion: z.string().min(1),
    corpusDigest: sha256Digest,
    recipeId: z.enum(TRAINING_RECIPE_IDS),
    recipeVersion: z.string().min(1),
    gpuProfileId: gpuProfileIdSchema,
    candidateIds: z.array(id).min(1),
    hardGateResults: z.array(
      z
        .object({
          candidateId: id,
          gate: z.enum(BAKEOFF_HARD_GATES),
          result: z.enum(HARD_GATE_RESULTS),
          measured: z.string().min(1).optional(),
        })
        .strict(),
    ),
    startedAt: rfc3339.optional(),
    completedAt: rfc3339.optional(),
  })
  .strict()
  /* Gate rows may only name candidates in this bake-off. */
  .refine((b) => b.hardGateResults.every((r) => b.candidateIds.includes(r.candidateId)), {
    message: "every hardGateResults row must name a candidate of this bake-off",
  })
  /* A completed bake-off records when it ran. */
  .refine(
    (b) => b.status !== "completed" || (b.startedAt !== undefined && b.completedAt !== undefined),
    { message: "completed bake-offs require startedAt and completedAt" },
  );

export const candidateComparisonReportSchema = z
  .object({
    reportId: id,
    bakeoffId: id,
    dimensions: z.array(
      z
        .object({
          name: z.string().min(1),
          perCandidate: z
            .array(
              z
                .object({
                  candidateId: id,
                  score: z.number(),
                  ciLow: z.number().optional(),
                  ciHigh: z.number().optional(),
                  sampleCount: z.number().int().min(1),
                })
                .strict(),
            )
            .min(1),
        })
        .strict(),
    ),
    disqualified: z.array(
      z
        .object({
          candidateId: id,
          gate: z.enum(BAKEOFF_HARD_GATES),
          reason: z.string().min(1),
        })
        .strict(),
    ),
    generatedAt: rfc3339,
    reportDigest: sha256Digest,
  })
  .strict()
  /* A disqualified candidate has no dimension scores — no aggregate can hide a gate failure. */
  .refine(
    (r) => {
      const disqualified = new Set(r.disqualified.map((d) => d.candidateId));
      return r.dimensions.every((dim) =>
        dim.perCandidate.every((row) => !disqualified.has(row.candidateId)),
      );
    },
    { message: "a disqualified candidate must not appear in any dimension's perCandidate rows" },
  );

export const modelSelectionDecisionSchema = z
  .object({
    decisionId: id,
    bakeoffId: id,
    comparisonReportDigest: sha256Digest,
    recommendedCandidateId: id.optional(),
    selectedCandidateId: id,
    selectedBy: z.string().min(1),
    secondApprover: z.string().min(1),
    decidedAt: rfc3339,
    rationaleRef: z.string().min(1),
    rejectedCandidates: z.array(
      z.object({ candidateId: id, reason: z.string().min(1) }).strict(),
    ),
  })
  .strict()
  /* Two-person rule: the second approver is a distinct human. */
  .refine((d) => d.secondApprover !== d.selectedBy, {
    message: "secondApprover must be distinct from selectedBy",
  })
  /* A candidate cannot be both selected and rejected. */
  .refine((d) => d.rejectedCandidates.every((r) => r.candidateId !== d.selectedCandidateId), {
    message: "selectedCandidateId must not appear in rejectedCandidates",
  });

export const aivoModelLineageSchema = z
  .object({
    familyMember: z.enum(AIVO_MODEL_FAMILY),
    aivoModelVersion: z.string().min(1),
    baseCandidateId: id,
    baseModelRef: z.string().min(1),
    baseImmutableRevision: z.string().min(1),
    baseWeightsDigest: sha256Digest,
    baseTokenizerDigest: sha256Digest,
    baseConfigDigest: sha256Digest,
    baseModelCardDigest: sha256Digest,
    baseLicenseDigest: sha256Digest,
    trainingCampaignId: id,
    datasetManifestDigests: z.array(sha256Digest).min(1),
    trainingRecipeVersion: z.string().min(1),
    trainingCodeSha: gitSha,
    runtimeImageDigest: sha256Digest,
    artifactDigest: sha256Digest,
    receiptDigest: sha256Digest,
    scorecardDigest: sha256Digest,
  })
  .strict();

export const aivoTrainingStageReceiptSchema = z
  .object({
    receiptId: id,
    campaignId: id,
    stageIndex: z.number().int().min(1),
    stageKind: z.enum(TRAINING_STAGE_KINDS),
    inputArtifactDigest: sha256Digest.optional(),
    outputArtifactDigest: sha256Digest.optional(),
    datasetManifestDigests: z.array(sha256Digest),
    configDigest: sha256Digest,
    codeSha: gitSha,
    gpuProfileId: gpuProfileIdSchema,
    precision: precisionModeSchema,
    tokenCount: z.number().int().min(0),
    stepCount: z.number().int().min(0),
    checkpointDigest: sha256Digest.optional(),
    outcome: z.enum(STAGE_OUTCOMES),
    failureReason: z.string().min(1).optional(),
    startedAt: rfc3339,
    finishedAt: rfc3339,
    receiptDigest: sha256Digest,
    signature: z
      .object({
        algorithm: z.string().min(1),
        keyVersion: z.string().min(1),
        value: z.string().min(1),
        signer: z.string().min(1),
      })
      .strict()
      .optional(),
  })
  .strict()
  /* The output artifact exists exactly when the stage completed. */
  .refine((r) => (r.outcome === "completed") === (r.outputArtifactDigest !== undefined), {
    message: "outputArtifactDigest must be present exactly when outcome is completed",
  })
  /* An honest failure names its reason. */
  .refine((r) => r.outcome !== "failed" || r.failureReason !== undefined, {
    message: "failed stages require failureReason",
  });

export const aivoEduCoreArtifactSchema = z
  .object({
    artifactId: id,
    familyMember: z.enum(AIVO_MODEL_FAMILY),
    modelVersion: z.string().min(1),
    artifactKind: z.enum(ARTIFACT_KINDS),
    artifactDigest: sha256Digest,
    bundleDigest: sha256Digest,
    adapterDigest: sha256Digest.optional(),
    tokenizerDigest: sha256Digest,
    quantization: z
      .object({
        method: z.string().min(1),
        bits: z.number().int().min(1),
        reportDigest: sha256Digest,
      })
      .strict()
      .optional(),
    lineage: aivoModelLineageSchema,
    modelCardDigest: sha256Digest,
    storageUri: z.string().min(1),
    sizeBytes: z.number().int().min(1),
    sbomDigest: sha256Digest.optional(),
    signatureRef: z.string().min(1).optional(),
    registeredAt: rfc3339,
    retirement: z
      .object({
        state: z.enum(ARTIFACT_RETIREMENT_STATES),
        reason: z.string().min(1).optional(),
        at: rfc3339.optional(),
      })
      .strict()
      /* A retirement is a dated event; `at` exists exactly when not active. */
      .refine((r) => (r.state !== "active") === (r.at !== undefined), {
        message: "retirement.at must be present exactly when state is not active",
      }),
  })
  .strict()
  /* Adapter digest exists exactly for base_plus_adapter artifacts. */
  .refine((a) => (a.artifactKind === "base_plus_adapter") === (a.adapterDigest !== undefined), {
    message: "adapterDigest must be present exactly when artifactKind is base_plus_adapter",
  });

export const aivoModelCardSchema = z
  .object({
    cardId: id,
    familyMember: z.enum(AIVO_MODEL_FAMILY),
    modelVersion: z.string().min(1),
    artifactDigest: sha256Digest,
    baseModel: z
      .object({
        modelRef: z.string().min(1),
        immutableRevision: z.string().min(1),
        licenseIdentifier: z.string().min(1),
      })
      .strict(),
    intendedUse: z.string().min(1),
    restrictions: z.array(z.string().min(1)),
    trainingDataSummary: z.string().min(1),
    evaluationSummaryRef: z.string().min(1),
    attributionNotices: z.array(z.string().min(1)),
    authoredBy: z.string().min(1),
    authoredAt: rfc3339,
    cardDigest: sha256Digest,
  })
  .strict();

export const aivoQuantizationReportSchema = z
  .object({
    reportId: id,
    sourceArtifactDigest: sha256Digest,
    quantizedArtifactDigest: sha256Digest,
    method: z.enum(QUANTIZATION_METHODS),
    bits: z.number().int().min(1),
    evalDeltas: z.array(
      z
        .object({
          category: z.string().min(1),
          beforeScore: z.number(),
          afterScore: z.number(),
        })
        .strict(),
    ),
    verdict: z.enum(["pass", "fail"]),
    generatedAt: rfc3339,
    reportDigest: sha256Digest,
  })
  .strict();

/* Exactly the 14 tutor keys — a missing tutor cannot parse (strict object,
 * built from TUTOR_KEYS, so the JSON Schema artifact enforces it too). */
const perTutorVerdictsSchema = z
  .object(
    Object.fromEntries(TUTOR_KEYS.map((key) => [key, evalCategoryVerdictSchema])) as Record<
      (typeof TUTOR_KEYS)[number],
      typeof evalCategoryVerdictSchema
    >,
  )
  .strict();

export const aivoDeploymentQualificationSchema = z
  .object({
    qualificationId: id,
    artifactId: id,
    artifactDigest: sha256Digest,
    scorecardDigest: sha256Digest,
    perTutorVerdicts: perTutorVerdictsSchema,
    iepAgentVerdict: z.enum(IEP_AGENT_VERDICTS),
    hardGateFailures: z.array(z.string().min(1)),
    qualifiedStageCeiling: z.enum(DEPLOYMENT_STAGES),
    decidedBy: z.string().min(1),
    secondApprover: z.string().min(1).optional(),
    decidedAt: rfc3339,
  })
  .strict();

const servingRouteKindSchema = z.enum(SERVING_ROUTE_KINDS);

const modelRoutingRuleSchema = z
  .object({
    taskClass: z.enum(ROUTING_TASK_CLASSES),
    tutorScope: z.array(tutorKeySchema),
    primaryDeploymentRef: id.optional(),
    specialistDeploymentRef: id.optional(),
    fallbackSequence: z.array(servingRouteKindSchema).min(1),
    predicates: z.array(
      z
        .object({
          attribute: z.enum(ALLOWED_ROUTING_PREDICATE_ATTRIBUTES),
          operator: z.enum(["eq", "lte", "gte", "in"]),
          value: z.string().min(1),
        })
        .strict(),
    ),
    latencyBudgetMs: z.number().int().min(1),
    tokenBudget: z.number().int().min(1),
    enabled: z.boolean(),
  })
  .strict()
  /* The chain always terminates deterministically. */
  .refine((r) => r.fallbackSequence[r.fallbackSequence.length - 1] === "deterministic_fallback", {
    message: "fallbackSequence must end in deterministic_fallback",
  })
  /* IEP task classes never route to specialist models. */
  .refine(
    (r) =>
      !(IEP_TASK_CLASSES as readonly string[]).includes(r.taskClass) ||
      r.specialistDeploymentRef === undefined,
    { message: "IEP task classes must not name a specialistDeploymentRef" },
  );

export const modelRoutingPolicySchema = z
  .object({
    policyVersion: z.string().min(1),
    state: z.enum(ROUTING_POLICY_STATES),
    rules: z.array(modelRoutingRuleSchema).min(1),
    draftedBy: z.string().min(1),
    draftedAt: rfc3339,
    appliedBy: z.string().min(1).optional(),
    appliedAt: rfc3339.optional(),
  })
  .strict()
  /* An applied (or superseded) policy records who applied it and when. */
  .refine(
    (p) => p.state === "draft" || (p.appliedBy !== undefined && p.appliedAt !== undefined),
    { message: "applied/superseded policies require appliedBy and appliedAt" },
  );

export const modelRoutingReceiptSchema = z
  .object({
    receiptId: id,
    tutorKey: tutorKeySchema,
    taskClass: z.enum(ROUTING_TASK_CLASSES),
    servingMode: z.union([servingRouteKindSchema, z.literal("unavailable")]),
    familyMember: z.enum(AIVO_MODEL_FAMILY).optional(),
    aivoModelVersion: z.string().min(1).optional(),
    baseModelRef: z.string().min(1).optional(),
    artifactDigest: sha256Digest.optional(),
    deploymentId: id.optional(),
    rolloutCohort: z.string().min(1).optional(),
    fallbackChain: z.array(servingRouteKindSchema),
    fallbackReason: z.string().min(1).optional(),
    policyVersion: z.string().min(1),
    usage: z
      .object({
        promptTokens: z.number().int().min(0),
        completionTokens: z.number().int().min(0),
      })
      .strict(),
    latencyMs: z.number().int().min(0),
    correlationId: id,
    at: rfc3339,
  })
  .strict()
  /* A self-hosted claim requires the served artifact identity. */
  .refine(
    (r) =>
      r.servingMode !== "aivo_self_hosted" ||
      (r.artifactDigest !== undefined &&
        r.deploymentId !== undefined &&
        r.aivoModelVersion !== undefined),
    { message: "aivo_self_hosted requires artifactDigest, deploymentId and aivoModelVersion" },
  )
  /* Every fallback carries its reason. */
  .refine((r) => r.servingMode === "aivo_self_hosted" || r.fallbackReason !== undefined, {
    message: "non-self-hosted serving modes require fallbackReason",
  });

const capacityPoolSchema = z
  .object({
    pool: z.string().min(1),
    gpuType: z.string().min(1).optional(),
    gpuCount: z.number().int().min(0),
    state: z.enum(["ready", "degraded", "unavailable"]),
    queuedJobs: z.number().int().min(0).nullable(),
    utilizationPct: z.number().min(0).max(100).nullable(),
    gpuMemoryUsedPct: z.number().min(0).max(100).nullable(),
    costMonthToDateUsd: z.number().min(0).nullable(),
  })
  .strict();

export const modelCapacitySnapshotSchema = z
  .object({
    snapshotId: id,
    plane: z.enum(CAPACITY_PLANES),
    capturedAt: rfc3339,
    source: z.string().min(1),
    pools: z.array(capacityPoolSchema),
    inference: z
      .object({
        replicas: z.number().int().min(0).nullable(),
        kvCacheUtilizationPct: z.number().min(0).max(100).nullable(),
        queueDepthP95: z.number().min(0).nullable(),
        timeToFirstTokenMs: z.number().min(0).nullable(),
        interTokenLatencyMs: z.number().min(0).nullable(),
        tokensPerSecond: z.number().min(0).nullable(),
        concurrentRequests: z.number().int().min(0).nullable(),
        fallbackRatePct: z.number().min(0).max(100).nullable(),
        costPer1kTokensSelfHostedUsd: z.number().min(0).nullable(),
        costPer1kTokensHostedUsd: z.number().min(0).nullable(),
      })
      .strict()
      .optional(),
    warnings: z.array(z.enum(CAPACITY_WARNINGS)),
  })
  .strict();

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
  BaseModelCandidate: baseModelCandidateSchema,
  BaseModelSnapshot: baseModelSnapshotSchema,
  BaseModelTerms: baseModelTermsSchema,
  BaseModelApproval: baseModelApprovalSchema,
  BaseModelSecurityReview: baseModelSecurityReviewSchema,
  BaseModelCompatibilityReport: baseModelCompatibilityReportSchema,
  ModelTrainingRecipe: modelTrainingRecipeSchema,
  GpuExecutionProfile: gpuExecutionProfileSchema,
  ModelCandidateEvaluation: modelCandidateEvaluationSchema,
  CandidateBakeOff: candidateBakeOffSchema,
  CandidateComparisonReport: candidateComparisonReportSchema,
  ModelSelectionDecision: modelSelectionDecisionSchema,
  AivoModelLineage: aivoModelLineageSchema,
  AivoTrainingStageReceipt: aivoTrainingStageReceiptSchema,
  AivoEduCoreArtifact: aivoEduCoreArtifactSchema,
  AivoModelCard: aivoModelCardSchema,
  AivoQuantizationReport: aivoQuantizationReportSchema,
  AivoDeploymentQualification: aivoDeploymentQualificationSchema,
  ModelRoutingPolicy: modelRoutingPolicySchema,
  ModelRoutingReceipt: modelRoutingReceiptSchema,
  ModelCapacitySnapshot: modelCapacitySnapshotSchema,
} as const;

export type ContractName = keyof typeof CONTRACT_SCHEMAS;
