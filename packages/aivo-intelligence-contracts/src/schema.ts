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
  GRADE_LEVELS,
  READINESS_STATES,
  RESPONSE_MODES,
  SUBJECT_IDS,
  SURFACES,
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

/* ------------------- Learner interaction evidence (V1.4) ---------------- */

import {
  INTERACTION_RESPONSE_OUTCOMES,
  LATENCY_MS_BUCKETS,
  MULTIMODAL_EVIDENCE_TYPES,
} from "./interaction.js";
import { RETENTION_STATUSES } from "./memory.js";
import { MISCONCEPTION_HYPOTHESIS_STATUSES } from "./misconception.js";
import {
  BILINGUAL_SCAFFOLD_POLICIES,
  LANGUAGE_CAPABILITY_STATES,
} from "./language-context.js";
import {
  GROUNDING_ORIGINS,
  GROUNDING_VALIDATOR_VERDICTS,
  RIGHTS_POSTURES,
} from "./grounding.js";
import { validateLearnerSafeExplanation } from "./explanation.js";

export const standardRefSchema = z
  .object({ framework: id, code: id })
  .strict();

const interactionSupportSchema = z
  .object({
    supported: z.boolean(),
    supportLevel: z.number().int().min(0).nullable(),
    promptLevel: z.number().int().min(0).nullable(),
    hintsUsed: z.number().int().min(0).nullable(),
    scaffoldIds: z.array(id),
  })
  .strict();

/**
 * Privacy by shape: only counts, coarse closed buckets and booleans are
 * representable — with `.strict()`, raw keystroke/deleted-text fields cannot
 * be smuggled in and exact latencies cannot be expressed at all.
 */
const interactionBehaviorSchema = z
  .object({
    activeResponseMsBucket: z.enum(LATENCY_MS_BUCKETS).nullable(),
    timeToFirstActionMsBucket: z.enum(LATENCY_MS_BUCKETS).nullable(),
    revisionCount: z.number().int().min(0).nullable(),
    deletionCount: z.number().int().min(0).nullable(),
    pauseCount: z.number().int().min(0).nullable(),
    modalityChanged: z.boolean().nullable(),
  })
  .strict();

const interactionAccessBarrierSchema = z
  .object({
    present: z.boolean(),
    kind: z.enum(ACCESS_BARRIER_KINDS).nullable(),
  })
  .strict()
  .refine((b) => b.present || b.kind === null, {
    message: "a barrier kind requires present=true",
  });

const multimodalEvidenceRefSchema = z
  .object({
    type: z.enum(MULTIMODAL_EVIDENCE_TYPES),
    evidenceId: id,
    confidence: unitInterval.nullable(),
  })
  .strict();

const interactionProvenanceSchema = z
  .object({
    profileRevisionId: id.nullable(),
    brainStateId: id.nullable(),
    brainVersion: z.number().int().min(0).nullable(),
    observedStateVersion: z.number().int().min(0).nullable(),
    plannerVersion: id.nullable(),
    policyVersion: id.nullable(),
    modelDeploymentId: id.nullable(),
    promptVersion: id.nullable(),
    contentHash: sha256Digest.nullable(),
  })
  .strict();

export const learnerInteractionEventV2Schema = z
  .object({
    eventId: id,
    eventVersion: z.literal(2),
    tenantId: id,
    learnerId: id,
    sessionId: id.nullable(),
    sourceSurface: z.enum(SURFACES),
    sourceService: id,
    occurredAt: rfc3339,
    receivedAt: rfc3339,
    subjectId: subjectIdSchema.nullable(),
    skillId: id.nullable(),
    standardRefs: z.array(standardRefSchema),
    curriculumVersionId: id.nullable(),
    itemOrStepId: id.nullable(),
    responseOutcome: z.enum(INTERACTION_RESPONSE_OUTCOMES),
    responseMode: responseModeSchema.nullable(),
    support: interactionSupportSchema,
    behavior: interactionBehaviorSchema,
    accessBarrier: interactionAccessBarrierSchema,
    multimodalEvidenceRefs: z.array(multimodalEvidenceRefSchema),
    provenance: interactionProvenanceSchema,
    idempotencyKey: id,
    correlationId: id.nullable(),
    causationId: id.nullable(),
  })
  .strict()
  /* Supported success can never masquerade as independent success. */
  .refine(
    (e) => e.responseOutcome !== "correct-independent" || !e.support.supported,
    { message: "correct-independent requires support.supported=false" },
  )
  .refine(
    (e) => e.responseOutcome !== "correct-supported" || e.support.supported,
    { message: "correct-supported requires support.supported=true" },
  )
  /* A barrier outcome must actually carry the barrier. */
  .refine(
    (e) => e.responseOutcome !== "access-barrier" || e.accessBarrier.present,
    { message: "access-barrier outcome requires accessBarrier.present=true" },
  );

