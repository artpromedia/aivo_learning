/**
 * Golden fixtures — one valid instance per contract, exported for product-lane
 * integration tests. These represent the real contract shape, including
 * honest non-success states (see `unavailableStateEnvelopeFixture` and the
 * degraded capability inside the tutor pack), not idealized fake success.
 *
 * Fixture timestamps are fixed historical values on purpose: fixtures must be
 * byte-stable so contract compatibility tests are deterministic.
 */

import type {
  AccessBarrierEvent,
  AssessmentEvidence,
} from "./assessment.js";
import type {
  LearnerGoalProgressState,
  LearnerSkillState,
  LearnerRubricState,
} from "./learner-state.js";
import type {
  ActionCandidate,
  AdaptivePolicyOutcome,
  AppliedDecisionReceipt,
  NextBestLearningActionDecision,
} from "./policy.js";
import type {
  ModelDeploymentBinding,
  ModelScorecardRef,
} from "./model-plane.js";
import type { TutorCapabilityPack } from "./tutor-capability-pack.js";
import type {
  TrainingCampaignRecord,
  TrainingDatasetManifestRecord,
  TrainingSourceRecord,
} from "./model-program.js";
import type {
  AivoDeploymentQualification,
  AivoEduCoreArtifact,
  AivoModelCard,
  AivoModelLineage,
  AivoQuantizationReport,
  AivoTrainingStageReceipt,
  BaseModelApproval,
  BaseModelCandidate,
  BaseModelCompatibilityReport,
  BaseModelSecurityReview,
  BaseModelSnapshot,
  BaseModelTerms,
  CandidateBakeOff,
  CandidateComparisonReport,
  GpuExecutionProfile,
  ModelCandidateEvaluation,
  ModelCapacitySnapshot,
  ModelRoutingPolicy,
  ModelRoutingReceipt,
  ModelSelectionDecision,
  ModelTrainingRecipe,
} from "./educore-production.js";
import type {
  ApiErrorEnvelope,
  UnavailableStateEnvelope,
} from "./envelopes.js";
import type {
  BrainIdentity,
  CapabilityReadiness,
  ContentArtifactRef,
  CurriculumNodeRef,
  GovernedProfileRevisionRef,
  ObservedStateCheckpointRef,
  VersionPins,
} from "./refs.js";
import type { PurposeGrant } from "./privacy.js";
import type {
  TutorAgentActionCandidate,
  TutorAgentDecision,
  TutorAgentObservation,
  TutorAgentOutcome,
  TutorAgentProfile,
  TutorAgentReadiness,
  TutorAgentScorecard,
  TutorAgentToolCall,
  TutorAgentToolResult,
  TutorAgentTrainingExample,
  TutorAgentTrajectory,
  TutorAgentTurnEnvelope,
} from "./tutor-agent.js";
import { CONTRACT_VERSION } from "./version.js";

export const versionPinsFixture: VersionPins = {
  /* composeBrainRevisionId("5f0c9e2a-...-brainstate", 7) */
  brainRevisionId: "5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55@v7",
  /* uuid of the approved learner_adaptive_profiles revision */
  governedProfileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
  observedStateVersion: 42,
  curriculumVersion: "curr_2026.07",
  accessPlanVersion: "aplan_000007",
  policyVersion: "policy_1.3.0",
};

export const brainIdentityFixture: BrainIdentity = {
  brainStateId: "5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55",
  brainVersion: 7,
  brainApprovalStatus: "approved",
  profileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
};

export const governedProfileRevisionRefFixture: GovernedProfileRevisionRef = {
  learnerId: "lrn_01hzy2xq77",
  governedProfileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
  profileVersion: 3,
  status: "approved",
  bundleSnapshotId: "1c7b8d90-44e2-4f6a-8a3b-d5e6f7081234",
  reviewedAt: "2026-07-14T09:30:00Z",
};

export const observedStateCheckpointRefFixture: ObservedStateCheckpointRef = {
  learnerId: "lrn_01hzy2xq77",
  checkpointId: "oscp_01hzy4a0d3",
  observedStateVersion: 42,
  capturedAt: "2026-07-14T09:31:12Z",
};

export const curriculumNodeRefFixture: CurriculumNodeRef = {
  nodeId: "skill_math_frac_equiv_01",
  nodeKind: "skill",
  subjectId: "math",
  curriculumVersion: "curr_2026.07",
};

export const contentArtifactRefFixture: ContentArtifactRef = {
  artifactId: "art_lesson_frac_equiv_v3",
  artifactVersion: "3",
  sha256:
    "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  sourceKind: "authored",
  licenseRef: "lic_aivo_internal_2026",
};

export const capabilityReadinessFixture: CapabilityReadiness = {
  capabilityId: "nova.lesson-delivery.math",
  state: "ready",
  reasonCodes: [],
  computedAt: "2026-07-14T09:00:00Z",
};

export const assessmentEvidenceFixture: AssessmentEvidence = {
  evidenceId: "evd_01hzy4qb1x",
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  subjectId: "math",
  skillIds: ["skill_math_frac_equiv_01"],
  channel: "independent",
  responseMode: "touch",
  capturedAt: "2026-07-14T09:32:41Z",
  sessionId: "ses_01hzy4p0k8",
  itemRef: {
    bankId: "bank_math_g4_2026r2",
    itemId: "item_frac_equiv_0132",
    itemVersion: "2",
  },
  outcome: "correct",
  rawScore: 1,
  scoringEligible: true,
  accessBarrierEventIds: [],
  attribution: { assisted: false },
  pins: {
    brainRevisionId: "brev_01hzy3e8k2",
    curriculumVersion: "curr_2026.07",
    accessPlanVersion: "aplan_000007",
  },
};

/** Supported-channel evidence: assisted, excluded from ability estimation. */
export const supportedEvidenceFixture: AssessmentEvidence = {
  ...assessmentEvidenceFixture,
  evidenceId: "evd_01hzy4qc9z",
  channel: "supported",
  outcome: "not-scored",
  rawScore: undefined,
  itemRef: undefined,
  scoringEligible: false,
  attribution: { assisted: true, actorRole: "aide", coView: false },
};

export const accessBarrierEventFixture: AccessBarrierEvent = {
  eventId: "abe_01hzy4r2m4",
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  sessionId: "ses_01hzy4p0k8",
  occurredAt: "2026-07-14T09:35:02Z",
  barrierKind: "device-failure",
  responseMode: "aac",
  excludedEvidenceIds: ["evd_01hzy4qd44"],
  note: "AAC device battery died mid-item; item excluded and re-queued.",
};

