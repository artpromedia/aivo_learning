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

import { curriculumCrosswalkRecordSchema } from "./curriculum-crosswalk-schema.js";
import {
  adultAlertSchema,
  learnerPresentationSchema,
  learnerSupportProfileSchema,
  supportContextWireSchema,
  trialRecordSchema,
} from "./learner-support-schema.js";
import { LESSON_VIDEO_CONTRACT_SCHEMAS } from "./lesson-video-schema.js";

export * from "./lesson-video-schema.js";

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
  DEPLOYMENT_ID_PLACEHOLDER_PATTERN,
  DEPLOYMENT_STAGES,
  EVALUATION_DATA_ORIGINS,
  GATEWAY_ROUTE_MAX_LENGTH,
  GATEWAY_ROUTE_PATTERN,
  PLACEHOLDER_ARTIFACT_DIGEST,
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
import {
  AIVO_SFT_AUDIENCES,
  AIVO_SFT_BCP47_RE,
  AIVO_SFT_COUNTEREXAMPLE_KINDS,
  AIVO_SFT_EXPECTED_BEHAVIORS,
  AIVO_SFT_GENERATOR_MODES,
  AIVO_SFT_INTERACTION_TYPES,
  AIVO_SFT_MAX_HINT_LEVEL,
  AIVO_SFT_MISCONCEPTION_CODE_RE,
  AIVO_SFT_REVIEWER_ROLES,
  AIVO_SFT_REVIEW_STATES,
  AIVO_SFT_RIGHTS_BASIS_KINDS,
  AIVO_SFT_SCAFFOLD_KINDS,
  AIVO_SFT_SOURCE_REFERENCE_KINDS,
  AIVO_SFT_TEACHER_KINDS,
  AIVO_SFT_TOOL_VERIFICATION_STATUSES,
  AIVO_SFT_TURN_ROLES,
  AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
  validateAivoTutorTrainingExample,
  type AivoTutorTrainingExample,
} from "./aivo-tutor-training-example.js";
import { API_ERROR_CODES, FALLBACK_KINDS } from "./envelopes.js";
import { DATA_PURPOSES } from "./privacy.js";
import {
  PLANNED_MODEL_FAMILY_MEMBERS,
  TRAINING_CAMPAIGN_STATES,
  TRAINING_CAMPAIGN_TRACKS,
  TRAINING_MANIFEST_STATUSES,
  TRAINING_SOURCE_CLASSES,
  SOURCE_CARD_CLASSIFICATIONS,
  SOURCE_CARD_STATES,
  CARD_GATED_SOURCE_CLASSES,
  EVALUATION_ITEM_BANK_KINDS,
  EVALUATION_SUITE_STATUSES,
  HOLDOUT_COVERAGE_STATUSES,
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
  CLASS_OBJECTIVE_COVERAGE_STATES,
  CURRICULUM_FALLBACK_KINDS,
  CURRICULUM_HONESTY_STATES,
  INSTRUCTIONAL_TARGET_BINDINGS,
  LEARNER_HISTORY_MAX_MISCONCEPTIONS,
  LEARNER_HISTORY_MISCONCEPTION_CODE_RE,
  MASTERY_BANDS,
  OBJECTIVE_LEARNING_STATUSES,
  TEACHER_MATERIAL_DEGRADED_REASONS,
  TEACHER_MATERIAL_KINDS,
  TEACHER_MATERIAL_MAX_EXCERPT_CHARS,
  TEACHER_MATERIAL_MAX_EXCERPTS,
} from "./lesson-journey.js";
import {
  BRAIN_STATE_COMMAND_TYPES,
  CLIENT_MASTERY_FORBIDDEN_KEYS,
  LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION,
  OBSERVATION_RESPONSE_KINDS,
  OBSERVATION_TIMING_BOUNDS,
  computeObservationEvidenceHash,
  observationKey,
} from "./mastery-observation.js";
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
    /* A gateway ROUTE (service:/v1/…), never a runtime address (P2-GATEWAYROUTE-WEAK). */
    gatewayRoute: z
      .string()
      .max(GATEWAY_ROUTE_MAX_LENGTH)
      .regex(new RegExp(GATEWAY_ROUTE_PATTERN), "must be a model-serving-svc:/v1/… gateway route"),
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
  )
  /* F02: the repo's HOLD markers are never registrable — the all-zero digest
     is valid hex but evidence of nothing. */
  .refine((b) => b.artifactDigest !== PLACEHOLDER_ARTIFACT_DIGEST, {
    message: "artifactDigest is the all-zero placeholder pin — only a signed build may replace it",
  })
  /* F02: a PLACEHOLDER deploymentId is a hand-edited HOLD marker, never a
     real ADR 0018 binding id. */
  .refine((b) => !new RegExp(DEPLOYMENT_ID_PLACEHOLDER_PATTERN).test(b.deploymentId), {
    message: "deploymentId carries PLACEHOLDER — only a real traffic-stage binding mints ids",
  });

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
    /* Training-source card linkage (CC-11); the card contract itself lives in
       @aivo/curriculum-source-contract (TrainingSourceCard.schema.json). */
    sourceCardId: z.string().regex(/^[a-z0-9][a-z0-9._:-]{2,63}$/).optional(),
    sourceCardVersion: z.string().min(1).max(128).optional(),
    sourceCardDigest: sha256Digest.optional(),
    sourceCardState: z.enum(SOURCE_CARD_STATES).optional(),
    sourceCardClassification: z.enum(SOURCE_CARD_CLASSIFICATIONS).optional(),
    trainingEligible: z.boolean().optional(),
  })
  .strict()
  /* An externally sourced class must name its card; eligibility can only be
     claimed for a decided TRAINING_CANDIDATE card. */
  .refine(
    (r) =>
      !(CARD_GATED_SOURCE_CLASSES as readonly string[]).includes(r.sourceClass) ||
      (r.sourceCardId !== undefined && r.sourceCardVersion !== undefined),
    { message: "external source classes must name sourceCardId + sourceCardVersion" },
  )
  .refine(
    (r) =>
      r.trainingEligible !== true ||
      (r.sourceCardState === "decided" && r.sourceCardClassification === "TRAINING_CANDIDATE"),
    { message: "trainingEligible requires a decided TRAINING_CANDIDATE card" },
  );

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

/* ---------------------- Evaluation registry (CC-22) --------------------- */

export const evaluationSuiteRefSchema = z
  .object({
    suiteId: z.string().regex(/^[a-z0-9][a-z0-9._-]{1,63}$/, "must be a stable suite id"),
    version: z.string().min(3).max(128),
    suiteDigest: sha256Digest,
    itemSetDigest: sha256Digest,
    rubricDigest: sha256Digest,
    evaluatorDigest: sha256Digest,
    evaluatorDigestMethod: z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]*\/[0-9]+$/, "must be <method>/<version>")
      .optional(),
    itemBankKind: z.enum(EVALUATION_ITEM_BANK_KINDS),
    status: z.enum(EVALUATION_SUITE_STATUSES),
    signed: z.boolean(),
    suiteRecordDigest: sha256Digest.optional(),
    supersedes: z.string().min(3).max(128).optional(),
  })
  .strict()
  /* A version names its suite: `<suiteId>/<semver>`. */
  .refine((s) => s.version.startsWith(`${s.suiteId}/`), {
    message: "version must be <suiteId>/<semver>",
  })
  /* A successor supersedes a version of the SAME suite, never itself. */
  .refine(
    (s) => s.supersedes === undefined || (s.supersedes.startsWith(`${s.suiteId}/`) && s.supersedes !== s.version),
    { message: "supersedes must name another version of the same suite" },
  );

/** Id of the key a fingerprint index is keyed under — the env name, never the secret. */
export const fingerprintKeyId = z
  .string()
  .regex(/^AIVO_EVALUATION_FINGERPRINT_KEY_V[0-9]+$/, "must be AIVO_EVALUATION_FINGERPRINT_KEY_V<N>");