/* --------------------- Skill memory / retention (V1.4) ------------------ */

const retentionEstimateSchema = z
  .object({
    horizonDays: z.number().int().min(1),
    probability: unitInterval,
  })
  .strict();

export const learnerSkillMemoryStateSchema = z
  .object({
    tenantId: id,
    learnerId: id,
    subjectId: subjectIdSchema,
    skillId: id,
    pMastery: unitInterval,
    pCorrectNext: unitInterval.nullable(),
    pRetention: retentionEstimateSchema.nullable(),
    uncertainty: z.number().min(0).nullable(),
    memoryStabilityDays: z.number().min(0).nullable(),
    forgettingRate: z.number().min(0).nullable(),
    retentionStatus: z.enum(RETENTION_STATUSES),
    lastIndependentRetrievalAt: rfc3339.nullable(),
    lastSupportedRetrievalAt: rfc3339.nullable(),
    lastDelayedProbeAt: rfc3339.nullable(),
    nextReviewAt: rfc3339.nullable(),
    reviewPriority: unitInterval.nullable(),
    independentObs: z.number().int().min(0),
    supportedObs: z.number().int().min(0),
    barrierCount: z.number().int().min(0),
    modelVersion: id,
    calibrationVersion: id.nullable(),
    policyVersion: id,
    observedStateVersion: z.number().int().min(0),
    computedAt: rfc3339,
  })
  .strict()
  /* Only delayed independent retrieval can produce `retained`. */
  .refine(
    (s) =>
      s.retentionStatus !== "retained" ||
      (s.lastDelayedProbeAt !== null && s.lastIndependentRetrievalAt !== null),
    { message: "retained requires a delayed probe and independent retrieval on record" },
  )
  .refine((s) => s.retentionStatus !== "scheduled" || s.nextReviewAt !== null, {
    message: "scheduled requires nextReviewAt",
  })
  /* Honest nulls: no defensible estimate means no estimate. */
  .refine(
    (s) => s.retentionStatus !== "insufficient-evidence" || s.pRetention === null,
    { message: "insufficient-evidence cannot carry a retention estimate" },
  );

/* ---------------------- Misconception lifecycle (V1.4) ------------------- */

export const learnerMisconceptionHypothesisSchema = z
  .object({
    hypothesisId: id,
    tenantId: id,
    learnerId: id,
    subjectId: subjectIdSchema,
    skillId: id,
    standardRefs: z.array(standardRefSchema),
    misconceptionId: id,
    status: z.enum(MISCONCEPTION_HYPOTHESIS_STATUSES),
    confidence: unitInterval,
    calibrationVersion: id.nullable(),
    supportingEvidenceIds: z.array(id),
    contradictingEvidenceIds: z.array(id),
    firstObservedAt: rfc3339,
    lastObservedAt: rfc3339,
    detectorVersions: z.array(id),
    reasonCodes: z.array(reasonCode),
    remediationRecipeId: id.nullable(),
    remediationVersion: id.nullable(),
    verificationDueAt: rfc3339.nullable(),
    resolutionEvidenceIds: z.array(id),
    resolvedAt: rfc3339.nullable(),
    observedStateVersion: z.number().int().min(0),
  })
  .strict()
  /* Evidence-backed statuses require evidence; topic match alone cannot confirm. */
  .refine(
    (h) =>
      !["supported-by-evidence", "recurring"].includes(h.status) ||
      h.supportingEvidenceIds.length >= 1,
    { message: "supported-by-evidence/recurring require supporting evidence ids" },
  )
  .refine((h) => h.status !== "refuted" || h.contradictingEvidenceIds.length >= 1, {
    message: "refuted requires contradicting evidence ids",
  })
  .refine(
    (h) =>
      h.status !== "remediation-active" ||
      (h.remediationRecipeId !== null && h.remediationVersion !== null),
    { message: "remediation-active must pin the recipe id and version" },
  )
  .refine(
    (h) =>
      h.status !== "resolved" ||
      (h.resolvedAt !== null && h.resolutionEvidenceIds.length >= 1),
    { message: "resolved requires resolvedAt and resolution evidence ids" },
  );