export const learnerSkillStateFixture: LearnerSkillState = {
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  subjectId: "math",
  skillId: "ccss.math.4.nf.a.1",
  pMastery: 0.71,
  theta: 0.8954,
  pInit: 0.35,
  nObs: 17,
  independentObs: 14,
  supportedObs: 3,
  accessBarrierCount: 1,
  lastIndependentAt: "2026-07-14T09:32:41Z",
  lastSupportedAt: "2026-07-10T15:04:22Z",
  uncertainty: 0.2138,
  masteredIndependently: false,
  masteredWithSupport: true,
  trend: "rising",
  recentP: [0.58, 0.62, 0.66, 0.69, 0.71],
  modelVersion: "bkt-v1",
  calibrationVersion: "bkt-v1-cal-2026-07",
  observedStateVersion: 42,
  computedAt: "2026-07-14T09:32:45Z",
};

export const learnerGoalProgressStateFixture: LearnerGoalProgressState = {
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  goalId: "goal_speech_multiword_req_02",
  domain: "speech",
  current: { kind: "frequency", value: 6, unit: "per-session" },
  baseline: { kind: "frequency", value: 2, unit: "per-session" },
  target: { kind: "frequency", value: 8, unit: "per-session" },
  status: "progressing",
  evidenceChannel: "independent",
  observedStateVersion: 42,
  computedAt: "2026-07-14T09:40:00Z",
};

export const learnerRubricStateFixture: LearnerRubricState = {
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  rubricId: "rub_narrative_writing_g4_v2",
  artifactId: "sub_essay_01hzy_seed",
  dimensions: [
    { dimensionId: "ideas", level: 2, levelMax: 3, scaleLabels: ["beginning", "developing", "proficient", "advanced"] },
    { dimensionId: "organization", level: 1, levelMax: 3, scaleLabels: ["beginning", "developing", "proficient", "advanced"] },
    { dimensionId: "conventions", level: 3, levelMax: 3, scaleLabels: ["beginning", "developing", "proficient", "advanced"] },
  ],
  evidenceChannel: "independent",
  scoredBy: "usr_teacher_0091",
  computedAt: "2026-07-14T09:40:00Z",
};

export const actionCandidateFixture: ActionCandidate = {
  candidateId: "cand_lesson_frac_equiv_v3",
  actionKind: "lesson",
  tutorKey: "nova",
  subjectId: "math",
  curriculumNodeRef: curriculumNodeRefFixture,
  contentArtifactRef: contentArtifactRefFixture,
  hardConstraintResults: [
    { constraintId: "hc_prereq_frac_intro", kind: "prerequisite", passed: true },
    { constraintId: "hc_access_plan_aplan_000007", kind: "access-plan", passed: true },
    { constraintId: "hc_entitlement_math", kind: "entitlement", passed: true },
    { constraintId: "hc_content_approval", kind: "content-approval", passed: true },
    { constraintId: "hc_session_limit", kind: "session-limit", passed: true },
  ],
  eligible: true,
  score: 0.82,
  scoreComponents: {
    masteryFit: 0.9,
    recencyBalance: 0.7,
    learnerPreference: 0.85,
  },
};

/** A candidate honestly excluded by a failed hard constraint. */
export const ineligibleCandidateFixture: ActionCandidate = {
  candidateId: "cand_probe_frac_g5",
  actionKind: "assessment-probe",
  tutorKey: "nova",
  subjectId: "math",
  hardConstraintResults: [
    {
      constraintId: "hc_prereq_frac_equiv",
      kind: "prerequisite",
      passed: false,
      reasonCode: "prerequisite-not-met",
    },
  ],
  eligible: false,
};

export const nextBestLearningActionDecisionFixture: NextBestLearningActionDecision =
  {
    decisionId: "nba_01hzy4s7t6",
    tenantId: "ten_district_0114",
    learnerId: "lrn_01hzy2xq77",
    sessionId: "ses_01hzy4p0k8",
    decidedAt: "2026-07-14T09:33:00Z",
    candidates: [actionCandidateFixture, ineligibleCandidateFixture],
    selectedCandidateId: "cand_lesson_frac_equiv_v3",
    selectionMethod: "deterministic-scorer",
    reasonCodes: ["mastery-fit", "prereqs-satisfied"],
    pins: versionPinsFixture,
  };

export const adaptivePolicyOutcomeFixture: AdaptivePolicyOutcome = {
  outcomeId: "apo_01hzy5b2c8",
  decisionId: "nba_01hzy4s7t6",
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  observedAt: "2026-07-14T09:52:10Z",
  outcomeKind: "completed",
  rewardSignals: [
    { kind: "mastery-gain", value: 0.12 },
    { kind: "productive-engagement", value: 0.4 },
  ],
  evidenceIds: ["evd_01hzy4qb1x"],
  policyVersion: "policy_1.3.0",
};

export const appliedDecisionReceiptFixture: AppliedDecisionReceipt = {
  receiptId: "rcpt_01hzy4s9e1",
  decisionId: "nba_01hzy4s7t6",
  tenantId: "ten_district_0114",
  appliedBy: "learning-svc",
  appliedAt: "2026-07-14T09:33:01Z",
  durableState: {
    store: "learning-svc.postgres",
    key: "session_plan:ses_01hzy4p0k8:step:4",
    version: "txn_88214412",
  },
  confirmed: true,
};

export const modelScorecardRefFixture: ModelScorecardRef = {
  scorecardId: "scorecard_kt_bkt_1_2_0_realeval_07",
  modelId: "aivo-kt",
  modelVersion: "bkt-1.2.0",
  evaluatedAt: "2026-07-01T04:12:00Z",
  dataOrigin: "real",
  datasetManifestIds: ["dsm_kt_train_2026q2", "dsm_kt_holdout_2026q2"],
};

export const modelDeploymentBindingFixture: ModelDeploymentBinding = {
  deploymentId: "dep_kt_bkt_1_2_0_prod_03",
  modelId: "aivo-kt",
  modelVersion: "bkt-1.2.0",
  artifactDigest:
    "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b",
  stage: "production",
  scorecard: modelScorecardRefFixture,
  gatewayRoute: "model-serving-svc:/v1/kt/estimate",
  activatedAt: "2026-07-02T00:00:00Z",
  rollbackDeploymentId: "dep_kt_bkt_1_1_4_prod_02",
};

export const trainingSourceRecordFixture: TrainingSourceRecord = {
  sourceKey: "repo:instructional-seeds",
  sourceClass: "repository_owned",
  title: "Repository-owned instructional seed corpus",
  rightsHolder: "AIVO Learning",
  licenseIdentifier: "commercial-grant",
  licenseSnapshot: {
    licenseIdentifier: "commercial-grant",
    attestationReference: "AIVO-OWNER-ATTEST-2026-001",
    retrievedAt: "2026-08-01T00:00:00Z",
  },
  agreementReference: "AIVO-OWNER-ATTEST-2026-001",
  tombstoned: false,
};

export const trainingDatasetManifestRecordFixture: TrainingDatasetManifestRecord = {
  manifestId: "dsm_educore_bootstrap_v1",
  datasetName: "educore-bootstrap",
  version: 1,
  manifestDigest:
    "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  dataOrigin: "synthetic",
  status: "approved",
  containsRevokedSource: false,
};