export const privateHoldoutRefSchema = z
  .object({
    holdoutSetId: z.string().regex(/^[a-z0-9][a-z0-9._-]{1,63}$/, "must be a stable set id"),
    version: z.string().min(3).max(128),
    specDigest: sha256Digest,
    fingerprintIndexDigest: sha256Digest.optional(),
    fingerprintKeyId: fingerprintKeyId.optional(),
    coverageStatus: z.enum(HOLDOUT_COVERAGE_STATUSES),
    releasedItems: z.number().int().min(0),
  })
  .strict()
  .refine((h) => h.version.startsWith(`${h.holdoutSetId}/`), {
    message: "version must be <holdoutSetId>/<semver>",
  })
  /* PASS is a fact about released items: none released, nothing passes. */
  .refine((h) => h.coverageStatus !== "PASS" || (h.releasedItems > 0 && h.fingerprintIndexDigest !== undefined), {
    message: "PASS coverage requires released items and their fingerprint-index digest",
  })
  /* A registered index is KEYED: an index digest without its key id describes a brute-forceable index. */
  .refine((h) => h.fingerprintIndexDigest === undefined || h.fingerprintKeyId !== undefined, {
    message: "fingerprintIndexDigest requires fingerprintKeyId (indexes are keyed)",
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

/* --------------------- Curriculum authority graph (CC-12) -------------- */

import {
  CURRICULUM_AUTHORITY_GRAPH_TYPES,
  CURRICULUM_COVERAGE_STATES,
  CURRICULUM_RESOLUTION_EVIDENCE,
  CURRICULUM_UNRESOLVED_REASONS,
  CURRICULUM_VERSION_ATTRIBUTIONS,
} from "./curriculum-authority.js";

const curriculumAuthorityIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
/** Platform subject slug ("math", "ela", "physical-education"). */
const curriculumSubjectIdSchema = z.string().regex(/^[a-z][a-z0-9-]*$/);
/** `subjectsEvidence` value REQUIRED when `subjects` is empty, and forbidden otherwise. */
export const CURRICULUM_SUBJECTS_NOT_EVIDENCED = "not_evidenced" as const;
/** ISO-3166 alpha-2 country, or ISO-3166-2 subdivision ("US-TX", "GB-ENG"). */
const curriculumJurisdictionCodeSchema = z.string().regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/);
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const curriculumAuthorityGraphTypeSchema = z.enum(CURRICULUM_AUTHORITY_GRAPH_TYPES);
export const curriculumCoverageStateSchema = z.enum(CURRICULUM_COVERAGE_STATES);

export const curriculumAuthorityEditionSchema = z
  .object({
    versionId: z.string().min(3),
    authorityId: curriculumAuthorityIdSchema,
    edition: z.string().min(1),
    effectiveFrom: isoDateSchema.nullable(),
    effectiveTo: isoDateSchema.nullable(),
    supersedesVersionId: z.string().nullable(),
    supersededByVersionId: z.string().nullable(),
    languages: z.array(z.string().min(2)).min(1),
    gradeSchemeId: z.string().nullable(),
    subjects: z.array(curriculumSubjectIdSchema),
    sourceCardIds: z.array(z.string()),
    evidence: z.string(),
    recordDigest: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  })
  .strict();

export const curriculumAuthorityRecordSchema = z
  .object({
    authorityId: curriculumAuthorityIdSchema,
    displayName: z.string().min(1),
    authorityType: curriculumAuthorityGraphTypeSchema,
    jurisdictionPath: z.array(curriculumJurisdictionCodeSchema).max(2),
    parentAuthorityId: curriculumAuthorityIdSchema.nullable(),
    frameworkFamilyId: z.string().nullable(),
    frameworkFamilyName: z.string().nullable(),
    legacyFrameworkCode: z.string().nullable(),
    languages: z.array(z.string().min(2)).min(1),
    gradeSchemeId: z.string().nullable(),
    subjects: z.array(curriculumSubjectIdSchema),
    subjectsEvidence: z.string().min(1),
    editions: z.array(curriculumAuthorityEditionSchema).min(1),
    syncSourceIds: z.array(z.string()),
    sourceCardIds: z.array(z.string()),
    selectable: z.boolean(),
    notes: z.string(),
  })
  .strict()
  .refine(
    (r) =>
      r.subjects.length === 0
        ? r.subjectsEvidence === CURRICULUM_SUBJECTS_NOT_EVIDENCED
        : r.subjectsEvidence !== CURRICULUM_SUBJECTS_NOT_EVIDENCED,
    {
      message:
        'subjects and subjectsEvidence must agree: an empty list carries exactly "not_evidenced"; a non-empty list names its evidence',
      path: ["subjectsEvidence"],
    },
  );

const curriculumCoverageCountsSchema = z
  .object({
    referenceIngested: z.number().int().min(0),
    crosswalked: z.number().int().min(0),
    contentGrounded: z.number().int().min(0),
    trainingEligible: z.number().int().min(0),
    certified: z.number().int().min(0),
  })
  .strict();

export const curriculumCoverageCellSchema = z
  .object({
    authorityId: curriculumAuthorityIdSchema,
    authorityVersionId: z.string().nullable(),
    versionAttribution: z.enum(CURRICULUM_VERSION_ATTRIBUTIONS),
    subject: z.string().min(1),
    gradeBand: z.string().min(1),
    language: z.string().nullable(),
    counts: curriculumCoverageCountsSchema,
    state: curriculumCoverageStateSchema,
  })
  .strict();

export const curriculumAuthorityCoverageSchema = z
  .object({
    authorityId: curriculumAuthorityIdSchema,
    state: curriculumCoverageStateSchema,
    contentServed: z.boolean(),
    trainingEligible: z.boolean(),
    certified: z.boolean(),
    sourceDiscovered: z.boolean(),
    totals: curriculumCoverageCountsSchema,
    cells: z.array(curriculumCoverageCellSchema),
    frameworksServedInJurisdiction: z.array(
      z
        .object({
          frameworkFamilyId: z.string().min(1),
          ownerAuthorityId: curriculumAuthorityIdSchema,
          skills: z.number().int().min(0),
          isOwnFramework: z.boolean(),
        })
        .strict(),
    ),
    derivedFrom: z.object({ curriculumVersion: z.string(), graphVersion: z.string() }).strict(),
    note: z.string(),
  })
  .strict();

const curriculumResolvedJurisdictionSchema = z
  .object({
    country: curriculumJurisdictionCodeSchema,
    subdivision: curriculumJurisdictionCodeSchema.nullable(),
    subdivisionName: z.string().nullable(),
    path: z.array(curriculumJurisdictionCodeSchema).max(2),
    jurisdictionDefaultAuthorityId: curriculumAuthorityIdSchema.nullable(),
    districtId: z.string().nullable(),
    districtName: z.string().nullable(),
  })
  .strict();

const curriculumEvidenceConsideredSchema = z
  .object({
    tier: z.string().min(1),
    authorityId: curriculumAuthorityIdSchema.optional(),
    scopeId: z.string().optional(),
    districtId: z.string().optional(),
    frameworks: z.array(z.string()).optional(),
    path: z.array(curriculumJurisdictionCodeSchema).optional(),
  })
  .strict();

export const curriculumAuthorityCandidateSchema = z
  .object({
    authorityId: curriculumAuthorityIdSchema,
    displayName: z.string().min(1),
    authorityType: curriculumAuthorityGraphTypeSchema,
    jurisdictionPath: z.array(curriculumJurisdictionCodeSchema).max(2),
    frameworkFamilyId: z.string().nullable(),
    selectable: z.boolean(),
    coverageState: curriculumCoverageStateSchema,
  })
  .strict();

const curriculumResolvedAuthoritySchema = z
  .object({
    status: z.literal("resolved"),
    evidence: z.enum(CURRICULUM_RESOLUTION_EVIDENCE),
    authorityId: curriculumAuthorityIdSchema,
    coverageAuthorityId: curriculumAuthorityIdSchema,
    authorityDisplayName: z.string().min(1),
    authorityType: curriculumAuthorityGraphTypeSchema,
    jurisdictionPath: z.array(curriculumJurisdictionCodeSchema).max(2),
    frameworkFamilyId: z.string().nullable(),
    legacyFrameworkCode: z.string().nullable(),
    authorityVersionId: z.string().min(3),
    edition: z.string().min(1),
    editionEffectiveFrom: isoDateSchema.nullable(),
    editionEffectiveTo: isoDateSchema.nullable(),
    editionSupersededByVersionId: z.string().nullable(),
    editionEvidence: z.string(),
    /** An exact language pin is REQUIRED on a resolved result — never defaulted from list order. */
    language: z.string().min(2),
    availableLanguages: z.array(z.string().min(2)).min(1),
    gradeScheme: z.object({ schemeId: z.string().nullable(), mapped: z.boolean() }).strict(),
    gradePin: z
      .object({
        requestedLabel: z.string().min(1),
        nativeLabel: z.string().min(1),
        normalizedBands: z.array(z.string().min(1)).min(1),
        entryAge: z.number().int().min(3).max(99),
        exitAge: z.number().int().min(3).max(99),
      })
      .strict()
      .nullable(),
    asOf: isoDateSchema,
    resolvedJurisdiction: curriculumResolvedJurisdictionSchema.nullable(),
    districtId: z.string().nullable(),
    districtName: z.string().nullable(),
    coverage: curriculumAuthorityCoverageSchema.nullable(),
    overridden: z.array(
      z.object({ tier: z.string(), authorityId: curriculumAuthorityIdSchema, why: z.string() }).strict(),
    ),
    evidenceConsidered: z.array(curriculumEvidenceConsideredSchema),
    warnings: z.array(z.string()),
    graphVersion: z.string().regex(/^cag-[0-9a-f]{16}$/),
  })
  .strict();

const curriculumUnresolvedAuthoritySchema = z
  .object({
    status: z.literal("unresolved"),
    reason: z.enum(CURRICULUM_UNRESOLVED_REASONS),
    selectionRequired: z.boolean(),
    candidates: z.array(curriculumAuthorityCandidateSchema),
    availableLanguages: z.array(z.string().min(2)),
    message: z.string().min(1),
    resolvedJurisdiction: curriculumResolvedJurisdictionSchema.nullable(),
    evidenceConsidered: z.array(curriculumEvidenceConsideredSchema),
    warnings: z.array(z.string()),
    graphVersion: z.string().regex(/^cag-[0-9a-f]{16}$/),
  })
  .strict();

/** Exact pins, or an explicit unresolved result — a closed two-branch union. */
export const curriculumAuthorityResolutionSchema = z.discriminatedUnion("status", [
  curriculumResolvedAuthoritySchema,
  curriculumUnresolvedAuthoritySchema,
]);

/* --------------------- Curriculum crosswalks (CC-26) ------------------- */

// The Zod schema lives in ./curriculum-crosswalk-schema.ts; re-exported and
// registered here so the JSON Schema artifact is generated with every other
// contract and the `./schema` entry stays the single validation surface.
export {
  curriculumCrosswalkCandidateScoreSchema,
  curriculumCrosswalkConfidenceBandSchema,
  curriculumCrosswalkDifferencesSchema,
  curriculumCrosswalkEvidenceLocatorSchema,
  curriculumCrosswalkRecordSchema,
  curriculumCrosswalkRelationSchema,
  curriculumCrosswalkReviewEventSchema,
  curriculumCrosswalkStandardRefSchema,
  curriculumCrosswalkStatusSchema,
} from "./curriculum-crosswalk-schema.js";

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
/* ------------------- Lesson-completion observation (CC-08) ------------ */

const observationResponseKindSchema = z.enum(OBSERVATION_RESPONSE_KINDS);

export const lessonItemObservationSchema = z
  .object({
    itemId: id,
    skillId: id.optional(),
    responseKind: observationResponseKindSchema,
    /* Answer identity only — never prose (bounded so transcripts cannot ride along). */
    responseKey: z.string().max(256).optional(),
    correct: z.boolean().optional(),
    responseMs: z
      .number()
      .int()
      .min(0)
      .max(OBSERVATION_TIMING_BOUNDS.maxResponseMs),
    capturedAt: rfc3339,
    supported: z.boolean().optional(),
    hintsUsed: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

export const lessonCompletionTimingsSchema = z
  .object({
    startedAt: rfc3339,
    completedAt: rfc3339,
    activeMs: z.number().int().min(0).max(OBSERVATION_TIMING_BOUNDS.maxSessionMs),
  })
  .strict()
  .refine((t) => Date.parse(t.completedAt) > Date.parse(t.startedAt), {
    message: "completedAt must be after startedAt",
  })
  .refine(
    (t) =>
      t.activeMs <=
      Date.parse(t.completedAt) - Date.parse(t.startedAt) + OBSERVATION_TIMING_BOUNDS.clockSkewMs,
    { message: "activeMs cannot exceed the wall-clock span" },
  );

/**
 * The versioned completion payload. `.strict()` is the first line of the
 * client-mastery defence: `masteryUpdates` (or any key in
 * CLIENT_MASTERY_FORBIDDEN_KEYS) is an unknown key and fails validation
 * before any handler sees it.
 */
export const lessonCompletionObservationSchema = z
  .object({
    contractVersion: z.literal(LESSON_COMPLETION_OBSERVATION_CONTRACT_VERSION),
    attemptId: z.string().min(8).max(128),
    sessionId: id,
    learnerId: id.optional(),
    tenantId: id.optional(),
    contentVersion: z.string().regex(/^cv1:[0-9a-f]{64}$/, "must be a cv1 content digest"),
    curriculumVersionId: id.nullable().optional(),
    skillGraphVersion: z.string().min(1).max(128).optional(),
    timings: lessonCompletionTimingsSchema,
    observations: z
      .array(lessonItemObservationSchema)
      .max(OBSERVATION_TIMING_BOUNDS.maxObservations),
    evidenceHash: sha256Hex,
  })
  .strict()
  /* Duplicate (item, capture time) pairs are a replay, not two responses. */
  .refine(
    (p) => new Set(p.observations.map((o) => observationKey(o))).size === p.observations.length,
    { message: "duplicate observation (itemId, capturedAt)" },
  )
  /* Tamper evidence: the hash must be the digest of the canonical body. */
  .refine((p) => computeObservationEvidenceHash(p) === p.evidenceHash, {
    message: "evidenceHash does not match the canonical evidence body",
  });

/** Runtime check for any body (v1 or v2): does it carry client mastery? */
export function findClientMasteryKeys(body: unknown): string[] {
  if (!body || typeof body !== "object" || Array.isArray(body)) return [];
  const keys = Object.keys(body as Record<string, unknown>);
  return keys.filter((k) => (CLIENT_MASTERY_FORBIDDEN_KEYS as readonly string[]).includes(k));
}

export const brainStateCommandSchema = z
  .object({
    commandType: z.enum(BRAIN_STATE_COMMAND_TYPES),
    idempotencyKey: z.string().min(8).max(512),
    tenantId: id,
    learnerId: id,
    sourceService: id,
    sourceEventId: id.optional(),
    observedAt: rfc3339,
    expectedStateSeq: z.number().int().min(0).optional(),
    payload: z.record(z.string(), z.unknown()),
  })
  .strict();

/* ------------------- AIVO tutor training example (CC-27) ------------------ */

const aivoSftDigestOrNull = sha256Digest.nullable();

export const aivoSftCurriculumPinSchema = z
  .object({
    authorityId: id,
    curriculumVersionId: id,
    language: z.string().regex(AIVO_SFT_BCP47_RE, "must be a BCP-47 language tag"),
    jurisdictionPath: z.array(z.string().min(2)).min(1),
  })
  .strict();

export const aivoSftSkillPinSchema = z
  .object({
    skillId: id,
    prerequisiteSkillIds: z.array(id),
    catalogueDigest: sha256Digest,
  })
  .strict();

export const aivoSftObservationSchema = z
  .object({
    taskPrompt: z.string().min(1),
    priorTurns: z.array(
      z.object({ role: z.enum(AIVO_SFT_TURN_ROLES), text: z.string().min(1) }).strict(),
    ),
    learnerUtterance: z.string().nullable(),
    expectedAnswer: z.string().nullable(),
    attemptsOnTask: z.number().int().min(0),
    hintsUsed: z.number().int().min(0),
    isCorrect: z.boolean().nullable(),
    learnerState: z.record(z.string(), z.unknown()),
  })
  .strict();

export const aivoSftTeacherPinSchema = z
  .object({
    kind: z.enum(AIVO_SFT_TEACHER_KINDS),
    modelId: id,
    revision: id,
    systemPromptDigest: sha256Digest,
    userPromptDigest: sha256Digest,
    termsReference: id,
    legalBasis: id,
    termsDigest: sha256Digest,
    sourceDigests: z.array(sha256Hex).min(1),
  })
  .strict();

export const aivoSftModerationPinSchema = z
  .object({ provider: id, version: id, policyDigest: sha256Digest })
  .strict();

export const aivoSftGeneratorSchema = z
  .object({
    mode: z.enum(AIVO_SFT_GENERATOR_MODES),
    generatorId: id,
    generatorVersion: id,
    promptDigest: sha256Digest,
    temperature: z.number().min(0).max(2).nullable(),
    seed: z.number().int().nullable(),
    moderation: aivoSftModerationPinSchema.nullable(),
    teacher: aivoSftTeacherPinSchema.nullable(),
  })
  .strict();

export const aivoSftReviewerSchema = z
  .object({
    state: z.enum(AIVO_SFT_REVIEW_STATES),
    role: z.enum(AIVO_SFT_REVIEWER_ROLES).nullable(),
    reviewedAt: rfc3339.nullable(),
    reviewerRef: z.string().min(1).nullable(),
    notes: z.string().nullable(),
    decisionDigest: aivoSftDigestOrNull,
  })
  .strict();

export const aivoSftCounterexampleSchema = z
  .object({
    kind: z.enum(AIVO_SFT_COUNTEREXAMPLE_KINDS),
    expectedBehavior: z.enum(AIVO_SFT_EXPECTED_BEHAVIORS),
    rejectedResponseText: z.string().min(1),
    rejectionReasonCodes: z.array(reasonCode),
  })
  .strict();

/**
 * One AIVO-owned pedagogy/SFT corpus item. Structure is enforced here; the
 * cross-field invariants (teacher pins, attributable review, supervised
 * target, hosted-teacher model id, counterexample contrast, protected-trait
 * and identifier refusals) are the issue-list validator's — the single
 * implementation the Python twin restates — attached as a refinement so the
 * Zod layer can never accept what the validator refuses.
 */
export const aivoTutorTrainingExampleSchema = z
  .object({
    contractVersion: z.literal(AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION),
    exampleId: id,
    tutorKey: tutorKeySchema,
    subjectId: subjectIdSchema,
    curriculum: aivoSftCurriculumPinSchema,
    gradeBand: tutorAgentGradeBandSchema,
    functioningLevel: tutorAgentFunctioningLevelSchema,
    skill: aivoSftSkillPinSchema,
    interactionType: z.enum(AIVO_SFT_INTERACTION_TYPES),
    audience: z.enum(AIVO_SFT_AUDIENCES),
    observation: aivoSftObservationSchema,
    allowedTools: z.array(tutorAgentToolIdSchema),
    candidateActions: z.array(tutorAgentActionCandidateSchema),
    selected: z
      .object({
        action: z
          .object({ kind: tutorAgentActionKindSchema, surfaceId: id.optional() })
          .strict(),
        responseText: z.string().nullable(),
        toolCall: z
          .object({
            toolId: tutorAgentToolIdSchema,
            arguments: z.record(z.string(), z.unknown()),
          })
          .strict()
          .optional(),
      })
      .strict(),
    hintLevel: z.number().int().min(0).max(AIVO_SFT_MAX_HINT_LEVEL),
    misconceptions: z.array(
      z
        .object({
          code: z.string().regex(AIVO_SFT_MISCONCEPTION_CODE_RE, "must be misconception.<domain>.<slug>"),
          label: z.string().min(1),
          addressed: z.boolean(),
        })
        .strict(),
    ),
    accommodations: z
      .object({
        scaffolds: z.array(z.enum(AIVO_SFT_SCAFFOLD_KINDS)),
        notes: z.string().nullable(),
      })
      .strict(),
    reasonCodes: z.array(reasonCode),
    verdicts: z
      .object({
        safety: tutorAgentVerdictSchema,
        privacy: tutorAgentVerdictSchema,
        toolVerification: z
          .object({
            status: z.enum(AIVO_SFT_TOOL_VERIFICATION_STATUSES),
            method: z.string().min(1).nullable(),
            evidenceDigest: aivoSftDigestOrNull,
          })
          .strict(),
      })
      .strict(),
    sourceReferences: z
      .array(
        z
          .object({
            kind: z.enum(AIVO_SFT_SOURCE_REFERENCE_KINDS),
            sourceId: id,
            version: id,
            contentSha256: sha256Hex,
          })
          .strict(),
      )
      .min(1),
    rightsBasis: z
      .object({
        kind: z.enum(AIVO_SFT_RIGHTS_BASIS_KINDS),
        reference: id,
        evidenceDigest: sha256Digest,
        sourceCardId: id.optional(),
        sourceCardVersion: id.optional(),
      })
      .strict(),
    generator: aivoSftGeneratorSchema,
    reviewer: aivoSftReviewerSchema,
    counterexample: aivoSftCounterexampleSchema.nullable(),
  })
  .strict()
  .superRefine((example, ctx) => {
    for (const problem of validateAivoTutorTrainingExample(example as AivoTutorTrainingExample)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${problem.code}: ${problem.detail}`,
        path: problem.path ? problem.path.replace(/^\$\./, "").split(".") : [],
      });
    }
  });

/* ------------------ Four-area Discovery baseline (V1.6) ------------------ */

import {
  ACADEMIC_DISCOVERY_AREA_KEYS,
  COVERAGE_BASES,
  COVERAGE_REASONS,
  COVERAGE_STATES,
  DISCOVERY_AREA_KEYS,
  DISCOVERY_BUNDLE_STATUSES,
  DISCOVERY_SECTION_KEYS,
  DISCOVERY_SUBJECT_IDS,
  ELA_SUBDOMAIN_KEYS,
  OUT_OF_BLUEPRINT_AREA_REASONS,
  PLACEMENT_AREAS_VERSION,
  PLACEMENT_AREA_REASONS,
  derivePlacementAreas,
  discoveryAreaForSubject,
  placementAreaSourceOf,
  rollUpElaCoverage,
  type AcademicDiscoveryAreaKey,
  type DiscoveryAreaKey,
  type DiscoveryBundleCoverage,
  type ElaSubdomainKey,
  type PlacementAreas,
} from "./discovery.js";
import {
  CALIBRATION_ARTIFACT_SCOPES,
  ESTIMATION_MODES,
  EVIDENCE_SUFFICIENCY_LEVELS,
  MEASUREMENT_BASES,
  MEASUREMENT_CLAIM_KINDS,
  MEASUREMENT_SEED_SOURCES,
  MEASUREMENT_UNITS,
  OPERATIONAL_GRADE_BANDS,
  SCALED_MEASUREMENT_CLAIM_KINDS,
  SUPPORT_PROMPT_TYPES,
  type CalibrationArtifactRef,
  type MeasurementClaim,
  type SubjectMeasurement,
} from "./subject-measurement.js";
import {
  COMMUNICATION_DIMENSION_KEYS,
  COMMUNICATION_EVIDENCE_SOURCES,
  MEASURE_KINDS,
  REPORTED_COMMUNICATION_SOURCE_ROLES,
  SEL_SETTINGS,
  SEL_SKILL_KEYS,
  SEL_SOURCE_ROLES,
  findAcademicKeyPaths,
  type CommunicationProfile,
  type ReportedCommunication,
  type SelProfile,
} from "./learner-profile-sections.js";
import {
  BASELINE_SCOPES,
  CARE_TEAM_ROLES,
  CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS,
  FAMILY_PLACEMENT_SOURCES,
  FAMILY_VIEW_AUDIENCES,
  FAMILY_VIEW_VERSION_2,
  FAMILY_VIEW_VERSION_2_1,
  GUARDIAN_REVIEW_STATUSES,
  OMITTED_GROUPS,
  PROFESSIONAL_REVIEW_STATUSES,
  resolvePlacementPrecisionDisplay,
  type FamilyAcademicPlacementV2,
  type FamilyLearningProfileViewV2,
  type FamilyLearningProfileViewV2_1,
  type RoleScopedPlacementSummary,
} from "./family-profile.js";
import {
  ACCESS_BREAK_POLICIES,
  ACCESS_HINT_POLICIES,
  ACCESS_PLAN_RESPONSE_MODES,
  ACCESS_SCAFFOLD_TIERS,
  ACCESS_STEP_SIZES,
  ACCESS_SUPPORT_LEVELS,
  DELIVERY_BAND_SOURCES,
  INSTRUCTIONAL_ACADEMIC_STATES,
  INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION,
  NON_ACADEMIC_CONTEXT_STATES,
  instructionalContextIssues,
  type SubjectInstructionalContext,
} from "./instructional-context.js";

const count = z.number().int().min(0);
/** Descriptive catalog key (snake_case) — never a number or a grade. */
const catalogKey = z.string().regex(/^[a-z][a-z0-9_]*$/, "must be a snake_case catalog key");
/** Opaque grant fingerprint (cache key component). */
const grantFingerprint = z.string().min(1).max(128);
const operationalGradeBandSchema = z.enum(OPERATIONAL_GRADE_BANDS);
const coverageStateSchema = z.enum(COVERAGE_STATES);
const coverageReasonSchema = z.enum(COVERAGE_REASONS);
const evidenceSufficiencyLevelSchema = z.enum(EVIDENCE_SUFFICIENCY_LEVELS);

/**
 * The academic area (and ELA subdomain) a subject key belongs to, or null —
 * Speech/SEL subjects are never academic areas.
 */
function academicAssignment(
  subjectKey: string,
): { area: AcademicDiscoveryAreaKey; subdomain?: ElaSubdomainKey } | null {
  const assignment = discoveryAreaForSubject(subjectKey);
  if (!assignment || !(ACADEMIC_DISCOVERY_AREA_KEYS as readonly string[]).includes(assignment.area)) return null;
  return assignment as { area: AcademicDiscoveryAreaKey; subdomain?: ElaSubdomainKey };
}

function uniqueValues(values: readonly unknown[]): boolean {
  return new Set(values).size === values.length;
}

/* Discovery coverage ------------------------------------------------------ */

const subdomainCoverageSchema = (key: ElaSubdomainKey) =>
  z
    .object({
      key: z.literal(key),
      state: coverageStateSchema,
      reason: coverageReasonSchema,
      itemsIndependent: count,
      itemsNeeded: count,
    })
    .strict();

const singleAreaCoverageSchema = (key: Exclude<DiscoveryAreaKey, "ela">) =>
  z
    .object({
      key: z.literal(key),
      state: coverageStateSchema,
      reason: coverageReasonSchema,
      itemsIndependent: count,
      itemsNeeded: count,
    })
    .strict();

/* ELA always carries exactly [reading, writing]; its state is the roll-up, never an average. */
const elaAreaCoverageSchema = z
  .object({
    key: z.literal("ela"),
    state: coverageStateSchema,
    reason: coverageReasonSchema,
    itemsIndependent: count,
    itemsNeeded: count,
    subdomains: z.tuple([subdomainCoverageSchema("reading"), subdomainCoverageSchema("writing")]),
  })
  .strict()
  .refine(
    (a) => {
      const rolled = rollUpElaCoverage(a.subdomains[0], a.subdomains[1]);
      return rolled.state === a.state && rolled.reason === a.reason;
    },
    { message: "ela state/reason must equal rollUpElaCoverage(reading, writing)" },
  );

/**
 * Exactly four areas in DISCOVERY_AREA_KEYS order — a tuple, so the JSON
 * Schema artifact carries the rule structurally (no fifth area, no science,
 * no subdomains outside ELA).
 */
export const discoveryBundleCoverageSchema = z
  .object({
    bundleId: id,
    coverageBlueprintVersion: id,
    coverageBlueprintHash: sha256Digest,
    status: z.enum(DISCOVERY_BUNDLE_STATUSES),
    resumable: z.boolean(),
    breaksTaken: count,
    pausedAfterSection: count.optional(),
    basis: z.enum(COVERAGE_BASES),
    areas: z.tuple([
      singleAreaCoverageSchema("math"),
      elaAreaCoverageSchema,
      singleAreaCoverageSchema("speech"),
      singleAreaCoverageSchema("sel"),
    ]),
    evaluatedAt: rfc3339,
  })
  .strict()
  .refine((c) => c.status !== "complete" || !c.resumable, {
    message: "a complete bundle is not resumable",
    path: ["resumable"],
  })
  /* The single legacy rule only ever infers provisional or not_started. */
  .refine(
    (c) =>
      c.basis !== "legacy_inferred" ||
      c.areas.every(
        (a) =>
          (a.state === "provisional" || a.state === "not_started") &&
          (!("subdomains" in a) ||
            a.subdomains.every((s) => s.state === "provisional" || s.state === "not_started")),
      ),
    { message: "legacy_inferred coverage is only provisional or not_started", path: ["areas"] },
  );

/* Placement areas (V1.7, BK-F3) ------------------------------------------ */

const OUT_OF_BLUEPRINT_REASON_SET: ReadonlySet<string> = new Set(OUT_OF_BLUEPRINT_AREA_REASONS);
/** Evidence levels a placed out-of-blueprint subject reads as (contract §4: not_assessed → insufficient). */
const PLACED_AREA_STATES: ReadonlySet<string> = new Set(["sufficient", "provisional", "insufficient"]);

/**
 * One reported subject. Its area follows its subject (speech/social are never
 * an academic result; science and social studies are never an area); a
 * Discovery row carries a Discovery coverage reason, an out-of-blueprint row
 * only its own.
 */
export const placementAreaSchema = z
  .object({
    subject: subjectIdSchema,
    discoveryArea: z.enum(DISCOVERY_AREA_KEYS).nullable(),
    subdomain: z.enum(ELA_SUBDOMAIN_KEYS).optional(),
    state: coverageStateSchema,
    reason: z.enum(PLACEMENT_AREA_REASONS),
    placementSubjectKey: id.nullable(),
  })
  .strict()
  .refine(
    (a) => {
      const source = placementAreaSourceOf(a.subject);
      return a.discoveryArea === (source?.area ?? null) && a.subdomain === source?.subdomain;
    },
    { message: "discoveryArea/subdomain follow the subject (out-of-blueprint subjects have none)", path: ["discoveryArea"] },
  )
  .refine((a) => (a.discoveryArea === null) === OUT_OF_BLUEPRINT_REASON_SET.has(a.reason), {
    message: "a Discovery subject carries a Discovery coverage reason; an out-of-blueprint subject only its own",
    path: ["reason"],
  })
  .refine(
    (a) =>
      a.discoveryArea !== null ||
      (a.reason === "placement_evidence"
        ? PLACED_AREA_STATES.has(a.state) && a.placementSubjectKey !== null
        : a.state === "not_started" && a.placementSubjectKey === null),
    {
      message: "placement_evidence is a placed subject's evidence level; no_placement_yet is not_started with no placement",
      path: ["state"],
    },
  )
  .refine((a) => (a.discoveryArea !== "speech" && a.discoveryArea !== "sel") || a.placementSubjectKey === null, {
    message: "an academic speech/sel placement is never a Speech or SEL result",
    path: ["placementSubjectKey"],
  });

/**
 * `placementAreas` (family-learning-profile/2.1): reported subjects in
 * SUBJECT_IDS order, the five Discovery subjects always among them. Without a
 * served bank the area set is unknown, so no subject is reported only as
 * `no_placement_yet`.
 */
export const placementAreasSchema = z
  .object({
    version: z.literal(PLACEMENT_AREAS_VERSION),
    servedBank: z.object({ bankId: id, bankVersion: id }).strict().nullable(),
    areas: z.array(placementAreaSchema),
  })
  .strict()
  .refine(
    (p) => p.areas.every((a, i) => i === 0 || SUBJECT_IDS.indexOf(p.areas[i - 1].subject) < SUBJECT_IDS.indexOf(a.subject)),
    { message: "one row per subject, in SUBJECT_IDS order", path: ["areas"] },
  )
  .refine((p) => DISCOVERY_SUBJECT_IDS.every((subject) => p.areas.some((a) => a.subject === subject)), {
    message: `the Discovery subjects (${DISCOVERY_SUBJECT_IDS.join(", ")}) are always reported`,
    path: ["areas"],
  })
  .refine((p) => p.servedBank !== null || p.areas.every((a) => a.reason !== "no_placement_yet"), {
    message: "without a served bank no subject is reported as no_placement_yet",
    path: ["servedBank"],
  });

/* Measurement ------------------------------------------------------------ */

export const calibrationArtifactRefSchema = z
  .object({
    artifactId: id,
    key: id,
    version: id,
    digest: sha256Digest,
    scope: z.enum(CALIBRATION_ARTIFACT_SCOPES),
    approvedAt: rfc3339.optional(),
  })
  .strict();

/** Tolerance for "the artifact resolution divides the value" (5.5 / 0.5 = 11). */
const RESOLUTION_EPSILON = 1e-9;

function measurementClaimProblems(c: MeasurementClaim): string[] {
  const problems: string[] = [];
  const scaled = (SCALED_MEASUREMENT_CLAIM_KINDS as readonly string[]).includes(c.kind);
  if (c.value !== null && c.kind !== "point") problems.push("value is only for point claims");
  if (c.kind === "point") {
    if (c.value === null || c.lower === null || c.upper === null) {
      problems.push("a point carries value, lower and upper");
    } else if (c.lower > c.value || c.value > c.upper) {
      problems.push("a point requires lower ≤ value ≤ upper");
    } else {
      const steps = c.resolution === null ? c.value : c.value / c.resolution;
      if (Math.abs(steps - Math.round(steps)) > RESOLUTION_EPSILON) {
        problems.push("a fractional point needs an artifact resolution that divides it");
      }
    }
    if (c.artifact === null) {
      problems.push("a point requires a calibration artifact");
    } else if (c.artifact.scope === "production" && !c.artifact.approvedAt) {
      problems.push("a production artifact backs a point only once approved");
    }
  }
  if (c.kind === "range") {
    if (c.lower === null || c.upper === null) problems.push("a range carries lower and upper");
    else if (c.lower > c.upper) problems.push("a range requires lower ≤ upper");
    /* The point rule degrades to precision.bandLabel: a labelless range would render as "Not yet measured". */
    if (c.bandLabel === null) problems.push("a range carries its label");
  }
  if (!scaled && (c.lower !== null || c.upper !== null)) {
    problems.push(`${c.kind} claims carry no reporting-scale bounds`);
  }
  if ((c.unit !== null) !== scaled) problems.push("a unit is present exactly for point/range claims");
  if (c.resolution !== null && c.artifact === null) problems.push("a resolution comes from an artifact");
  if (c.kind === "policy_band" && c.bandLabel === null) problems.push("a policy band carries its label");
  if ((c.storedPolicyLevel !== null) !== (c.kind === "legacy_uncalibrated")) {
    problems.push("storedPolicyLevel is present exactly for legacy_uncalibrated claims");
  }
  if ((c.kind === "unmeasured" || c.kind === "legacy_uncalibrated") && c.artifact !== null) {
    problems.push(`${c.kind} claims carry no calibration artifact`);
  }
  if (c.kind === "unmeasured" && c.bandLabel !== null) problems.push("unmeasured claims carry no band label");
  return problems;
}

/**
 * Precision is honest: point ⇔ artifact + finite ordered bounds; ranges and
 * policy bands carry the label a degraded display shows; policy bands carry
 * no numbers.
 */
export const measurementClaimSchema = z
  .object({
    kind: z.enum(MEASUREMENT_CLAIM_KINDS),
    value: z.number().finite().nullable(),
    lower: z.number().finite().nullable(),
    upper: z.number().finite().nullable(),
    resolution: z.number().finite().positive().nullable(),
    unit: z.enum(MEASUREMENT_UNITS).nullable(),
    bandLabel: z.string().min(1).nullable(),
    storedPolicyLevel: z.string().min(1).nullable(),
    reason: reasonCode,
    artifact: calibrationArtifactRefSchema.nullable(),
  })
  .strict()
  .superRefine((c, ctx) => {
    for (const message of measurementClaimProblems(c)) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });

const supportedEvidenceSchema = z
  .object({
    attempted: count,
    helped: count,
    promptTypes: z.array(z.enum(SUPPORT_PROMPT_TYPES)),
    conditionKeys: z.array(catalogKey),
  })
  .strict()
  .refine((e) => e.helped <= e.attempted, { message: "helped cannot exceed attempted" });

export const subjectMeasurementSchema = z
  .object({
    subjectKey: id,
    area: z.enum(ACADEMIC_DISCOVERY_AREA_KEYS).nullable(),
    subdomain: z.enum(ELA_SUBDOMAIN_KEYS).optional(),
    basis: z.enum(MEASUREMENT_BASES),
    mode: z.enum(ESTIMATION_MODES),
    fallbackReason: reasonCode.optional(),
    theta: z.number().finite().nullable(),
    standardError: z.number().finite().min(0).nullable(),
    information: z.number().finite().min(0).nullable(),
    independentCount: count,
    supportedCount: count,
    distinctSkills: count,
    floorBound: z.boolean(),
    ceilingBound: z.boolean(),
    converged: z.boolean(),
    sufficiency: z
      .object({ level: evidenceSufficiencyLevelSchema, reasons: z.array(reasonCode), version: id })
      .strict(),
    claim: measurementClaimSchema,
    operational: z
      .object({
        band: operationalGradeBandSchema,
        policyVersion: id,
        clampedAtTarget: z.boolean(),
        clampedAtFloor: z.boolean(),
        shadow: z.object({ policyVersion: id, band: operationalGradeBandSchema }).strict().optional(),
      })
      .strict(),
    supportedEvidence: supportedEvidenceSchema,
    lineage: z
      .object({
        kernelVersion: id,
        estimatorVersion: id,
        sufficiencyVersion: id,
        bankId: id,
        bankVersion: id,
        bankContentHash: id.nullable(),
        seed: z.number().finite(),
        seedSource: z.enum(MEASUREMENT_SEED_SOURCES),
        /* K-T4: absent on records written before K-T4 (all English). */
        measuredInLanguage: languageCode.optional(),
      })
      .strict(),
  })
  .strict()
  /* Never borrows another subject: area/subdomain follow the subject key; ELA is per subdomain. */
  .refine(
    (m) => {
      const expected = academicAssignment(m.subjectKey);
      return (
        m.area === (expected?.area ?? null) &&
        m.subdomain === expected?.subdomain &&
        (m.area !== "ela" || m.subdomain !== undefined)
      );
    },
    { message: "area/subdomain must follow the subject key (academic areas only, ELA per subdomain)", path: ["area"] },
  )
  .refine((m) => m.basis === "estimated" || (m.theta === null && m.standardError === null), {
    message: "θ and SE exist only for an estimated basis",
    path: ["theta"],
  })
  .refine((m) => m.basis !== "estimated" || m.theta !== null, {
    message: "an estimated basis carries θ",
    path: ["theta"],
  })
  .refine(
    (m) =>
      m.claim.kind !== "point" ||
      (m.basis === "estimated" && m.standardError !== null && m.sufficiency.level === "sufficient"),
    { message: "a point claim needs an estimated θ with SE and sufficient evidence", path: ["claim"] },
  );

/* Speech / SEL sections --------------------------------------------------- */

/**
 * Runtime twin of the compile-time AssertNoAcademicKeys guard (any depth).
 * A preprocess step, because refinements only see the PARSED value — from
 * which `.strict()` has already dropped an unknown top-level `score` — while
 * the raw input still carries it. JSON Schema generation uses the inner
 * schema (its closed objects reject such keys structurally).
 */
function withoutAcademicKeys<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((raw, ctx) => {
    for (const path of findAcademicKeyPaths(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `academic key not allowed on a Speech/SEL section: ${path}`,
        path: path.replace(/^\$\.?/, "").split(/[.[\]]+/).filter(Boolean),
      });
    }
    return raw;
  }, schema);
}

const measureRefSchema = z
  .object({
    id,
    version: id,
    kind: z.enum(MEASURE_KINDS),
    yieldsGradeEquivalent: z.boolean().optional(),
  })
  .strict();

export const communicationProfileSchema = withoutAcademicKeys(
  z
    .object({
      measure: measureRefSchema,
      dimensions: z.array(
        z
          .object({
            key: z.enum(COMMUNICATION_DIMENSION_KEYS),
            level: catalogKey,
            note: z.string().min(1).optional(),
            independent: z.boolean(),
          })
          .strict(),
      ),
      accessMode: id,
      supports: z.array(z.string().min(1)),
      evidence: z
        .object({
          taskCount: count,
          sources: z.array(z.enum(COMMUNICATION_EVIDENCE_SOURCES)),
          assessedAt: rfc3339,
        })
        .strict(),
      gradeEquivalent: z.object({ value: id, measureId: id }).strict().optional(),
    })
    .strict()
    .refine((p) => uniqueValues(p.dimensions.map((d) => d.key)), {
      message: "one entry per communication dimension",
      path: ["dimensions"],
    })
    /* A grade equivalent only from a measure that yields one — and only that measure's. */
    .refine(
      (p) =>
        p.gradeEquivalent === undefined ||
        (p.measure.yieldsGradeEquivalent === true && p.gradeEquivalent.measureId === p.measure.id),
      { message: "gradeEquivalent requires measure.yieldsGradeEquivalent and the same measureId", path: ["gradeEquivalent"] },
    ),
);

const selSourceShape = { role: z.enum(SEL_SOURCE_ROLES), setting: z.enum(SEL_SETTINGS) };
/** A bare number (or percentage) smuggled into free text is a score. */
const BARE_NUMBER_RE = /^\s*[-+]?\d+(?:\.\d+)?\s*%?\s*$/;

export const selProfileSchema = withoutAcademicKeys(
  z
    .object({
      strengths: z.array(z.string().min(1)),
      skills: z.array(
        z
          .object({
            key: z.enum(SEL_SKILL_KEYS),
            description: z
              .string()
              .min(1)
              .refine((d) => !BARE_NUMBER_RE.test(d), { message: "an SEL description is never a number" })
              .nullable(),
            sources: z.array(z.object({ ...selSourceShape, observedAt: rfc3339 }).strict()),
            conflict: z
              .object({
                entries: z.array(z.object({ ...selSourceShape, description: z.string().min(1) }).strict()).min(2),
              })
              .strict()
              .optional(),
          })
          .strict(),
      ),
      supports: z.array(z.string().min(1)),
      observedAt: rfc3339,
      learnerTaskEvidence: z
        .object({ tasksResponded: count, bySkill: z.record(z.string().min(1), count) })
        .strict()
        .optional(),
    })
    .strict()
    .refine((p) => uniqueValues(p.skills.map((s) => s.key)), {
      message: "one entry per SEL skill",
      path: ["skills"],
    }),
);

export const reportedCommunicationSchema = withoutAcademicKeys(
  z
    .object({
      expressiveForms: z.array(z.string().min(1)),
      aacAvailable: z.boolean(),
      bySetting: z.array(
        z
          .object({
            setting: id,
            forms: z.array(z.string().min(1)),
            sourceRole: z.enum(REPORTED_COMMUNICATION_SOURCE_ROLES),
          })
          .strict(),
      ),
      receptiveNotes: z.string().optional(),
      languageOfInstruction: z.string().optional(),
      homeLanguage: z.string().optional(),
    })
    .strict(),
);

/* Family view 2.0 ---------------------------------------------------------- */

const familyCalibrationArtifactSchema = z
  .object({
    artifactId: id,
    scope: z.enum(CALIBRATION_ARTIFACT_SCOPES),
    approvedAt: rfc3339.optional(),
  })
  .strict();

export const familyAcademicPlacementV2Schema = z
  .object({
    subjectKey: id,
    targetGrade: z.string().min(1).nullable(),
    currentIndependentLevel: z.string().min(1).nullable(),
    currentSupportedLevel: z.string().min(1).nullable(),
    currentInstructionalLevel: z.string().min(1).nullable(),
    confidence: unitInterval.nullable(),
    evidenceSources: z.array(z.string()),
    calibration: z.enum(["point", "band"]),
    bandLabel: z.string().min(1).nullable(),
    exactGradeEquivalent: z.string().min(1).nullable(),
    precisionReason: z.string().min(1).nullable(),
    lastUpdatedAt: z.string().min(1).nullable(),
    precision: measurementClaimSchema,
    estimate: z.object({ independentCount: count, supportedCount: count, evidenceCount: count }).strict(),
    calibrationArtifact: familyCalibrationArtifactSchema.nullable(),
    evidence: z
      .object({
        assessedAt: rfc3339.nullable(),
        stale: z.boolean(),
        staleSince: rfc3339.nullable(),
        sufficiency: evidenceSufficiencyLevelSchema,
      })
      .strict(),
    supportedEvidence: z.object({ conditionKeys: z.array(catalogKey) }).strict().nullable(),
    baselineArea: z.enum(ACADEMIC_DISCOVERY_AREA_KEYS).nullable(),
    subdomain: z.enum(ELA_SUBDOMAIN_KEYS).optional(),
    source: z.enum(FAMILY_PLACEMENT_SOURCES),
    baselineScope: z.enum(BASELINE_SCOPES),
    /* K-T4: the language the placement was measured in; null when nothing was measured. */
    measuredInLanguage: languageCode.nullable().optional(),
  })
  .strict()
  /* A legacy umbrella `ela` key is the historical READING key (same rule as legacyInferredCoverage). */
  .refine(
    (p) => {
      const expected = academicAssignment(p.subjectKey);
      const subdomain = expected?.area === "ela" ? (expected.subdomain ?? "reading") : undefined;
      return p.baselineArea === (expected?.area ?? null) && p.subdomain === subdomain;
    },
    { message: "baselineArea/subdomain must follow the subject key (academic areas only)", path: ["baselineArea"] },
  )
  .refine((p) => (p.baselineScope === "in_blueprint") === (p.baselineArea !== null), {
    message: "in_blueprint exactly when the placement belongs to a Discovery area",
    path: ["baselineScope"],
  })
  .refine((p) => p.evidence.stale === (p.evidence.staleSince !== null), {
    message: "staleSince is present exactly when the evidence is stale",
    path: ["evidence", "staleSince"],
  })
  /* UI and server agree: a point on the wire satisfies THE point rule. */
  .refine((p) => p.precision.kind !== "point" || resolvePlacementPrecisionDisplay(p).kind === "point", {
    message: "a point claim must satisfy the point rule (artifact, approval, finite ordered bounds)",
    path: ["precision"],
  })
  /* 1.0 consumers read calibration/exactGradeEquivalent — they may never show a point 2.0 would not. */
  .refine((p) => p.calibration !== "point" || p.precision.kind === "point", {
    message: "calibration 'point' requires a point claim",
    path: ["calibration"],
  })
  .refine((p) => p.exactGradeEquivalent === null || p.calibration === "point", {
    message: "exactGradeEquivalent is nulled for band placements",
    path: ["exactGradeEquivalent"],
  })
  .refine(
    (p) =>
      (p.calibrationArtifact === null) === (p.precision.artifact === null) &&
      (p.calibrationArtifact === null ||
        (p.calibrationArtifact.artifactId === p.precision.artifact?.artifactId &&
          p.calibrationArtifact.scope === p.precision.artifact?.scope &&
          p.calibrationArtifact.approvedAt === p.precision.artifact?.approvedAt)),
    { message: "calibrationArtifact is the projection of precision.artifact", path: ["calibrationArtifact"] },
  );

/** Every family-view field but the version: 2.0 and 2.1 share it. */
const familyViewV2Fields = {
  learnerId: id,
  revisionId: id,
  profileVersion: count,
  revisionReason: id,
  exactEnrolledGrade: z.string().nullable(),
  normalizedAssessmentBand: z.string().nullable(),
  targetCurriculumGrade: z.string().nullable(),
  curriculumFramework: z.string().nullable(),
  assessmentMethod: z.string().nullable(),
  calibrationVersion: z.string().nullable(),
  academicPlacements: z.array(familyAcademicPlacementV2Schema),
  accessProfile: z.record(z.string(), z.unknown()),
  accommodations: z.array(z.unknown()),
  prerequisiteGaps: z.array(z.unknown()),
  communicationProfile: communicationProfileSchema.nullable(),
  reportedCommunication: reportedCommunicationSchema.nullable(),
  selProfile: selProfileSchema.nullable(),
  regulationSupports: z.array(z.unknown()),
  strengths: z.array(z.string()),
  interestsAndMotivators: z.array(z.string()),
  /* Required (a bare z.unknown() would make the key optional): the 1.0 wire always sends the array or null. */
  evidenceSufficiency: z.array(z.unknown()).nullable(),
  contradictions: z.array(z.unknown()),
  missingEvidence: z.array(z.unknown()),
  fieldProvenanceSummary: z.record(
    z.string(),
    z.object({ evidenceCount: count, sourceRoles: z.array(z.string()), contradiction: z.boolean() }).strict(),
  ),
  evidenceProvenance: z.array(z.unknown()),
  createdAt: rfc3339,
  effectiveAt: rfc3339,
  guardianReviewStatus: z.enum(GUARDIAN_REVIEW_STATUSES),
  guardianAcknowledgement: z
    .object({ decision: id, actorUserId: id, actorRole: id, note: z.string().nullable(), at: rfc3339 })
    .strict()
    .nullable(),
  professionalReviewStatus: z.enum(PROFESSIONAL_REVIEW_STATUSES),
  newerPendingRevision: z.object({ revisionId: id, profileVersion: count }).strict().nullable(),
  assessment: z.object({ assessedAt: rfc3339, startedAt: rfc3339.optional() }).strict().nullable(),
  discovery: discoveryBundleCoverageSchema,
  newerRevisions: z
    .object({
      newestPending: z.object({ revisionId: id, profileVersion: count, createdAt: rfc3339 }).strict().nullable(),
      newerNonGoverningCount: count,
    })
    .strict(),
  authorization: z.object({ audience: z.enum(FAMILY_VIEW_AUDIENCES), fingerprint: grantFingerprint }).strict(),
};

/** The cross-field rules every 2.x family view obeys. */
/**
 * The declared return type keeps the view's parsed type. Without it, `.refine`
 * resolves through the `ZodTypeAny` constraint and every parse of a 2.x view
 * comes back as `any` (and `SchemaParsesAs` checks nothing).
 */
function refineFamilyViewV2<T extends z.ZodTypeAny>(schema: T): z.ZodType<z.output<T>, z.ZodTypeDef, z.input<T>> {
  return schema
    .refine((v: FamilyLearningProfileViewV2) => uniqueValues(v.academicPlacements.map((p) => p.subjectKey)), {
      message: "one placement per subject key",
      path: ["academicPlacements"],
    })
    .refine(
      (v: FamilyLearningProfileViewV2) => {
        const pending = v.newerRevisions.newestPending;
        const legacy = v.newerPendingRevision;
        if (pending === null || legacy === null) return pending === legacy;
        return pending.revisionId === legacy.revisionId && pending.profileVersion === legacy.profileVersion;
      },
      { message: "newerPendingRevision mirrors newerRevisions.newestPending", path: ["newerPendingRevision"] },
    )
    .refine(
      (v: FamilyLearningProfileViewV2) =>
        v.newerRevisions.newestPending === null ||
        (v.newerRevisions.newestPending.profileVersion > v.profileVersion &&
          v.newerRevisions.newerNonGoverningCount >= 1),
      { message: "a newer pending revision is newer than the governing one and counted", path: ["newerRevisions"] },
    );
}

/** Field-by-field equality of two placement-area lists (key order never matters). */
function samePlacementAreas(a: readonly PlacementAreas["areas"][number][], b: readonly PlacementAreas["areas"][number][]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (x, i) =>
        x.subject === b[i].subject &&
        x.discoveryArea === b[i].discoveryArea &&
        x.subdomain === b[i].subdomain &&
        x.state === b[i].state &&
        x.reason === b[i].reason &&
        x.placementSubjectKey === b[i].placementSubjectKey,
    )
  );
}

export const familyLearningProfileViewV2Schema = refineFamilyViewV2(
  z.object({ familyViewVersion: z.literal(FAMILY_VIEW_VERSION_2), ...familyViewV2Fields }).strict(),
);

/**
 * family-learning-profile/2.1 (V1.7, BK-F3): the 2.0 view plus
 * `placementAreas`, which must be exactly what THE rule
 * (`derivePlacementAreas`) gives over this view's own `discovery` and
 * `academicPlacements` plus the bank-only subjects it reports. So the rows
 * agree with the Discovery coverage, every placement key names a placement,
 * and a placed subject is never reported as having none.
 */
export const familyLearningProfileViewV2_1Schema = refineFamilyViewV2(
  z
    .object({
      familyViewVersion: z.literal(FAMILY_VIEW_VERSION_2_1),
      ...familyViewV2Fields,
      placementAreas: placementAreasSchema,
    })
    .strict(),
).refine(
  (v: FamilyLearningProfileViewV2_1) => {
    const expected = derivePlacementAreas({
      discoveryAreas: v.discovery.areas,
      placements: v.academicPlacements,
      bankSubjects: v.placementAreas.areas.filter((a) => a.reason === "no_placement_yet").map((a) => a.subject),
    });
    return samePlacementAreas(expected, v.placementAreas.areas);
  },
  {
    message: "placementAreas must follow derivePlacementAreas over this view's discovery and placements",
    path: ["placementAreas", "areas"],
  },
);

/* Care-team view ------------------------------------------------------------ */

/* Speech/SEL areas never carry a class target or instructional start (no Speech/SEL grade). */
const roleScopedAreaSchema = (key: DiscoveryAreaKey) => {
  const level = (ACADEMIC_DISCOVERY_AREA_KEYS as readonly string[]).includes(key)
    ? z.string().min(1).nullable()
    : z.null();
  return z
    .object({
      key: z.literal(key),
      classTarget: level,
      instructionalStart: level,
      supports: z.array(z.string().min(1)),
      evidence: z.object({ assessedAt: rfc3339.nullable(), state: coverageStateSchema }).strict(),
    })
    .strict();
};

export const roleScopedPlacementSummarySchema = z
  .object({
    role: z.enum(CARE_TEAM_ROLES),
    learnerLabel: id,
    revisionId: id,
    profileVersion: count,
    approvedAt: rfc3339.nullable(),
    areas: z.tuple([
      roleScopedAreaSchema("math"),
      roleScopedAreaSchema("ela"),
      roleScopedAreaSchema("speech"),
      roleScopedAreaSchema("sel"),
    ]),
    communication: z
      .object({
        dimensions: z.array(z.object({ key: z.enum(COMMUNICATION_DIMENSION_KEYS), level: catalogKey }).strict()),
        accessMode: z.string().min(1).nullable(),
        measureId: id.nullable(),
      })
      .strict()
      .nullable(),
    sel: z
      .object({ supports: z.array(z.string().min(1)), strengths: z.array(z.string().min(1)).nullable() })
      .strict()
      .nullable(),
    readingDemand: z.string().min(1).nullable(),
    omitted: z.array(z.enum(OMITTED_GROUPS)),
    authorization: z.object({ audience: z.enum(CARE_TEAM_ROLES), fingerprint: grantFingerprint }).strict(),
  })
  .strict()
  .refine((s) => uniqueValues(s.omitted), { message: "omitted groups are unique", path: ["omitted"] })
  .refine((s) => s.authorization.audience === s.role, {
    message: "the echoed role is the proven audience",
    path: ["authorization", "audience"],
  })
  /* v1 (contract §7): these groups are withheld from every care-team role, so their locked rows always render. */
  .refine((s) => CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS.every((g) => s.omitted.includes(g)), {
    message: `every care-team summary lists ${CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS.join(", ")} as omitted (v1)`,
    path: ["omitted"],
  })
  /* Caregiver is supports-only in v1 (design 1j). */
  .refine(
    (s) =>
      s.role !== "caregiver" ||
      (s.omitted.includes("academic_levels") &&
        s.areas.every((a) => a.classTarget === null && a.instructionalStart === null)),
    { message: "a caregiver summary omits academic_levels and carries no class target or instructional start", path: ["omitted"] },
  )
  /* An omitted group is actually withheld — never listed as locked while still present. */
  .refine(
    (s) =>
      !s.omitted.includes("academic_levels") ||
      s.areas.every((a) => a.classTarget === null && a.instructionalStart === null),
    { message: "academic_levels is omitted, so no area carries a class target or instructional start", path: ["areas"] },
  )
  .refine(
    (s) => !s.omitted.includes("communication_dimensions") || s.communication === null || s.communication.dimensions.length === 0,
    { message: "communication_dimensions is omitted, so no dimension is present", path: ["communication"] },
  );

/* Instructional context ---------------------------------------------------- */

const accessPlanSchema = z
  .object({
    languageComplexity: operationalGradeBandSchema,
    readingDemand: operationalGradeBandSchema,
    visualSupport: z.enum(ACCESS_SUPPORT_LEVELS),
    audioSupport: z.boolean(),
    responseMode: z.enum(ACCESS_PLAN_RESPONSE_MODES),
    choiceCount: z.number().int().min(1),
    stepSize: z.enum(ACCESS_STEP_SIZES),
    examplesRequired: count,
    hintPolicy: z.enum(ACCESS_HINT_POLICIES),
    promptHierarchy: z.array(id),
    breakPolicy: z.enum(ACCESS_BREAK_POLICIES),
    estimatedSessionLengthMinutes: z.number().finite().positive(),
    scaffoldLevel: z.enum(ACCESS_SCAFFOLD_TIERS),
  })
  .strict();

export const subjectInstructionalContextSchema = z
  .object({
    contractVersion: z.literal(INSTRUCTIONAL_CONTEXT_CONTRACT_VERSION),
    fingerprint: sha256Digest,
    governedProfileRevisionId: id.nullable(),
    profileVersion: count.nullable(),
    subjectRequested: z.string().min(1).max(128),
    subjectCanonical: subjectIdSchema.nullable(),
    area: z.enum(DISCOVERY_AREA_KEYS).nullable(),
    subdomain: z.enum(ELA_SUBDOMAIN_KEYS).nullable(),
    classObjective: z
      .object({
        enrolledGrade: operationalGradeBandSchema.nullable(),
        targetCurriculumGrade: operationalGradeBandSchema.nullable(),
        curriculumFramework: id.nullable(),
      })
      .strict(),
    academic: z
      .object({
        state: z.enum(INSTRUCTIONAL_ACADEMIC_STATES),
        independentBand: operationalGradeBandSchema.nullable(),
        supportedBand: operationalGradeBandSchema.nullable(),
        instructionalBand: operationalGradeBandSchema.nullable(),
        claimKind: z.enum(MEASUREMENT_CLAIM_KINDS).nullable(),
        assessedAt: rfc3339.nullable(),
        sufficiency: evidenceSufficiencyLevelSchema.nullable(),
      })
      .strict(),
    operational: z
      .object({
        deliveryBand: operationalGradeBandSchema.nullable(),
        deliveryBandSource: z.enum(DELIVERY_BAND_SOURCES),
        readingDemandBand: operationalGradeBandSchema.nullable(),
        languageComplexity: operationalGradeBandSchema.nullable(),
        policyVersion: id,
      })
      .strict(),
    access: z
      .object({
        supports: z.array(catalogKey),
        responseModes: z.array(z.enum(ACCESS_PLAN_RESPONSE_MODES)),
        audioSupport: z.boolean(),
        accessPlan: accessPlanSchema.nullable(),
      })
      .strict(),
    communication: z
      .object({
        state: z.enum(NON_ACADEMIC_CONTEXT_STATES),
        accessMode: z.string().min(1).nullable(),
        supports: z.array(z.string().min(1)),
      })
      .strict(),
    sel: z
      .object({
        state: z.enum(NON_ACADEMIC_CONTEXT_STATES),
        supports: z.array(z.string().min(1)),
        strengths: z.array(z.string().min(1)),
      })
      .strict(),
    missingEvidence: z.array(z.enum(DISCOVERY_SECTION_KEYS)),
  })
  .strict()
  .superRefine((c, ctx) => {
    for (const issue of instructionalContextIssues(c)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${issue.code}: ${issue.detail}`,
        path: issue.path.split("."),
      });
    }
  });

/**
 * Compile-time: a value a schema accepts is usable as its TypeScript contract
 * (`z.output` assignable to the interface). The V1.6 schemas are deliberately
 * NARROWER than their interfaces (4-tuples, literal area keys, closed
 * vocabularies), so only this direction is asserted — but a key the schema
 * leaves optional where the interface requires it (a bare `z.unknown()`), or
 * a widened field, fails to compile.
 */
export type SchemaParsesAs<S extends z.ZodTypeAny, T> = [z.output<S>] extends [T] ? true : false;

export const V1_6_SCHEMAS_PARSE_AS_CONTRACT_TYPES: {
  DiscoveryBundleCoverage: SchemaParsesAs<typeof discoveryBundleCoverageSchema, DiscoveryBundleCoverage>;
  CalibrationArtifactRef: SchemaParsesAs<typeof calibrationArtifactRefSchema, CalibrationArtifactRef>;
  MeasurementClaim: SchemaParsesAs<typeof measurementClaimSchema, MeasurementClaim>;
  SubjectMeasurement: SchemaParsesAs<typeof subjectMeasurementSchema, SubjectMeasurement>;
  CommunicationProfile: SchemaParsesAs<typeof communicationProfileSchema, CommunicationProfile>;
  SelProfile: SchemaParsesAs<typeof selProfileSchema, SelProfile>;
  ReportedCommunication: SchemaParsesAs<typeof reportedCommunicationSchema, ReportedCommunication>;
  FamilyAcademicPlacementV2: SchemaParsesAs<typeof familyAcademicPlacementV2Schema, FamilyAcademicPlacementV2>;
  FamilyLearningProfileViewV2: SchemaParsesAs<typeof familyLearningProfileViewV2Schema, FamilyLearningProfileViewV2>;
  PlacementAreas: SchemaParsesAs<typeof placementAreasSchema, PlacementAreas>;
  FamilyLearningProfileViewV2_1: SchemaParsesAs<typeof familyLearningProfileViewV2_1Schema, FamilyLearningProfileViewV2_1>;
  RoleScopedPlacementSummary: SchemaParsesAs<typeof roleScopedPlacementSummarySchema, RoleScopedPlacementSummary>;
  SubjectInstructionalContext: SchemaParsesAs<typeof subjectInstructionalContextSchema, SubjectInstructionalContext>;
} = {
  DiscoveryBundleCoverage: true,
  CalibrationArtifactRef: true,
  MeasurementClaim: true,
  SubjectMeasurement: true,
  CommunicationProfile: true,
  SelProfile: true,
  ReportedCommunication: true,
  FamilyAcademicPlacementV2: true,
  FamilyLearningProfileViewV2: true,
  PlacementAreas: true,
  FamilyLearningProfileViewV2_1: true,
  RoleScopedPlacementSummary: true,
  SubjectInstructionalContext: true,
};

/** True only for `any`: `0 extends 1 & T` holds for nothing else. */
type IsAny<T> = 0 extends 1 & T ? true : false;

/**
 * `SchemaParsesAs` is vacuously true when a schema parses to `any`. The refined
 * 2.x family views go through a generic helper, so pin that their parsed types
 * survive it: every entry must be `false`.
 */
export const FAMILY_VIEW_SCHEMAS_KEEP_THEIR_TYPES: {
  FamilyLearningProfileViewV2: IsAny<z.output<typeof familyLearningProfileViewV2Schema>>;
  FamilyLearningProfileViewV2_1: IsAny<z.output<typeof familyLearningProfileViewV2_1Schema>>;
  PlacementAreaRows: IsAny<z.output<typeof familyLearningProfileViewV2_1Schema>["placementAreas"]["areas"]>;
} = { FamilyLearningProfileViewV2: false, FamilyLearningProfileViewV2_1: false, PlacementAreaRows: false };

/* ---------------------- Lesson journey (lesson-journey.ts) ---------------------- */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const teacherMaterialExcerptSchema = z
  .object({
    kind: z.enum(TEACHER_MATERIAL_KINDS),
    text: z.string().min(1).max(TEACHER_MATERIAL_MAX_EXCERPT_CHARS),
    anchor: z
      .object({
        documentId: id,
        page: z.number().int().nonnegative().nullable(),
        section: z.string().max(200).nullable(),
      })
      .strict(),
    unitId: id,
    objectiveId: id.nullable(),
    contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .strict();

export const teacherMaterialResponseSchema = z
  .object({
    unitId: id,
    objectiveId: id.nullable(),
    excerpts: z.array(teacherMaterialExcerptSchema).max(TEACHER_MATERIAL_MAX_EXCERPTS),
    sourceVersionId: id.nullable(),
    degradedReason: z.enum(TEACHER_MATERIAL_DEGRADED_REASONS).nullable(),
  })
  .strict();

export const instructionalTargetResponseSchema = z
  .object({
    learnerId: id,
    subject: z.string().min(1),
    source: z.string().min(1).nullable(),
    steers: z.boolean(),
    objectiveId: id.nullable(),
    objectiveText: z.string().min(1).nullable(),
    unitId: id.nullable(),
    unitTitle: z.string().min(1).nullable(),
    skillIds: z.array(id),
    binding: z.enum(INSTRUCTIONAL_TARGET_BINDINGS),
    classClaimAllowed: z.boolean(),
    pacingWeekStart: isoDate.nullable(),
    degradedReason: z.string().min(1).nullable(),
  })
  .strict();

export const learnerHistoryForGenerationSchema = z
  .object({
    masteryBand: z.enum(MASTERY_BANDS),
    masteryTrend: z.enum(MASTERY_TRENDS),
    recentMisconceptions: z.array(z.string().regex(LEARNER_HISTORY_MISCONCEPTION_CODE_RE)).max(LEARNER_HISTORY_MAX_MISCONCEPTIONS),
  })
  .strict();

export const curriculumSourceHonestySchema = z
  .object({
    state: z.enum(CURRICULUM_HONESTY_STATES),
    fallbackUsed: z.boolean(),
    standardsStandIn: z.object({ framework: z.string().min(1), reason: z.string().min(1) }).strict().nullable(),
    unverifiedStandards: z.array(z.string().min(1)),
  })
  .strict();

export const objectiveCoverageLearningSchema = z
  .object({
    gradedAttempts: z.number().int().nonnegative(),
    independentCorrect: z.number().int().nonnegative(),
    learningStatus: z.enum(OBJECTIVE_LEARNING_STATUSES),
  })
  .strict();

export const classObjectiveStatusSignalMetadataSchema = z
  .object({
    subjectKey: z.string().min(1),
    objectiveId: id,
    objectiveText: z.string().min(1).max(500),
    weekOf: isoDate,
    coverageState: z.enum(CLASS_OBJECTIVE_COVERAGE_STATES),
    learningStatus: z.enum(OBJECTIVE_LEARNING_STATUSES),
    coverageSource: z.string().min(1),
  })
  .strict();

export const curriculumSourceFallbackSignalMetadataSchema = z
  .object({
    subjectKey: z.string().min(1),
    fallbackKind: z.enum(CURRICULUM_FALLBACK_KINDS),
    unmappedObjectiveCount: z.number().int().nonnegative().nullable(),
    schoolEnrolled: z.boolean(),
  })
  .strict();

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
  EvaluationSuiteRef: evaluationSuiteRefSchema,
  PrivateHoldoutRef: privateHoldoutRefSchema,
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
  LessonCompletionObservation: lessonCompletionObservationSchema,
  BrainStateCommand: brainStateCommandSchema,
  CurriculumAuthorityRecord: curriculumAuthorityRecordSchema,
  CurriculumAuthorityCoverage: curriculumAuthorityCoverageSchema,
  CurriculumAuthorityResolution: curriculumAuthorityResolutionSchema,
  AivoTutorTrainingExample: aivoTutorTrainingExampleSchema,
  CurriculumCrosswalkRecord: curriculumCrosswalkRecordSchema,
  StandardRef: standardRefSchema,
  LearnerInteractionEventV2: learnerInteractionEventV2Schema,
  LearnerSkillMemoryState: learnerSkillMemoryStateSchema,
  LearnerMisconceptionHypothesis: learnerMisconceptionHypothesisSchema,
  MisconceptionRemediationRecipe: misconceptionRemediationRecipeSchema,
  LanguageContext: languageContextSchema,
  GroundingReceipt: groundingReceiptSchema,
  DiscoveryBundleCoverage: discoveryBundleCoverageSchema,
  MeasurementClaim: measurementClaimSchema,
  SubjectMeasurement: subjectMeasurementSchema,
  CommunicationProfile: communicationProfileSchema,
  SelProfile: selProfileSchema,
  FamilyLearningProfileView: familyLearningProfileViewV2Schema,
  RoleScopedPlacementSummary: roleScopedPlacementSummarySchema,
  SubjectInstructionalContext: subjectInstructionalContextSchema,
  PlacementAreas: placementAreasSchema,
  FamilyLearningProfileViewV2_1: familyLearningProfileViewV2_1Schema,
  TeacherMaterialResponse: teacherMaterialResponseSchema,
  InstructionalTargetResponse: instructionalTargetResponseSchema,
  LearnerHistoryForGeneration: learnerHistoryForGenerationSchema,
  CurriculumSourceHonesty: curriculumSourceHonestySchema,
  ObjectiveCoverageLearning: objectiveCoverageLearningSchema,
  ClassObjectiveStatusSignalMetadata: classObjectiveStatusSignalMetadataSchema,
  CurriculumSourceFallbackSignalMetadata: curriculumSourceFallbackSignalMetadataSchema,
  // Learner support (contracts 1.8.0): schemas live in ./learner-support-schema.ts.
  LearnerSupportProfile: learnerSupportProfileSchema,
  LearnerPresentation: learnerPresentationSchema,
  SupportContext: supportContextWireSchema,
  TrialRecord: trialRecordSchema,
  AdultAlert: adultAlertSchema,
  ...LESSON_VIDEO_CONTRACT_SCHEMAS,
} as const;

export {
  adultAlertSchema,
  domainPlacementSchema,
  learnerPresentationSchema,
  learnerSupportProfileSchema,
  supportContextWireSchema,
  trialRecordSchema,
  LEARNER_SUPPORT_SCHEMAS_PARSE_AS_CONTRACT_TYPES,
} from "./learner-support-schema.js";

export type ContractName = keyof typeof CONTRACT_SCHEMAS;