export const misconceptionRemediationRecipeSchema = z
  .object({
    recipeId: id,
    misconceptionId: id,
    recipeVersion: id,
    contrastExampleIds: z.array(id).min(1),
    targetSkillId: id,
    prerequisiteSkillId: id.nullable(),
    modality: responseModeSchema,
    supportCeiling: z.number().int().min(0),
    forbiddenAnswerLeakage: z.literal(true),
    checkItemType: id,
    delayedVerificationDays: z.number().int().min(1),
    learnerExplanation: z.string().min(1),
    parentExplanation: z.string().min(1),
    teacherExplanation: z.string().min(1),
  })
  .strict()
  /* Learner copy obeys the shared learner-safe rules (no scores, no clinical words…). */
  .refine((r) => validateLearnerSafeExplanation(r.learnerExplanation).length === 0, {
    message: "learnerExplanation must pass the learner-safe copy rules",
  });

/* -------------------------- Language context (V1.4) ---------------------- */

const languageCode = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "must be a BCP-47 language code");

export const languageContextSchema = z
  .object({
    interfaceLocale: languageCode,
    instructionLanguage: languageCode,
    responseLanguage: languageCode,
    assessmentLanguage: languageCode,
    careTeamLanguage: languageCode,
    bilingualScaffoldPolicy: z.enum(BILINGUAL_SCAFFOLD_POLICIES),
    scriptPreference: z.string().min(2).nullable(),
    asrCapability: z.enum(LANGUAGE_CAPABILITY_STATES),
    ttsCapability: z.enum(LANGUAGE_CAPABILITY_STATES),
    instructionalContentCertification: z.enum(LANGUAGE_CAPABILITY_STATES),
    assessmentEquivalence: z.enum(LANGUAGE_CAPABILITY_STATES),
    explicitFallbackLanguage: languageCode.nullable(),
  })
  .strict();

/* -------------------------- Grounding receipt (V1.4) --------------------- */

const groundingValidatorVerdictSchema = z
  .object({
    validatorKey: id,
    version: id,
    verdict: z.enum(GROUNDING_VALIDATOR_VERDICTS),
    note: z.string().min(1).nullable(),
  })
  .strict();

const groundingSourceRefSchema = z
  .object({ sourceId: id, contentDigest: sha256Digest })
  .strict();

export const groundingReceiptSchema = z
  .object({
    receiptId: id,
    tenantId: id,
    curriculumVersionId: id,
    unitId: id.nullable(),
    objectiveId: id.nullable(),
    standardId: id.nullable(),
    skillId: id.nullable(),
    contentPackId: id.nullable(),
    sourceChunkIds: z.array(id),
    sources: z.array(groundingSourceRefSchema),
    servedArtifactHash: sha256Digest,
    rightsPosture: z.enum(RIGHTS_POSTURES),
    gradeTarget: z.enum(GRADE_LEVELS),
    readingDemand: z.enum(GRADE_LEVELS),
    modelVersion: id.nullable(),
    promptVersion: id.nullable(),
    policyVersion: id,
    validatorSuiteVersion: id,
    validatorVerdicts: z.array(groundingValidatorVerdictSchema),
    origin: z.enum(GROUNDING_ORIGINS),
    operatorReviewRef: id.nullable(),
    createdAt: rfc3339,
  })
  .strict()
  /* Honest provenance: exactly generated receipts carry model + prompt versions. */
  .refine(
    (r) =>
      (r.origin === "generated") ===
      (r.modelVersion !== null && r.promptVersion !== null),
    { message: "generated receipts carry model/prompt versions; authored/fallback must not" },
  )
  /* Hard validators are hard: generated content served ⇒ every validator passed. */
  .refine(
    (r) =>
      r.origin !== "generated" ||
      (r.validatorVerdicts.length >= 1 &&
        r.validatorVerdicts.every((v) => v.verdict === "pass")),
    { message: "generated receipts require at least one validator verdict, all pass" },
  );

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
  StandardRef: standardRefSchema,
  LearnerInteractionEventV2: learnerInteractionEventV2Schema,
  LearnerSkillMemoryState: learnerSkillMemoryStateSchema,
  LearnerMisconceptionHypothesis: learnerMisconceptionHypothesisSchema,
  MisconceptionRemediationRecipe: misconceptionRemediationRecipeSchema,
  LanguageContext: languageContextSchema,
  GroundingReceipt: groundingReceiptSchema,
} as const;

export type ContractName = keyof typeof CONTRACT_SCHEMAS;