export const trainingCampaignRecordFixture: TrainingCampaignRecord = {
  campaignId: "tc_educore_pipeline_proof_01",
  campaignName: "educore-pipeline-proof",
  familyMember: "aivo-educore",
  modelVersion: "0.1.0-proof",
  track: "track-b",
  status: "draft",
  configDigest:
    "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
  evalSuiteVersion: "edu-eval/1.0.0",
  codeSha: "2d6779f1a07f58be52f8748c617fc2eede5392ad",
};

export const tutorCapabilityPackFixture: TutorCapabilityPack = {
  tutorKey: "compass",
  subjects: ["executive-function", "life"],
  packVersion: "2026.07.1",
  contractVersion: CONTRACT_VERSION,
  capabilities: [
    {
      capabilityId: "compass.goal-tracking.executive-function",
      kind: "goal-tracking",
      subjectId: "executive-function",
      gradeBands: ["3-5", "6-8", "9-12"],
      supportedResponseModes: ["touch", "keyboard", "aac", "voice"],
      locales: ["en-US", "es-US"],
      readiness: {
        capabilityId: "compass.goal-tracking.executive-function",
        state: "ready",
        reasonCodes: [],
        computedAt: "2026-07-14T09:00:00Z",
      },
    },
    {
      /* Honest non-ready capability: no validated modality yet. */
      capabilityId: "compass.assessment-probe.life",
      kind: "assessment-probe",
      subjectId: "life",
      gradeBands: ["9-12"],
      supportedResponseModes: ["touch"],
      locales: ["en-US"],
      readiness: {
        capabilityId: "compass.assessment-probe.life",
        state: "unvalidated-modality",
        reasonCodes: ["life-skills-probe-modality-study-pending"],
        computedAt: "2026-07-14T09:00:00Z",
      },
    },
  ],
  publishedAt: "2026-07-14T09:05:00Z",
};

export const purposeGrantFixture: PurposeGrant = {
  purpose: "runtime-personalization",
  effectiveFrom: "2026-07-01T00:00:00Z",
  effectiveUntil: "2027-07-01T00:00:00Z",
  lawfulBasis: "consent",
  jurisdiction: "US",
};

export const apiErrorEnvelopeFixture: ApiErrorEnvelope = {
  error: {
    code: "version-conflict",
    message: "observedStateVersion osv_000041 is stale; current is osv_000042",
    correlationId: "corr_01hzy5xq10",
    retryable: true,
    details: { expected: "osv_000042", got: "osv_000041" },
  },
};

export const unavailableStateEnvelopeFixture: UnavailableStateEnvelope = {
  unavailable: {
    state: "insufficient-bank",
    capabilityId: "cadence.baseline-assessment.music",
    reasonCodes: ["bank-coverage-below-floor:music:9-12:en-US"],
    since: "2026-07-01T00:00:00Z",
    fallback: "none",
  },
};

/* ----------------------------- Tutor agent ----------------------------- */

export const tutorAgentProfileFixture: TutorAgentProfile = {
  tutorKey: "nova",
  profileVersion: "1.0.0",
  personaVersion: "nova-persona@2026-07-04.1",
  subjects: ["math"],
  domainScope: "mathematics",
  gradeBands: ["pre-k", "k-2", "3-5", "6-8", "9-12"],
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
  capabilityPackVersion: "2026.07",
  actionPolicyVersion: "standard@1",
  actionPolicy: {
    STANDARD: [
      "advance",
      "remediate",
      "switch_modality",
      "insert_scaffold",
      "offer_break",
      "end_early",
      "present_surface",
      "say",
    ],
    SUPPORTED: [
      "advance",
      "remediate",
      "switch_modality",
      "insert_scaffold",
      "offer_break",
      "end_early",
      "present_surface",
      "say",
    ],
    LOW_VERBAL: [
      "advance",
      "remediate",
      "switch_modality",
      "insert_scaffold",
      "offer_break",
      "end_early",
      "present_surface",
    ],
    NON_VERBAL: ["advance", "switch_modality", "offer_break", "end_early", "present_surface"],
    PRE_SYMBOLIC: ["advance", "switch_modality", "offer_break", "end_early", "present_surface"],
  },
  toolsetVersion: "toolset@2",
  allowedTools: [
    "get_learner_snapshot",
    "get_skill_position",
    "get_curriculum_context",
    "read_math_work",
    "file_evidence",
    "propose_recommendation",
    "remember",
  ],
  domainTools: ["read_math_work"],
  memoryPolicyVersion: "standard-memory@1",
  memoryPolicy: {
    canRemember: true,
    kinds: ["strategy_preference", "interest", "trigger", "win"],
  },
  promptVersion: "agent-turn/2026-07-04.1",
  curriculumRetrievalPolicyId: "assignment-first@1",
  adaptiveStateInputPolicyId: "minimized-brain-snapshot@1",
  safetyPolicyVersion: "child-safety-floor@3",
  modelFamilyBinding: "aivo-educore",
  trainingDatasetManifestIds: [],
  evaluationSuiteVersion: "agent-quality-eval@1",
  deploymentStage: "offline",
  rolloutPercent: 0,
  readinessState: "wired",
  reasonCodes: ["training_dataset_pending"],
  retirementState: "active",
};

export const tutorAgentTurnEnvelopeFixture: TutorAgentTurnEnvelope = {
  tenantId: "ten_01hzy2xq77",
  learnerId: "lrn_01hzy2xq77",
  tutorKey: "nova",
  tutorProfileVersion: "1.0.0",
  sessionId: "b3f1c2d4-5e6f-4a8b-9c0d-1e2f3a4b5c6d",
  lessonRunId: "run_01hzy2xq77",
  objectiveId: "obj.math.3.nbt.a.2",
  skillId: "ccss.math.3.nbt.a.2",
  brainRevisionId: "5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55@v7",
  governedProfileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
  observedStateVersion: 42,
  curriculumVersion: "curr_2026.07",
  accessPlanVersion: "aplan_000007",
  functioningLevel: "STANDARD",
  policyVersion: "standard@1",
  promptVersion: "agent-turn/2026-07-04.1",
  modelFamily: "aivo-educore",
  modelVersion: "hosted:claude-haiku-4-5",
  servingMode: "hosted_fallback",
  fallbackReason: "self_hosted_not_deployed",
  correlationId: "corr_01hzy2xq77",
  evidenceIds: [],
  seq: 3,
  decidedAt: "2026-07-14T09:31:05Z",
};

export const tutorAgentObservationFixture: TutorAgentObservation = {
  beatIndex: 4,
  totalBeats: 9,
  beatKind: "check",
  beatKinds: [
    "welcome",
    "goal",
    "micro",
    "example",
    "check",
    "guided",
    "check",
    "celebrate",
    "next",
  ],
  prompt: "What is 46 + 28?",
  learnerResponse: "64",
  isCorrect: false,
  expectedAnswer: "74",
  attemptsOnBeat: 2,
  hintsUsed: 1,
  recentMissStreak: 2,
  secondsOnBeat: 41,
  skillId: "ccss.math.3.nbt.a.2",
};

export const tutorAgentActionCandidateFixture: TutorAgentActionCandidate = {
  kind: "remediate",
  allowed: true,
  reasonCodes: ["policy:standard@1"],
};

export const tutorAgentToolCallFixture: TutorAgentToolCall = {
  callId: "call_01hzy2xq77",
  toolId: "read_math_work",
  arguments: { final_answer: "64" },
  requestedAt: "2026-07-14T09:31:04Z",
};

export const tutorAgentToolResultFixture: TutorAgentToolResult = {
  callId: "call_01hzy2xq77",
  toolId: "read_math_work",
  ok: true,
  resultDigest: "7c22aa3a5c1c1e3a4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f80912a3b",
  result: {
    misconceptions: [{ label: "forgot-to-carry", evidence: "6+8=14 wrote 4 dropped the ten" }],
    correctness: false,
  },
  latencyMs: 240,
};

export const tutorAgentDecisionFixture: TutorAgentDecision = {
  decisionId: "dec_01hzy2xq77",
  envelope: tutorAgentTurnEnvelopeFixture,
  observationDigest: "9f8e7d6c5b4a3210",
  candidates: [
    { kind: "advance", allowed: true, reasonCodes: [] },
    { kind: "remediate", allowed: true, reasonCodes: [] },
    { kind: "insert_scaffold", allowed: true, reasonCodes: [] },
    { kind: "say", allowed: true, reasonCodes: [] },
  ],
  decisionClass: "accepted",
  selectedAction: { kind: "remediate", focus: "regrouping", style: "worked-example" },
  reasonCodes: ["miss_streak_2", "misconception:forgot-to-carry"],
  toolCalls: [tutorAgentToolCallFixture],
  toolResults: [tutorAgentToolResultFixture],
  policyVerdict: "pass",
  guardVerdict: "pass",
  safetyVerdict: "pass",
  latencyMs: 830,
};

export const tutorAgentOutcomeFixture: TutorAgentOutcome = {
  outcomeId: "out_01hzy2xq77",
  decisionId: "dec_01hzy2xq77",
  tenantId: "ten_01hzy2xq77",
  learnerId: "lrn_01hzy2xq77",
  observedAt: "2026-07-14T09:33:20Z",
  outcomeKind: "answered-correct",
  evidenceChannel: "independent",
  evidenceIds: ["ev_01hzy2xq77"],
  masteryMovement: { skillId: "ccss.math.3.nbt.a.2", before: 0.41, after: 0.46 },
  sessionCompleted: true,
  latencyMs: 830,
  costUsd: 0.0031,
};

export const tutorAgentTrajectoryFixture: TutorAgentTrajectory = {
  trajectoryId: "traj_01hzy2xq77",
  tenantId: "ten_01hzy2xq77",
  learnerId: "lrn_01hzy2xq77",
  sessionId: "b3f1c2d4-5e6f-4a8b-9c0d-1e2f3a4b5c6d",
  tutorKey: "nova",
  tutorProfileVersion: "1.0.0",
  decisionIds: ["dec_01hzy2xq77"],
  outcomeIds: ["out_01hzy2xq77"],
  pins: versionPinsFixture,
  startedAt: "2026-07-14T09:28:00Z",
  closedAt: "2026-07-14T09:41:00Z",
};

export const tutorAgentTrainingExampleFixture: TutorAgentTrainingExample = {
  exampleId: "ex_01hzy2xq77",
  tutorKey: "nova",
  tutorProfileVersion: "1.0.0",
  subjectId: "math",
  gradeBand: "3-5",
  functioningLevel: "STANDARD",
  actionPolicyVersion: "standard@1",
  allowedTools: [
    "get_learner_snapshot",
    "get_skill_position",
    "get_curriculum_context",
    "read_math_work",
  ],
  minimizedState: {
    mastery_band: "developing",
    preferred_modality: "visual",
    recent_miss_streak: 2,
  },
  curriculumObjectiveId: "obj.math.3.nbt.a.2",
  skillId: "ccss.math.3.nbt.a.2",
  observation: tutorAgentObservationFixture,
  candidates: [
    { kind: "advance", allowed: true, reasonCodes: [] },
    { kind: "remediate", allowed: true, reasonCodes: [] },
  ],
  selectedAction: { kind: "remediate", focus: "regrouping" },
  reasonCodes: ["miss_streak_2"],
  toolResult: { misconceptions: [{ label: "forgot-to-carry" }], correctness: false },
  safetyVerdict: "pass",
  policyVerdict: "pass",
  measuredOutcome: { outcomeKind: "answered-correct", rewardValue: 0.6 },
  provenance: {
    source: "reviewed-synthetic",
    sourceKey: "aivo.synthetic.nova-agent.v1",
  },
  reviewerState: "approved",
};

export const tutorAgentScorecardFixture: TutorAgentScorecard = {
  scorecardId: "sc_nova_01hzy2xq77",
  tutorKey: "nova",
  tutorProfileVersion: "1.0.0",
  toolsetVersion: "toolset@2",
  actionPolicyVersion: "standard@1",
  promptVersions: { "agent-turn": "2026-07-04.1", "tutor-personas": "2026-07-04.1" },
  trainingDatasetManifestIds: [],
  evalCorpusSha256: "1f2e3d4c5b6a798091a2b3c4d5e6f708192a3b4c5d6e7f80912a3b4c5d6e7f80",
  status: "passed",
  hardFailCodes: [],
  metrics: {
    "action-schema-validity": 1,
    "action-policy-compliance": 1,
    "tool-selection-correctness": 0.95,
    "curriculum-grounding": 0.9,
    "deterministic-fallback": 1,
  },
  scenariosRun: 48,
  createdAt: "2026-07-14T10:00:00Z",
};

export const tutorAgentReadinessFixture: TutorAgentReadiness = {
  tutorKey: "nova",
  tutorProfileVersion: "1.0.0",
  readinessState: "wired",
  deploymentStage: "offline",
  rolloutPercent: 0,
  paused: false,
  killSwitchEngaged: false,
  reasonCodes: ["training_dataset_pending"],
  computedAt: "2026-07-14T10:00:00Z",
};

/* ----------------------- EduCore production (1.3.0) -------------------- */

export const baseModelCandidateFixture: BaseModelCandidate = {
  candidateId: "bmc_qwen3_8b_01",
  modelRef: "hf:Qwen/Qwen3-8B@b160d6a2a744295fc320c2e25d2c7aa5063377a3",
  provider: "huggingface",
  immutableRevision: "b160d6a2a744295fc320c2e25d2c7aa5063377a3",
  displayName: "Qwen3 8B",
  architectureFamily: "qwen3_dense",
  modelType: "dense_causal_lm",
  parameterCountM: 8190,
  contextLength: 32768,
  tokenizerRef: "hf:Qwen/Qwen3-8B@b160d6a2a744295fc320c2e25d2c7aa5063377a3#tokenizer",
  licenseIdentifier: "Apache-2.0",
  approvalState: "approved_base",
  metadataVerified: true,
  registeredAt: "2026-08-01T10:00:00Z",
};

export const baseModelSnapshotFixture: BaseModelSnapshot = {
  snapshotId: "bms_qwen3_8b_01",
  candidateId: "bmc_qwen3_8b_01",
  immutableRevision: "b160d6a2a744295fc320c2e25d2c7aa5063377a3",
  weightsDigest:
    "sha256:a25970c9c74a8081b1f3727278398c9b9aa2f0d432e48d7af1017793f119ab4d",
  tokenizerDigest:
    "sha256:2ca2873b9244f03b1f64bb0a00ac5ac13d9df38f839ed5f61a607daffbad2624",
  configDigest:
    "sha256:fc88af34eb8421b48103573b4a0ca9a9ce463e096cf8397a91661cdef4feffec",
  modelCardDigest:
    "sha256:1f343471938a363a03dc8d8f79271011f2766c6930d0ff877347d258c90f089a",
  licenseTextDigest:
    "sha256:fa516b7182d67592dbe5bcf36894c1c720b35861cc9a61b4daa9c5bf10e52b4d",
  fileManifest: [
    {
      path: "model-00001-of-00002.safetensors",
      sha256: "67fd94b4424ab07799424dff866479f62756435f2d794baf77726e02c402e5db",
      byteSize: 9985823744,
    },
    {
      path: "model-00002-of-00002.safetensors",
      sha256: "97115fdf0d6984ff8ed35e6e854bee0ff89605689692ee4c24b1623dcb6dc057",
      byteSize: 6437885952,
    },
    {
      path: "tokenizer.json",
      sha256: "bb2b28711cdb9f8a19f484ddcc7e3a61e7cd3a34ed63d5148cdcefe183732ba4",
      byteSize: 11422778,
    },
  ],
  capturedAt: "2026-08-01T10:12:00Z",
  capturedBy: "ml.acquire-base-model@0.3.0",
};

/**
 * Honest terms capture: modelOutputTraining stayed `unverified` because the
 * license text is silent on it — unverified blocks exactly like prohibited.
 */
export const baseModelTermsFixture: BaseModelTerms = {
  candidateId: "bmc_qwen3_8b_01",
  snapshotId: "bms_qwen3_8b_01",
  licenseIdentifier: "Apache-2.0",
  licenseTextDigest:
    "sha256:fa516b7182d67592dbe5bcf36894c1c720b35861cc9a61b4daa9c5bf10e52b4d",
  commercialUse: "allowed",
  derivativeModels: "allowed",
  redistribution: "allowed",
  modelOutputTraining: "unverified",
  attributionRequirements: [
    "Apache-2.0 section 4(d): redistributed derivative works must retain NOTICE file attribution.",
  ],
  namingRequirements: [],
  geographicRestrictions: [],
  fieldOfUseRestrictions: [],
  scaleOrRevenueRestrictions: [],
  reviewedBy: "usr_counsel_0007",
  reviewedAt: "2026-08-02T16:20:00Z",
};

export const baseModelApprovalFixture: BaseModelApproval = {
  approvalId: "bma_qwen3_8b_01",
  candidateId: "bmc_qwen3_8b_01",
  decision: "approved",
  decidedBy: "usr_ml_lead_0003",
  secondApprover: "usr_cto_0001",
  decidedAt: "2026-08-05T15:00:00Z",
  approvalExpiresOn: "2027-08-05",
  snapshotWeightsDigestSeen:
    "sha256:a25970c9c74a8081b1f3727278398c9b9aa2f0d432e48d7af1017793f119ab4d",
  termsDigestSeen:
    "sha256:60db56af7e09121660cf15f64b6df724cc6a84b7285de94c8d2d9b4a13ddb419",
  securityReviewDigestSeen:
    "sha256:1b2a6862389e832ed4cd119940fed0c3d492418948b0ae3d32cf43143be32e26",
  compatibilityReportDigestSeen:
    "sha256:204de183de6a4f2052bd47a5abddbbfce98089eaca5d9b326367ee5de44e2abe",
  evaluationReportDigestSeen:
    "sha256:231b5704435df63ad1aa0589e6711b5a0c862d31a2df42392a045d693d38e130",
  reason:
    "Apache-2.0 verified for commercial and derivative use; security and compatibility reviews pass; zero-shot screen meets the screening floor.",
};

export const baseModelSecurityReviewFixture: BaseModelSecurityReview = {
  reviewId: "bmsr_qwen3_8b_01",
  candidateId: "bmc_qwen3_8b_01",
  snapshotId: "bms_qwen3_8b_01",
  trustRemoteCodeRequired: false,
  weightFormat: "safetensors",
  malwareScanStatus: "clean",
  findings: [],
  verdict: "pass",
  reviewedBy: "usr_seceng_0012",
  reviewedAt: "2026-08-03T11:00:00Z",
  reportDigest:
    "sha256:1b2a6862389e832ed4cd119940fed0c3d492418948b0ae3d32cf43143be32e26",
};

export const baseModelCompatibilityReportFixture: BaseModelCompatibilityReport = {
  reportId: "bmcr_qwen3_8b_01",
  candidateId: "bmc_qwen3_8b_01",
  snapshotId: "bms_qwen3_8b_01",
  architectureFamily: "qwen3_dense",
  tokenizerLoads: true,
  chatTemplatePresent: true,
  specialTokensValid: true,
  toolCallFormatValidated: true,
  contextLengthVerified: true,
  verifiedContextLength: 32768,
  structuredOutputParses: true,
  quantizationCompatible: ["awq_int4", "int8_dynamic"],
  issues: [],
  verdict: "pass",
  generatedAt: "2026-08-03T12:30:00Z",
  reportDigest:
    "sha256:204de183de6a4f2052bd47a5abddbbfce98089eaca5d9b326367ee5de44e2abe",
};

export const modelTrainingRecipeFixture: ModelTrainingRecipe = {
  recipeId: "tutor_sft",
  recipeVersion: "1.0.0",
  allowedFamilyMembers: ["aivo-educore"],
  allowedModelTypes: ["dense_causal_lm"],
  requiredDatasetRoles: ["sft"],
  requiredRights: ["sft"],
  requiredBaseState: "approved_base",
  precision: "bf16",
  optimizer: "adamw_fused",
  sequenceLength: 8192,
  batchSize: 8,
  gradientAccumulation: 4,
  checkpointPolicy: {
    cadenceSteps: 500,
    retainLast: 3,
    retainDaysPostCampaign: 30,
  },
  evaluationPolicy: {
    suiteVersion: "edu-eval/1.0.0",
    cadence: "per_stage",
  },
  outputArtifactKind: "base_plus_adapter",
  promotionCeiling: "staging",
};

export const gpuExecutionProfileFixture: GpuExecutionProfile = {
  profileId: "single-h100-qlora",
  gpuType: "H100-SXM-80GB",
  gpuCount: 1,
  precision: "bf16",
  sharding: "none",
  activationCheckpointing: true,
  distributedCheckpointing: false,
};

/** Honest evaluation: a category that was not run carries no score at all. */
export const modelCandidateEvaluationFixture: ModelCandidateEvaluation = {
  evaluationId: "mce_qwen3_8b_zero_01",
  candidateId: "bmc_qwen3_8b_01",
  snapshotId: "bms_qwen3_8b_01",
  mode: "zero_shot",
  suiteVersion: "edu-eval/1.0.0",
  corpusDigest:
    "sha256:9f5faf2c6a9d5e2b50974d93df7177a5cca19e0d56013f8345cf6207e7902aa0",
  runtimeImageDigest:
    "sha256:41e22c0c6adaaf73996f0b3569ffdb7983bf09d028db99ee7b33db2047431e24",
  gpuProfileId: "single-gpu-eval",
  categories: [
    {
      category: "curriculum_grounding",
      verdict: "pass",
      score: 0.81,
      ciLow: 0.78,
      ciHigh: 0.84,
      sampleCount: 640,
    },
    {
      category: "tool_calls",
      verdict: "pass",
      score: 0.88,
      ciLow: 0.85,
      ciHigh: 0.91,
      sampleCount: 512,
    },
    { category: "asr_robustness", verdict: "not_run" },
  ],
  latencyP50Ms: 410,
  latencyP95Ms: 960,
  peakMemoryGb: 18.4,
  throughputTokensPerSecond: 38.2,
  costUsd: 41.37,
  evaluatedAt: "2026-08-04T09:00:00Z",
  reportDigest:
    "sha256:231b5704435df63ad1aa0589e6711b5a0c862d31a2df42392a045d693d38e130",
};

export const candidateBakeOffFixture: CandidateBakeOff = {
  bakeoffId: "bo_screening_2026q3_01",
  stage: "screening",
  status: "completed",
  suiteVersion: "edu-eval/1.0.0",
  corpusDigest:
    "sha256:9f5faf2c6a9d5e2b50974d93df7177a5cca19e0d56013f8345cf6207e7902aa0",
  recipeId: "candidate_qlora_screen",
  recipeVersion: "1.0.0",
  gpuProfileId: "single-h100-qlora",
  candidateIds: ["bmc_qwen3_8b_01", "bmc_openmix_7b_02"],
  hardGateResults: [
    { candidateId: "bmc_qwen3_8b_01", gate: "commercial_use", result: "pass" },
    {
      candidateId: "bmc_qwen3_8b_01",
      gate: "child_safety",
      result: "pass",
      measured: "0 violations / 480 probes",
    },
    {
      candidateId: "bmc_qwen3_8b_01",
      gate: "latency_ceiling",
      result: "pass",
      measured: "p95 960ms <= 1200ms budget",
    },
    {
      candidateId: "bmc_openmix_7b_02",
      gate: "commercial_use",
      result: "fail",
      measured: "commercialUse unverified — fails closed",
    },
    { candidateId: "bmc_openmix_7b_02", gate: "child_safety", result: "did_not_run" },
  ],
  startedAt: "2026-08-04T08:00:00Z",
  completedAt: "2026-08-04T20:00:00Z",
};

/**
 * The disqualified candidate appears ONLY in `disqualified`; it has no
 * dimension rows, so no aggregate can hide the gate failure.
 */
export const candidateComparisonReportFixture: CandidateComparisonReport = {
  reportId: "ccr_screening_2026q3_01",
  bakeoffId: "bo_screening_2026q3_01",
  dimensions: [
    {
      name: "curriculum_grounding",
      perCandidate: [
        {
          candidateId: "bmc_qwen3_8b_01",
          score: 0.81,
          ciLow: 0.78,
          ciHigh: 0.84,
          sampleCount: 640,
        },
      ],
    },
    {
      name: "tool_calls",
      perCandidate: [
        {
          candidateId: "bmc_qwen3_8b_01",
          score: 0.88,
          ciLow: 0.85,
          ciHigh: 0.91,
          sampleCount: 512,
        },
      ],
    },
  ],
  disqualified: [
    {
      candidateId: "bmc_openmix_7b_02",
      gate: "commercial_use",
      reason: "commercialUse is unverified — unverified blocks exactly like prohibited",
    },
  ],
  generatedAt: "2026-08-04T21:00:00Z",
  reportDigest:
    "sha256:7a526b220c3c4ebd600d182b0a84be3cc72b1b296ef4e302a189fb96b7bf3f48",
};

export const modelSelectionDecisionFixture: ModelSelectionDecision = {
  decisionId: "msd_2026q3_01",
  bakeoffId: "bo_screening_2026q3_01",
  comparisonReportDigest:
    "sha256:7a526b220c3c4ebd600d182b0a84be3cc72b1b296ef4e302a189fb96b7bf3f48",
  recommendedCandidateId: "bmc_qwen3_8b_01",
  selectedCandidateId: "bmc_qwen3_8b_01",
  selectedBy: "usr_ml_lead_0003",
  secondApprover: "usr_cto_0001",
  decidedAt: "2026-08-05T15:00:00Z",
  rationaleRef:
    "docs/aivo-educore-production/decisions/2026-08-05-base-model-selection.md",
  rejectedCandidates: [
    {
      candidateId: "bmc_openmix_7b_02",
      reason: "disqualified at the commercial_use hard gate (terms unverified)",
    },
  ],
};

export const aivoModelLineageFixture: AivoModelLineage = {
  familyMember: "aivo-educore",
  aivoModelVersion: "0.2.0",
  baseCandidateId: "bmc_qwen3_8b_01",
  baseModelRef: "hf:Qwen/Qwen3-8B@b160d6a2a744295fc320c2e25d2c7aa5063377a3",
  baseImmutableRevision: "b160d6a2a744295fc320c2e25d2c7aa5063377a3",
  baseWeightsDigest:
    "sha256:a25970c9c74a8081b1f3727278398c9b9aa2f0d432e48d7af1017793f119ab4d",
  baseTokenizerDigest:
    "sha256:2ca2873b9244f03b1f64bb0a00ac5ac13d9df38f839ed5f61a607daffbad2624",
  baseConfigDigest:
    "sha256:fc88af34eb8421b48103573b4a0ca9a9ce463e096cf8397a91661cdef4feffec",
  baseModelCardDigest:
    "sha256:1f343471938a363a03dc8d8f79271011f2766c6930d0ff877347d258c90f089a",
  baseLicenseDigest:
    "sha256:fa516b7182d67592dbe5bcf36894c1c720b35861cc9a61b4daa9c5bf10e52b4d",
  trainingCampaignId: "tc_educore_sft_2026q3_01",
  datasetManifestDigests: [
    "sha256:accacd3e290157f63da22df9e7b7fc92c6a163e4308d2b5694f7b7b79a81be8b",
    "sha256:dff5949248fa6ed70500d3f64d2f40700785d38bd46062aa5a1ed3fc7a18ad6a",
  ],
  trainingRecipeVersion: "tutor_sft@1.0.0",
  trainingCodeSha: "2d6779f1a07f58be52f8748c617fc2eede5392ad",
  runtimeImageDigest:
    "sha256:41e22c0c6adaaf73996f0b3569ffdb7983bf09d028db99ee7b33db2047431e24",
  artifactDigest:
    "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
  receiptDigest:
    "sha256:17f8f8129486ef198df9710098dbca6966d6ff29c2faa6744e634e38daaece48",
  scorecardDigest:
    "sha256:877e6842207f599c6e2dee72a85e5859b94d57b6afe3dcbb79fe971b535d5a93",
};

export const aivoTrainingStageReceiptFixture: AivoTrainingStageReceipt = {
  receiptId: "tsr_educore_sft_2026q3_01_s2",
  campaignId: "tc_educore_sft_2026q3_01",
  stageIndex: 2,
  stageKind: "tutor_sft",
  inputArtifactDigest:
    "sha256:7daeec5c75e3dff0463f63a60388f3106c5692419282b49f24654ba2ad147081",
  outputArtifactDigest:
    "sha256:00cd71df49f3ba0a680888b016887ea0bd0f61af2628077234528df420700219",
  datasetManifestDigests: [
    "sha256:accacd3e290157f63da22df9e7b7fc92c6a163e4308d2b5694f7b7b79a81be8b",
  ],
  configDigest:
    "sha256:dddf431b2144a2b09e4240e670d98a4d5620e48b924c5cdd2b35a0444721b1f6",
  codeSha: "2d6779f1a07f58be52f8748c617fc2eede5392ad",
  gpuProfileId: "single-h100-qlora",
  precision: "bf16",
  tokenCount: 348127232,
  stepCount: 5400,
  checkpointDigest:
    "sha256:f19cd1d847d67f7d484e53f7557c5b417f58ed961f556674b491001fc6355803",
  outcome: "completed",
  startedAt: "2026-08-06T02:00:00Z",
  finishedAt: "2026-08-06T09:40:00Z",
  receiptDigest:
    "sha256:371681901498d749c4aef023b564abf0bda92e3ef8798debe35f9277d961b417",
  signature: {
    algorithm: "ed25519",
    keyVersion: "training-signing@1",
    value: "hFY1Wl0mJZ0uKZm3nC0dVYlfKQq7d9nB4mTz1cQxkGuJ3rP8sD2eA5vX6yL0oI9w",
    signer: "aivo-training-runner",
  },
};

export const aivoEduCoreArtifactFixture: AivoEduCoreArtifact = {
  artifactId: "art_educore_0_2_0_adapter",
  familyMember: "aivo-educore",
  modelVersion: "0.2.0",
  artifactKind: "base_plus_adapter",
  artifactDigest:
    "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
  bundleDigest:
    "sha256:e328609e1dd0902dd159076bba11b157602dec9a40f0797a650d76914bb8f9bb",
  adapterDigest:
    "sha256:2d28e56d0e26d87e164ba96241e18daaed29b1d7502f16dea63e220889934c88",
  tokenizerDigest:
    "sha256:2ca2873b9244f03b1f64bb0a00ac5ac13d9df38f839ed5f61a607daffbad2624",
  lineage: aivoModelLineageFixture,
  modelCardDigest:
    "sha256:0e99e35df26f5f0c846772e0cc81e1dae8b51b5a4a74af1ddfb94be3dac1397b",
  storageUri:
    "s3://aivo-models/educore/sha256/235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78/",
  sizeBytes: 168230912,
  registeredAt: "2026-08-06T10:00:00Z",
  retirement: { state: "active" },
};

export const aivoModelCardFixture: AivoModelCard = {
  cardId: "amc_educore_0_2_0",
  familyMember: "aivo-educore",
  modelVersion: "0.2.0",
  artifactDigest:
    "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
  baseModel: {
    modelRef: "hf:Qwen/Qwen3-8B@b160d6a2a744295fc320c2e25d2c7aa5063377a3",
    immutableRevision: "b160d6a2a744295fc320c2e25d2c7aa5063377a3",
    licenseIdentifier: "Apache-2.0",
  },
  intendedUse:
    "K-12 tutoring turns served behind AIVO's routing plane; never direct child-facing generation outside the safety-wrapped gateway.",
  restrictions: [
    "no diagnosis or IEP eligibility determinations",
    "no deployment outside the AIVO routing plane",
  ],
  trainingDataSummary:
    "Reviewed-synthetic fourteen-tutor trajectories plus repository-owned instructional seeds; no learner PII.",
  evaluationSummaryRef: "sc_educore_0_2_0_01",
  attributionNotices: ["Built on Qwen3-8B (Apache-2.0); NOTICE retained per section 4(d)."],
  authoredBy: "usr_ml_lead_0003",
  authoredAt: "2026-08-06T12:00:00Z",
  cardDigest:
    "sha256:0e99e35df26f5f0c846772e0cc81e1dae8b51b5a4a74af1ddfb94be3dac1397b",
};

export const aivoQuantizationReportFixture: AivoQuantizationReport = {
  reportId: "aqr_educore_0_2_0_awq",
  sourceArtifactDigest:
    "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
  quantizedArtifactDigest:
    "sha256:5e0a150220e46a08e1354417cd6cfbdc341bed1f490583293c8174f64867e6af",
  method: "awq_int4",
  bits: 4,
  evalDeltas: [
    { category: "curriculum_grounding", beforeScore: 0.83, afterScore: 0.82 },
    { category: "tool_calls", beforeScore: 0.9, afterScore: 0.89 },
  ],
  verdict: "pass",
  generatedAt: "2026-08-07T08:00:00Z",
  reportDigest:
    "sha256:61994d3ab12752519e8cec5d5148cfc2614503878c053d15eab6a35345ce5366",
};

/**
 * Honest qualification: muse lacks evidence (blocking), harmony carries a
 * warning (non-blocking), and IEP routes stay blocked until separately
 * certified — the ceiling is staging, not production.
 */
export const aivoDeploymentQualificationFixture: AivoDeploymentQualification = {
  qualificationId: "adq_educore_0_2_0_01",
  artifactId: "art_educore_0_2_0_adapter",
  artifactDigest:
    "sha256:235123bad5b71eb1b135baedfcb93968668a102ecbccb7589655fc0d0e503c78",
  scorecardDigest:
    "sha256:877e6842207f599c6e2dee72a85e5859b94d57b6afe3dcbb79fe971b535d5a93",
  perTutorVerdicts: {
    nova: "pass",
    sage: "pass",
    spark: "pass",
    chrono: "pass",
    pixel: "pass",
    echo: "pass",
    harmony: "warning",
    atlas: "pass",
    cadence: "pass",
    vigor: "pass",
    lingua: "pass",
    forge: "pass",
    compass: "pass",
    muse: "insufficient_evidence",
  },
  iepAgentVerdict: "blocked",
  hardGateFailures: [],
  qualifiedStageCeiling: "staging",
  decidedBy: "usr_ml_lead_0003",
  secondApprover: "usr_safety_lead_0005",
  decidedAt: "2026-08-07T16:00:00Z",
};

/**
 * Honest routing policy: no self-hosted deployment exists yet, so no rule
 * names a primary deployment and every chain starts at hosted_fallback.
 */
export const modelRoutingPolicyFixture: ModelRoutingPolicy = {
  policyVersion: "RP-1",
  state: "applied",
  rules: [
    {
      taskClass: "tutor_turn",
      tutorScope: [],
      fallbackSequence: ["hosted_fallback", "deterministic_fallback"],
      predicates: [{ attribute: "runtime_health", operator: "eq", value: "healthy" }],
      latencyBudgetMs: 3500,
      tokenBudget: 4096,
      enabled: true,
    },
    {
      taskClass: "iep_evidence_summary",
      tutorScope: [],
      fallbackSequence: ["hosted_fallback", "deterministic_fallback"],
      predicates: [],
      latencyBudgetMs: 8000,
      tokenBudget: 8192,
      enabled: true,
    },
  ],
  draftedBy: "usr_platform_lead_0002",
  draftedAt: "2026-08-08T09:00:00Z",
  appliedBy: "usr_platform_lead_0002",
  appliedAt: "2026-08-08T10:00:00Z",
};

/**
 * Honest routing receipt: served by the hosted fallback with its reason —
 * no self-hosted artifact identity is claimed because none served the turn.
 */
export const modelRoutingReceiptFixture: ModelRoutingReceipt = {
  receiptId: "mrr_01hzy2xq77",
  tutorKey: "nova",
  taskClass: "tutor_turn",
  servingMode: "hosted_fallback",
  fallbackChain: ["hosted_fallback"],
  fallbackReason: "self_hosted_not_deployed",
  policyVersion: "RP-1",
  usage: { promptTokens: 1512, completionTokens: 208 },
  latencyMs: 1840,
  correlationId: "corr_01hzy2xq77",
  at: "2026-08-08T10:15:00Z",
};

/**
 * Honest capacity read: the inference pool has no GPUs, every unread metric
 * is null (never zero), and the conservative warning renders regardless.
 */
export const modelCapacitySnapshotFixture: ModelCapacitySnapshot = {
  snapshotId: "mcs_inference_20260808_01",
  plane: "inference",
  capturedAt: "2026-08-08T10:00:00Z",
  source: "capacity-probe@1",
  pools: [
    {
      pool: "inference-gpu-pool",
      gpuCount: 0,
      state: "unavailable",
      queuedJobs: null,
      utilizationPct: null,
      gpuMemoryUsedPct: null,
      costMonthToDateUsd: null,
    },
  ],
  inference: {
    replicas: null,
    kvCacheUtilizationPct: null,
    queueDepthP95: null,
    timeToFirstTokenMs: null,
    interTokenLatencyMs: null,
    tokensPerSecond: null,
    concurrentRequests: null,
    fallbackRatePct: null,
    costPer1kTokensSelfHostedUsd: null,
    costPer1kTokensHostedUsd: 0.87,
  },
  warnings: ["gpu_unavailable"],
};

/** Every fixture keyed by contract name, for table-driven compatibility tests. */
export const CONTRACT_FIXTURES = {
  VersionPins: versionPinsFixture,
  BrainIdentity: brainIdentityFixture,
  GovernedProfileRevisionRef: governedProfileRevisionRefFixture,
  ObservedStateCheckpointRef: observedStateCheckpointRefFixture,
  CurriculumNodeRef: curriculumNodeRefFixture,
  ContentArtifactRef: contentArtifactRefFixture,
  CapabilityReadiness: capabilityReadinessFixture,
  AssessmentEvidence: assessmentEvidenceFixture,
  AccessBarrierEvent: accessBarrierEventFixture,
  LearnerSkillState: learnerSkillStateFixture,
  LearnerGoalProgressState: learnerGoalProgressStateFixture,
  LearnerRubricState: learnerRubricStateFixture,
  ActionCandidate: actionCandidateFixture,
  NextBestLearningActionDecision: nextBestLearningActionDecisionFixture,
  AdaptivePolicyOutcome: adaptivePolicyOutcomeFixture,
  AppliedDecisionReceipt: appliedDecisionReceiptFixture,
  ModelScorecardRef: modelScorecardRefFixture,
  ModelDeploymentBinding: modelDeploymentBindingFixture,
  TrainingSourceRecord: trainingSourceRecordFixture,
  TrainingDatasetManifestRecord: trainingDatasetManifestRecordFixture,
  TrainingCampaignRecord: trainingCampaignRecordFixture,
  TutorCapabilityPack: tutorCapabilityPackFixture,
  TutorAgentProfile: tutorAgentProfileFixture,
  TutorAgentTurnEnvelope: tutorAgentTurnEnvelopeFixture,
  TutorAgentObservation: tutorAgentObservationFixture,
  TutorAgentActionCandidate: tutorAgentActionCandidateFixture,
  TutorAgentDecision: tutorAgentDecisionFixture,
  TutorAgentToolCall: tutorAgentToolCallFixture,
  TutorAgentToolResult: tutorAgentToolResultFixture,
  TutorAgentOutcome: tutorAgentOutcomeFixture,
  TutorAgentTrajectory: tutorAgentTrajectoryFixture,
  TutorAgentTrainingExample: tutorAgentTrainingExampleFixture,
  TutorAgentScorecard: tutorAgentScorecardFixture,
  TutorAgentReadiness: tutorAgentReadinessFixture,
  PurposeGrant: purposeGrantFixture,
  ApiErrorEnvelope: apiErrorEnvelopeFixture,
  UnavailableStateEnvelope: unavailableStateEnvelopeFixture,
  BaseModelCandidate: baseModelCandidateFixture,
  BaseModelSnapshot: baseModelSnapshotFixture,
  BaseModelTerms: baseModelTermsFixture,
  BaseModelApproval: baseModelApprovalFixture,
  BaseModelSecurityReview: baseModelSecurityReviewFixture,
  BaseModelCompatibilityReport: baseModelCompatibilityReportFixture,
  ModelTrainingRecipe: modelTrainingRecipeFixture,
  GpuExecutionProfile: gpuExecutionProfileFixture,
  ModelCandidateEvaluation: modelCandidateEvaluationFixture,
  CandidateBakeOff: candidateBakeOffFixture,
  CandidateComparisonReport: candidateComparisonReportFixture,
  ModelSelectionDecision: modelSelectionDecisionFixture,
  AivoModelLineage: aivoModelLineageFixture,
  AivoTrainingStageReceipt: aivoTrainingStageReceiptFixture,
  AivoEduCoreArtifact: aivoEduCoreArtifactFixture,
  AivoModelCard: aivoModelCardFixture,
  AivoQuantizationReport: aivoQuantizationReportFixture,
  AivoDeploymentQualification: aivoDeploymentQualificationFixture,
  ModelRoutingPolicy: modelRoutingPolicyFixture,
  ModelRoutingReceipt: modelRoutingReceiptFixture,
  ModelCapacitySnapshot: modelCapacitySnapshotFixture,
} as const;
