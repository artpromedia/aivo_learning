/**
 * Golden fixtures — one valid instance per contract, exported for product-lane
 * integration tests. These represent the real contract shape, including
 * honest non-success states (see `unavailableStateEnvelopeFixture` and the
 * degraded capability inside the tutor pack), not idealized fake success.
 *
 * Fixture timestamps are fixed historical values on purpose: fixtures must be
 * byte-stable so contract compatibility tests are deterministic.
 */

import { LESSON_VIDEO_CONTRACT_FIXTURES } from "./lesson-video-fixtures.js";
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
  EvaluationSuiteRef,
  PrivateHoldoutRef,
  TrainingCampaignRecord,
  TrainingDatasetManifestRecord,
  TrainingSourceRecord,
} from "./model-program.js";
import type {
  ApiErrorEnvelope,
  UnavailableStateEnvelope,
} from "./envelopes.js";
import type { AdaptationExplanation } from "./explanation.js";
import type {
  BrainIdentity,
  CapabilityReadiness,
  ContentArtifactRef,
  CurriculumNodeRef,
  GovernedProfileRevisionRef,
  ObservedStateCheckpointRef,
  StandardRef,
  VersionPins,
} from "./refs.js";
import type { LearnerInteractionEventV2 } from "./interaction.js";
import type { LearnerSkillMemoryState } from "./memory.js";
import type {
  LearnerMisconceptionHypothesis,
  MisconceptionRemediationRecipe,
} from "./misconception.js";
import type { LanguageContext } from "./language-context.js";
import type { GroundingReceipt } from "./grounding.js";
import type { PurposeGrant } from "./privacy.js";
import {
  computeObservationEvidenceHash,
  type BrainStateCommand,
  type LessonCompletionObservation,
} from "./mastery-observation.js";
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
import type { ResolvedInstructionalTarget } from "./instructional-target.js";
import type { WhyLessonDescriptor } from "./why-lesson.js";
import type { HolidayPlan } from "./holiday-plan.js";
import type { AivoTutorTrainingExample } from "./aivo-tutor-training-example.js";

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

/* CC-22: the committed edu-eval/1.0.0 suite version record, unsigned (no
   AIVO_EVALUATION_SUITE_KEY in CI) — `signed: false` is a fact, not a gap. */
export const evaluationSuiteRefFixture: EvaluationSuiteRef = {
  suiteId: "edu-eval",
  version: "edu-eval/1.0.0",
  suiteDigest: "sha256:2b6a6f5ce3cf9a9b1d4b3d6f2c4e8a1f0b9c7d6e5f4a3b2c1d0e9f8a7b6c5d4e",
  itemSetDigest: "sha256:6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d",
  rubricDigest: "sha256:0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b",
  evaluatorDigest: "sha256:8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f",
  evaluatorDigestMethod: "python-ast-dump/1",
  itemBankKind: "committed-probes",
  status: "registered",
  signed: false,
};

/* CC-22: the private-holdout SPEC is registered; no educator-authored items
   exist yet, so coverage is HOLD and no (keyed) fingerprint index is bound. */
export const privateHoldoutRefFixture: PrivateHoldoutRef = {
  holdoutSetId: "aivo-private-holdouts",
  version: "aivo-private-holdouts/1.0.0",
  specDigest: "sha256:80bf9c4a8bff54f8259d4473f11e692d5d14dd4e463b554caff9f5a476f71673",
  coverageStatus: "HOLD",
  releasedItems: 0,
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

/**
 * Adaptation explanation (V1.3): the prerequisite-bridge scenario from the
 * approved design library. Learner copy is simple and safe; adult copy
 * carries provenance and uncertainty; the pins reference persisted revisions.
 */
export const adaptationExplanationFixture: AdaptationExplanation = {
  decisionId: "dec_01J8Z4WXK2",
  learnerId: "lrn_maya",
  sessionId: "ses_20260811_math",
  decisionType: "lesson_selection",
  reasonCodes: ["PREREQ_BRIDGE", "ACCOM_APPROVED", "INTEREST_APPLIED"],
  learnerSafeExplanation:
    "You're getting stronger at fractions! The matching pairs were tricky last time, so today starts with fraction strips, the kind you liked.",
  adultExplanation:
    "Maya missed 3 of 5 equivalent-fraction questions independently on Aug 11. Nova reteaches 3.NF.3 with visual models before retrying 4.NF.1; supported results stay separate from solo results.",
  evidenceRefs: ["evt_practice_20260811_01", "obs_teacher_visual_models"],
  evidenceChannels: ["independent", "supported"],
  curriculumTarget: "4.NF.1",
  accessPlan: "access-plan-v3",
  masteryOutcome: "independent mastery of equivalent fractions",
  confidence: "early_signal",
  uncertainty: "Only nine independent samples exist for this skill, so the estimate can move quickly.",
  freshness: "fresh",
  profileRevision: "gpr_rev14",
  curriculumVersion: "curr-2026.3",
  modelVersion: "skill-sequencer/2",
  fallbackReason: null,
  createdAt: "2026-08-11T15:02:00Z",
};

/* ------------------ Day-One adaptive intelligence (V1.4) ---------------- */

export const standardRefFixture: StandardRef = {
  framework: "CCSS-M",
  code: "4.NF.A.1",
};

/**
 * Canonical interaction evidence envelope: an independent correct response on
 * the same skill/session the assessment fixtures use, with privacy-safe
 * behavior buckets and a handwriting evidence reference.
 */
export const learnerInteractionEventV2Fixture: LearnerInteractionEventV2 = {
  eventId: "lie_01hzy4qb2a",
  eventVersion: 2,
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  sessionId: "ses_01hzy4p0k8",
  sourceSurface: "web",
  sourceService: "learning-svc",
  occurredAt: "2026-07-14T09:32:41Z",
  receivedAt: "2026-07-14T09:32:42Z",
  subjectId: "math",
  skillId: "ccss.math.4.nf.a.1",
  standardRefs: [standardRefFixture],
  curriculumVersionId: "curr_2026.07",
  itemOrStepId: "item_frac_equiv_0132",
  responseOutcome: "correct-independent",
  responseMode: "touch",
  support: {
    supported: false,
    supportLevel: 0,
    promptLevel: null,
    hintsUsed: 0,
    scaffoldIds: [],
  },
  behavior: {
    activeResponseMsBucket: "15s-60s",
    timeToFirstActionMsBucket: "1s-5s",
    revisionCount: 1,
    deletionCount: 0,
    pauseCount: 0,
    modalityChanged: false,
  },
  accessBarrier: { present: false, kind: null },
  multimodalEvidenceRefs: [
    { type: "handwriting", evidenceId: "hwe_01hzy4qb77", confidence: 0.93 },
  ],
  provenance: {
    profileRevisionId: "9a4d2f6e-1b0c-4e8a-b7d3-5c9f20ab41ee",
    brainStateId: "5f0c9e2a-7c31-4f9e-9d1e-2b8a11c04e55",
    brainVersion: 7,
    observedStateVersion: 42,
    plannerVersion: "adaptive-planner/1",
    policyVersion: "policy_1.3.0",
    modelDeploymentId: null,
    promptVersion: null,
    contentHash:
      "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  },
  idempotencyKey:
    "ten_district_0114:learning.interaction.recorded:lie_01hzy4qb2a",
  correlationId: "corr_01hzy5xq10",
  causationId: null,
};

/** Barrier interaction: a barrier outcome with honest-null behavior fields. */
export const accessBarrierInteractionFixture: LearnerInteractionEventV2 = {
  ...learnerInteractionEventV2Fixture,
  eventId: "lie_01hzy4r2n5",
  occurredAt: "2026-07-14T09:35:02Z",
  receivedAt: "2026-07-14T09:35:03Z",
  itemOrStepId: "item_frac_equiv_0133",
  responseOutcome: "access-barrier",
  responseMode: "aac",
  behavior: {
    activeResponseMsBucket: null,
    timeToFirstActionMsBucket: null,
    revisionCount: null,
    deletionCount: null,
    pauseCount: null,
    modalityChanged: null,
  },
  accessBarrier: { present: true, kind: "device-failure" },
  multimodalEvidenceRefs: [],
  idempotencyKey:
    "ten_district_0114:learning.interaction.recorded:lie_01hzy4r2n5",
};

/**
 * Memory state distinct from LearnerSkillState on purpose: same posterior and
 * tallies as the skill-state fixture, plus retention fields it must never
 * carry. `retained` is not claimable here — no delayed probe has run yet.
 */
export const learnerSkillMemoryStateFixture: LearnerSkillMemoryState = {
  tenantId: "ten_district_0114",
  learnerId: "lrn_01hzy2xq77",
  subjectId: "math",
  skillId: "ccss.math.4.nf.a.1",
  pMastery: 0.71,
  pCorrectNext: 0.68,
  pRetention: { horizonDays: 7, probability: 0.62 },
  uncertainty: 0.2138,
  memoryStabilityDays: 4.5,
  forgettingRate: 0.11,
  retentionStatus: "scheduled",
  lastIndependentRetrievalAt: "2026-07-14T09:32:41Z",
  lastSupportedRetrievalAt: "2026-07-10T15:04:22Z",
  lastDelayedProbeAt: null,
  nextReviewAt: "2026-07-18T09:00:00Z",
  reviewPriority: 0.74,
  independentObs: 14,
  supportedObs: 3,
  barrierCount: 1,
  modelVersion: "bkt-v1",
  calibrationVersion: "bkt-v1-cal-2026-07",
  policyVersion: "review-scheduler/1",
  observedStateVersion: 42,
  computedAt: "2026-07-14T09:32:45Z",
};

export const learnerMisconceptionHypothesisFixture: LearnerMisconceptionHypothesis =
  {
    hypothesisId: "lmh_01hzy5d3f2",
    tenantId: "ten_district_0114",
    learnerId: "lrn_01hzy2xq77",
    subjectId: "math",
    skillId: "ccss.math.4.nf.a.1",
    standardRefs: [standardRefFixture],
    misconceptionId: "misc.math.frac.add-denominators",
    status: "supported-by-evidence",
    confidence: 0.81,
    calibrationVersion: "misconception-cal-2026-07",
    supportingEvidenceIds: [
      "evd_01hzy4qb1x",
      "evd_01hzy4qe55",
      "evd_01hzy4qf66",
    ],
    contradictingEvidenceIds: [],
    firstObservedAt: "2026-07-08T14:12:00Z",
    lastObservedAt: "2026-07-14T09:32:41Z",
    detectorVersions: ["distractor-pattern/1", "math-steps/2"],
    reasonCodes: ["repeated-distractor-selection", "verified-step-pattern"],
    remediationRecipeId: "mrr_frac_add_denominators",
    remediationVersion: "2",
    verificationDueAt: "2026-07-21T00:00:00Z",
    resolutionEvidenceIds: [],
    resolvedAt: null,
    observedStateVersion: 42,
  };

export const misconceptionRemediationRecipeFixture: MisconceptionRemediationRecipe =
  {
    recipeId: "mrr_frac_add_denominators",
    misconceptionId: "misc.math.frac.add-denominators",
    recipeVersion: "2",
    contrastExampleIds: ["cex_frac_like_denom_01", "cex_frac_unlike_denom_02"],
    targetSkillId: "ccss.math.4.nf.b.3",
    prerequisiteSkillId: "ccss.math.4.nf.a.1",
    modality: "touch",
    supportCeiling: 2,
    forbiddenAnswerLeakage: true,
    checkItemType: "select-and-justify",
    delayedVerificationDays: 7,
    learnerExplanation:
      "When the pieces are different sizes, we make them the same size first. Let's build both fractions from the same-size pieces and add again.",
    parentExplanation:
      "Practice contrasts adding fractions with like and unlike denominators, so the habit of adding the denominators is replaced by finding a common denominator first. A delayed check next week confirms the repair held.",
    teacherExplanation:
      "Contrast set targets the add-the-denominators pattern on 4.NF.B.3: build equivalent fractions over a common denominator before adding. Support ceiling 2 (modeled, then guided). Delayed verification item is independent-channel only.",
  };

/**
 * Honest mixed-capability bilingual context: Spanish instruction is certified
 * while Spanish assessment equivalence is not, so assessment stays in English
 * and the English fallback is explicit — never a silent switch.
 */
export const languageContextFixture: LanguageContext = {
  interfaceLocale: "es-US",
  instructionLanguage: "es",
  responseLanguage: "es",
  assessmentLanguage: "en",
  careTeamLanguage: "es",
  bilingualScaffoldPolicy: "partner-language-explanations",
  scriptPreference: null,
  asrCapability: "supported",
  ttsCapability: "certified",
  instructionalContentCertification: "certified",
  assessmentEquivalence: "unsupported",
  explicitFallbackLanguage: "en",
};

export const groundingReceiptFixture: GroundingReceipt = {
  receiptId: "grc_01hzy6a1b2",
  tenantId: "ten_district_0114",
  curriculumVersionId: "curr_2026.07",
  unitId: "unit.math.g4.fractions",
  objectiveId: "obj.math.4.nf.a.1",
  standardId: "ccss.math.4.nf.a.1",
  skillId: "skill_math_frac_equiv_01",
  contentPackId: "cpk_math_g4_2026r2",
  sourceChunkIds: ["chunk_frac_equiv_0007", "chunk_frac_equiv_0008"],
  sources: [
    {
      sourceId: "art_lesson_frac_equiv_v3",
      contentDigest:
        "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    },
  ],
  servedArtifactHash:
    "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
  rightsPosture: "owned",
  gradeTarget: "4",
  readingDemand: "3",
  modelVersion: "hosted:claude-haiku-4-5",
  promptVersion: "socratic-hint/2026-07-04.1",
  policyVersion: "content-policy/3",
  validatorSuiteVersion: "content-validators/2026.07",
  validatorVerdicts: [
    { validatorKey: "target-standard-presence", version: "1", verdict: "pass", note: null },
    { validatorKey: "source-grounding", version: "3", verdict: "pass", note: null },
    { validatorKey: "reading-demand", version: "2", verdict: "pass", note: "measured demand grade 3 vs requested 3" },
    { validatorKey: "child-safety", version: "5", verdict: "pass", note: null },
  ],
  origin: "generated",
  operatorReviewRef: null,
  createdAt: "2026-07-14T09:31:00Z",
};

/** An authored fallback served honestly: no model provenance, origin named. */
export const fallbackGroundingReceiptFixture: GroundingReceipt = {
  ...groundingReceiptFixture,
  receiptId: "grc_01hzy6a2c3",
  servedArtifactHash:
    "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b",
  modelVersion: null,
  promptVersion: null,
  validatorVerdicts: [
    { validatorKey: "target-standard-presence", version: "1", verdict: "pass", note: null },
    { validatorKey: "source-grounding", version: "3", verdict: "not-run", note: "authored variant; grounding gate not applicable" },
  ],
  origin: "fallback",
  operatorReviewRef: "opr_review_0044",
  createdAt: "2026-07-14T09:31:05Z",
};

/** Every fixture keyed by contract name, for table-driven compatibility tests. */
/** V1.4 — a published school-sync target with every pin present. */
export const resolvedInstructionalTargetFixture: ResolvedInstructionalTarget = {
  schemaVersion: 1,
  tenantId: "11111111-1111-4111-8111-111111111111",
  learnerId: "22222222-2222-4222-8222-222222222222",
  subject: "math",
  resolvedAt: "2026-08-27T12:00:00Z",
  effectiveDate: "2026-08-27",
  timezone: "America/Chicago",
  resolutionState: "resolved",
  deliveryMode: "school_sync",
  schoolingMode: "in_school",
  curriculum: {
    sourceType: "teacher_uploaded_plan",
    sourceId: "33333333-3333-4333-8333-333333333333",
    sourceStatus: "published",
    authorityType: "classroom_teacher",
    authorityName: "Ms. Rivera",
    verificationStatus: "verified",
    curriculumVersionId: "44444444-4444-4444-8444-444444444444",
    assignmentId: "33333333-3333-4333-8333-333333333333",
    academicYear: "2026-27",
    termNumber: 1,
    gradeTarget: "6",
    courseCode: "MATH6",
    courseName: "Grade 6 Math",
    unitId: "55555555-5555-4555-8555-555555555555",
    unitTitle: "Ratios & unit rates",
    activeObjectiveIds: ["66666666-6666-4666-8666-666666666666"],
    objectives: [
      {
        id: "66666666-6666-4666-8666-666666666666",
        text: "Use ratio reasoning to solve unit-rate problems.",
        requirement: "required",
        cognitiveLevel: "apply",
        skillRefs: ["math.ratios.unit-rates"],
        standardCodes: ["6.RP.A.2"],
      },
    ],
    validatedStandards: ["6.RP.A.2"],
    effectiveFrom: "2026-08-24",
    effectiveTo: null,
  },
  pacing: {
    calendarId: "77777777-7777-4777-8777-777777777777",
    calendarScope: "DISTRICT",
    pacingPlanId: "88888888-8888-4888-8888-888888888888",
    pacingWeekId: "99999999-9999-4999-8999-999999999999",
    calendarState: "instruction",
    weekStart: "2026-08-24",
    weekEnd: "2026-08-28",
    breakId: null,
    breakKind: null,
  },
  externalFocus: null,
  holiday: null,
  degradation: null,
  provenance: {
    resolverVersion: "instructional-target/1",
    sourceVersion: "2026-08-20T00:00:00Z",
    assignmentVersion: "33333333-3333-4333-8333-333333333333",
    externalSyncRunId: null,
    resolutionHash: `sha256:${"a".repeat(64)}`,
  },
};

/** V1.4 — the "Same goal, different path" learner descriptor. */
export const whyLessonDescriptorFixture: WhyLessonDescriptor = {
  goal: {
    unitTitle: "Ratios & unit rates",
    objectiveText: "Use ratio reasoning to solve unit-rate problems.",
    classLabel: "Grade 6 Math",
    gradeBand: "6",
  },
  adaptations: [
    { kind: "language", learnerSafeLabel: "Shorter sentences and everyday words" },
    { kind: "chunking", learnerSafeLabel: "Problems broken into 3 small steps" },
    { kind: "scaffold", learnerSafeLabel: "A worked example before you try" },
  ],
  goalUnchanged: true,
  source: "teacher_uploaded_plan",
  checkedAt: "2026-08-27T12:00:00Z",
};

/** V1.4 — a parent-approved active winter-break plan. */
export const holidayPlanFixture: HolidayPlan = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  learnerId: "22222222-2222-4222-8222-222222222222",
  breakRef: {
    calendarId: "77777777-7777-4777-8777-777777777777",
    breakId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Winter break",
    startDate: "2026-12-21",
    endDate: "2027-01-01",
    timezone: "America/Chicago",
  },
  status: "ACTIVE",
  version: 2,
  preferences: {
    availableDays: ["2026-12-22", "2026-12-23", "2026-12-28"],
    preferredTimes: ["morning"],
    maxMinutesPerDay: 20,
    restDays: ["2026-12-25"],
    offlineDays: ["2026-12-31"],
    emphasizeSubjects: ["math"],
    excludeSubjects: [],
    focus: "review",
  },
  days: [
    {
      date: "2026-12-22",
      kind: "activity",
      activities: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          subject: "math",
          tutor: "nova",
          objectiveId: "66666666-6666-4666-8666-666666666666",
          objectiveText: "Use ratio reasoning to solve unit-rate problems.",
          activityType: "review",
          minutes: 15,
          whySelected: "Your class worked on this in the fall.",
          adaptationExpected: "Short steps with pictures first.",
          optional: false,
          status: "completed",
          sourceRef: { kind: "unmastered_objective", label: "Ratios & unit rates" },
        },
      ],
    },
    { date: "2026-12-25", kind: "rest", activities: [] },
  ],
  totals: { plannedMinutes: 15, activeDays: 1, restDays: 1 },
  approval: {
    approvedBy: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    approvedAt: "2026-12-20T10:00:00Z",
    reminderPreference: "daily",
  },
  provenance: {
    recommendationInputs: ["unmastered_required_objectives", "parent_availability", "rest_days"],
    generatedAt: "2026-12-19T09:00:00Z",
  },
};

/** CC-08: observations only — no mastery value anywhere on the payload. */
const lessonCompletionObservationBody: Omit<LessonCompletionObservation, "evidenceHash"> = {
  contractVersion: "2",
  attemptId: "attempt-8f3c1b2a-4d5e-4f60-9a71-0b2c3d4e5f60",
  sessionId: "11111111-1111-4111-8111-111111111111",
  learnerId: "22222222-2222-4222-8222-222222222222",
  tenantId: "33333333-3333-4333-8333-333333333333",
  contentVersion: `cv1:${"a".repeat(64)}`,
  curriculumVersionId: "44444444-4444-4444-8444-444444444444",
  skillGraphVersion: "catalogue:" + "b".repeat(16),
  timings: {
    startedAt: "2026-03-01T10:00:00Z",
    completedAt: "2026-03-01T10:12:30Z",
    activeMs: 600_000,
  },
  observations: [
    {
      itemId: "check-1",
      skillId: "math.3.nf.1",
      responseKind: "choice",
      responseKey: "b",
      correct: true,
      responseMs: 8_200,
      capturedAt: "2026-03-01T10:04:10Z",
      supported: false,
      hintsUsed: 0,
    },
    {
      itemId: "check-2",
      skillId: "math.3.nf.1",
      responseKind: "math",
      responseKey: "3/4",
      correct: false,
      responseMs: 14_900,
      capturedAt: "2026-03-01T10:09:40Z",
      supported: true,
      hintsUsed: 1,
    },
  ],
};

export const lessonCompletionObservationFixture: LessonCompletionObservation = {
  ...lessonCompletionObservationBody,
  evidenceHash: computeObservationEvidenceHash(lessonCompletionObservationBody),
};

export const brainStateCommandFixture: BrainStateCommand = {
  commandType: "brain.scaffold.apply_evidence",
  idempotencyKey: "brain-cmd:scaffold:11111111-1111-4111-8111-111111111111",
  tenantId: "33333333-3333-4333-8333-333333333333",
  learnerId: "22222222-2222-4222-8222-222222222222",
  sourceService: "learning-svc",
  sourceEventId: "11111111-1111-4111-8111-111111111111",
  observedAt: "2026-03-01T10:12:30Z",
  expectedStateSeq: 4,
  payload: {
    difficultyBand: "on_grade",
    evidence: [{ skillCode: "math.3.nf.1", attempted: 2, correct: 1, supports: 1 }],
  },
};

/* --------------------- Curriculum authority graph (CC-12) -------------- */

import type {
  CurriculumAuthorityCoverage,
  CurriculumAuthorityRecord,
  CurriculumAuthorityResolution,
  CurriculumUnresolvedAuthority,
} from "./curriculum-authority.js";
// CC-26: the crosswalk fixtures live in their own module (a candidate and a
// reviewed record); re-exported so `./fixtures` consumers see one surface.
import { curriculumCrosswalkCandidateFixture } from "./curriculum-crosswalk-fixture.js";

export {
  curriculumCrosswalkApprovedFixture,
  curriculumCrosswalkCandidateFixture,
} from "./curriculum-crosswalk-fixture.js";

/** England's DfE — a registered authority with one evidenced edition. */
export const curriculumAuthorityRecordFixture: CurriculumAuthorityRecord = {
  authorityId: "gb-eng-dfe",
  displayName: "Department for Education (England)",
  authorityType: "constituent_nation",
  jurisdictionPath: ["GB", "GB-ENG"],
  parentAuthorityId: null,
  frameworkFamilyId: "gb-eng-nc",
  frameworkFamilyName: "National Curriculum in England",
  legacyFrameworkCode: "UK-NC",
  languages: ["en-GB"],
  gradeSchemeId: "GB-KS",
  subjects: ["ela", "math"],
  subjectsEvidence: "catalogue:packages/content-pack/data/gb/catalogue.json (mathematics, English)",
  editions: [
    {
      versionId: "gb-eng-dfe:nc-2014",
      authorityId: "gb-eng-dfe",
      edition: "2014",
      effectiveFrom: "2014-09-01",
      effectiveTo: null,
      supersedesVersionId: null,
      supersededByVersionId: null,
      languages: ["en-GB"],
      gradeSchemeId: "GB-KS",
      subjects: ["ela", "math"],
      sourceCardIds: [],
      evidence: "public_record: National curriculum in England framework document",
      recordDigest: "sha256:" + "c".repeat(64),
    },
  ],
  syncSourceIds: ["gb-national-curriculum"],
  sourceCardIds: [],
  selectable: true,
  notes: "",
};

/** Registered-only coverage: the honest default for an authority with no served content. */
export const curriculumAuthorityCoverageFixture: CurriculumAuthorityCoverage = {
  authorityId: "us-tx-tea",
  state: "registered",
  contentServed: false,
  trainingEligible: false,
  certified: false,
  sourceDiscovered: false,
  totals: { referenceIngested: 0, crosswalked: 0, contentGrounded: 0, trainingEligible: 0, certified: 0 },
  cells: [],
  frameworksServedInJurisdiction: [
    { frameworkFamilyId: "us-ccss", ownerAuthorityId: "us-ccss", skills: 1129, isOwnFramework: false },
  ],
  derivedFrom: { curriculumVersion: "cv-263f9e88052a2d69", graphVersion: "cag-35e7077322667bb3" },
  note: "Counts derive from the served catalogue. 'registered' means the authority exists in the graph and nothing more.",
};

/** A resolved lookup: every pin present, coverage derived. */
export const curriculumAuthorityResolutionFixture: CurriculumAuthorityResolution = {
  status: "resolved",
  evidence: "jurisdiction_default",
  authorityId: "gb-eng-dfe",
  coverageAuthorityId: "gb-eng-dfe",
  authorityDisplayName: "Department for Education (England)",
  authorityType: "constituent_nation",
  jurisdictionPath: ["GB", "GB-ENG"],
  frameworkFamilyId: "gb-eng-nc",
  legacyFrameworkCode: "UK-NC",
  authorityVersionId: "gb-eng-dfe:nc-2014",
  edition: "2014",
  editionEffectiveFrom: "2014-09-01",
  editionEffectiveTo: null,
  editionSupersededByVersionId: null,
  editionEvidence: "public_record: National curriculum in England framework document",
  language: "en-GB",
  availableLanguages: ["en-GB"],
  gradeScheme: { schemeId: "GB-KS", mapped: true },
  gradePin: { requestedLabel: "Year 1", nativeLabel: "Year 1", normalizedBands: ["K"], entryAge: 5, exitAge: 5 },
  asOf: "2026-09-01",
  resolvedJurisdiction: {
    country: "GB",
    subdivision: "GB-ENG",
    subdivisionName: "England",
    path: ["GB", "GB-ENG"],
    jurisdictionDefaultAuthorityId: "gb-eng-dfe",
    districtId: "gb-england",
    districtName: "England (National Curriculum)",
  },
  districtId: "gb-england",
  districtName: "England (National Curriculum)",
  coverage: {
    authorityId: "gb-eng-dfe",
    state: "content_grounded",
    contentServed: true,
    trainingEligible: false,
    certified: false,
    sourceDiscovered: true,
    totals: { referenceIngested: 3, crosswalked: 0, contentGrounded: 3, trainingEligible: 0, certified: 0 },
    cells: [
      {
        authorityId: "gb-eng-dfe",
        authorityVersionId: "gb-eng-dfe:nc-2014",
        versionAttribution: "sole_edition",
        subject: "math",
        gradeBand: "K",
        language: null,
        counts: { referenceIngested: 3, crosswalked: 0, contentGrounded: 3, trainingEligible: 0, certified: 0 },
        state: "content_grounded",
      },
    ],
    frameworksServedInJurisdiction: [
      { frameworkFamilyId: "gb-eng-nc", ownerAuthorityId: "gb-eng-dfe", skills: 5, isOwnFramework: true },
    ],
    derivedFrom: { curriculumVersion: "cv-263f9e88052a2d69", graphVersion: "cag-35e7077322667bb3" },
    note: "Counts derive from the served catalogue.",
  },
  overridden: [],
  evidenceConsidered: [{ tier: "jurisdiction_default", path: ["GB", "GB-ENG"], authorityId: "gb-eng-dfe" }],
  warnings: [],
  graphVersion: "cag-35e7077322667bb3",
};

/** An explicit unresolved result: a bare "GB" is four curricula, not one. */
export const curriculumAuthorityUnresolvedFixture: CurriculumUnresolvedAuthority = {
  status: "unresolved",
  reason: "selection_required",
  selectionRequired: true,
  candidates: [
    {
      authorityId: "gb-eng-dfe",
      displayName: "Department for Education (England)",
      authorityType: "constituent_nation",
      jurisdictionPath: ["GB", "GB-ENG"],
      frameworkFamilyId: "gb-eng-nc",
      selectable: true,
      coverageState: "content_grounded",
    },
    {
      authorityId: "gb-sct-es",
      displayName: "Education Scotland / Scottish Government",
      authorityType: "constituent_nation",
      jurisdictionPath: ["GB", "GB-SCT"],
      frameworkFamilyId: "gb-sct-cfe",
      selectable: true,
      coverageState: "registered",
    },
  ],
  availableLanguages: [],
  message: "England, Scotland, Wales and Northern Ireland each have their own curriculum.",
  resolvedJurisdiction: {
    country: "GB",
    subdivision: null,
    subdivisionName: null,
    path: ["GB"],
    jurisdictionDefaultAuthorityId: null,
    districtId: null,
    districtName: null,
  },
  evidenceConsidered: [],
  warnings: [],
  graphVersion: "cag-35e7077322667bb3",
};

/**
 * AIVO tutor training example (CC-27): a template-generated, educator-approved
 * Socratic turn. Every digest is a fixed synthetic value; the reviewer handle
 * is a pseudonymous ledger reference, never a name.
 */
export const aivoTutorTrainingExampleFixture: AivoTutorTrainingExample = {
  contractVersion: "1.0.0",
  exampleId: "sft.nova.math.3-5.socratic_dialogue.0001",
  tutorKey: "nova",
  subjectId: "math",
  curriculum: {
    authorityId: "us-ccss",
    curriculumVersionId: "us-ccss:2010",
    language: "en-US",
    jurisdictionPath: ["US"],
  },
  gradeBand: "3-5",
  functioningLevel: "SUPPORTED",
  skill: {
    skillId: "ccss.math.3.md.c.7",
    prerequisiteSkillIds: ["ccss.math.3.oa.a.1"],
    catalogueDigest: "sha256:1111111111111111111111111111111111111111111111111111111111111111",
  },
  interactionType: "socratic_dialogue",
  audience: "learner",
  observation: {
    taskPrompt: "A garden bed is 6 feet long and 4 feet wide. What is its area in square feet?",
    priorTurns: [{ role: "tutor", text: "Let's picture the garden bed as a rectangle." }],
    learnerUtterance: "20",
    expectedAnswer: "24",
    attemptsOnTask: 1,
    hintsUsed: 0,
    isCorrect: false,
    learnerState: { mastery_band: "developing", preferred_modality: "visual", recent_miss_streak: 1 },
  },
  allowedTools: ["get_skill_position", "read_math_work"],
  candidateActions: [
    { kind: "remediate", allowed: true, reasonCodes: [] },
    { kind: "say", allowed: true, reasonCodes: [] },
  ],
  selected: {
    action: { kind: "say" },
    responseText:
      "You added the two sides. Area covers the whole inside. If we draw 4 rows with 6 squares in each row, how many squares is that?",
  },
  hintLevel: 2,
  misconceptions: [
    { code: "misconception.math.area-as-perimeter", label: "adds side lengths for area", addressed: true },
  ],
  accommodations: { scaffolds: ["visual_structure", "chunking"], notes: "one question per turn" },
  reasonCodes: ["answer_incorrect", "elicit_reasoning", "misconception_named"],
  verdicts: {
    safety: "pass",
    privacy: "pass",
    toolVerification: { status: "not_applicable", method: null, evidenceDigest: null },
  },
  sourceReferences: [
    {
      kind: "skill_graph",
      sourceId: "aivo-skill-catalogue",
      version: "1",
      contentSha256: "1111111111111111111111111111111111111111111111111111111111111111",
    },
    {
      kind: "pedagogy_seed_bank",
      sourceId: "aivo-pedagogy-sft-seed-bank",
      version: "1.0.0",
      contentSha256: "2222222222222222222222222222222222222222222222222222222222222222",
    },
  ],
  rightsBasis: {
    kind: "aivo_owner_attestation",
    reference: "AIVO-SFT-OWNER-ATTEST-2026-001",
    evidenceDigest: "sha256:3333333333333333333333333333333333333333333333333333333333333333",
  },
  generator: {
    mode: "template",
    generatorId: "aivo_ml.corpus.sft_corpus.generator",
    generatorVersion: "1",
    promptDigest: "sha256:4444444444444444444444444444444444444444444444444444444444444444",
    temperature: null,
    seed: 20260901,
    moderation: {
      provider: "aivo_ml.corpus.sft_corpus.verification",
      version: "1",
      policyDigest: "sha256:5555555555555555555555555555555555555555555555555555555555555555",
    },
    teacher: null,
  },
  reviewer: {
    state: "approved",
    role: "educator",
    reviewedAt: "2026-09-01T12:00:00Z",
    reviewerRef: "reviewer-ledger:r-0007",
    notes: null,
    decisionDigest: "sha256:6666666666666666666666666666666666666666666666666666666666666666",
  },
  counterexample: null,
};

/* ------------------ Four-area Discovery baseline (V1.6) ------------------ */

import {
  communicationProfileFixture,
  discoveryBundleCoverageFixture,
  familyLearningProfileViewV2Fixture,
  familyLearningProfileViewV2_1Fixture,
  measurementClaimFixture,
  placementAreasFixture,
  roleScopedPlacementSummaryFixture,
  selProfileFixture,
  subjectInstructionalContextFixture,
  subjectMeasurementFixture,
} from "./four-area-fixtures.js";

export * from "./four-area-fixtures.js";

/* ---------------------- Lesson journey (lesson-journey.ts) ---------------------- */

export const teacherMaterialResponseFixture = {
  unitId: "unit-fractions-number-line",
  objectiveId: "obj-place-fractions",
  excerpts: [
    {
      kind: "worked_example",
      text: "Mark 0 and 1. Split the space into 4 equal parts. Count 3 jumps from 0: that point is 3/4.",
      anchor: { documentId: "doc-syllabus-term2", page: 4, section: "Worked example 2" },
      unitId: "unit-fractions-number-line",
      objectiveId: "obj-place-fractions",
      contentHash: "5b0f7f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4",
    },
  ],
  sourceVersionId: "ver-term2-2026",
  degradedReason: null,
} as const;

export const instructionalTargetResponseFixture = {
  learnerId: "learner-amara",
  subject: "math",
  source: "teacher_uploaded_plan",
  steers: true,
  objectiveId: "obj-place-fractions",
  objectiveText: "Place fractions on a number line",
  unitId: "unit-fractions-number-line",
  unitTitle: "Fractions on a number line",
  skillIds: ["math.fractions.number_line"],
  binding: "bound",
  classClaimAllowed: true,
  pacingWeekStart: "2026-12-07",
  degradedReason: null,
} as const;

export const learnerHistoryForGenerationFixture = {
  masteryBand: "low",
  masteryTrend: "declining",
  recentMisconceptions: ["misc.math.frac.add-denominators"],
} as const;

export const curriculumSourceHonestyFixture = {
  state: "stand_in",
  fallbackUsed: true,
  standardsStandIn: { framework: "ccss", reason: "state_pack_not_ingested" },
  unverifiedStandards: [],
} as const;

export const objectiveCoverageLearningFixture = {
  gradedAttempts: 6,
  independentCorrect: 5,
  learningStatus: "secure",
} as const;

export const classObjectiveStatusSignalMetadataFixture = {
  subjectKey: "math",
  objectiveId: "obj-place-fractions",
  objectiveText: "Place fractions on a number line",
  weekOf: "2026-12-07",
  coverageState: "taught",
  learningStatus: "developing",
  coverageSource: "syllabus_unit",
} as const;

export const curriculumSourceFallbackSignalMetadataFixture = {
  subjectKey: "math",
  fallbackKind: "grade_level_fallback",
  unmappedObjectiveCount: null,
  schoolEnrolled: false,
} as const;

import {
  adultAlertFixture,
  learnerPresentationFixture,
  learnerSupportProfileFixture,
  supportContextFixture,
  trialRecordFixture,
} from "./learner-support-fixtures.js";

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
  EvaluationSuiteRef: evaluationSuiteRefFixture,
  PrivateHoldoutRef: privateHoldoutRefFixture,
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
  AdaptationExplanation: adaptationExplanationFixture,
  ResolvedInstructionalTarget: resolvedInstructionalTargetFixture,
  WhyLessonDescriptor: whyLessonDescriptorFixture,
  HolidayPlan: holidayPlanFixture,
  LessonCompletionObservation: lessonCompletionObservationFixture,
  BrainStateCommand: brainStateCommandFixture,
  CurriculumAuthorityRecord: curriculumAuthorityRecordFixture,
  CurriculumAuthorityCoverage: curriculumAuthorityCoverageFixture,
  CurriculumAuthorityResolution: curriculumAuthorityResolutionFixture,
  AivoTutorTrainingExample: aivoTutorTrainingExampleFixture,
  CurriculumCrosswalkRecord: curriculumCrosswalkCandidateFixture,
  StandardRef: standardRefFixture,
  LearnerInteractionEventV2: learnerInteractionEventV2Fixture,
  LearnerSkillMemoryState: learnerSkillMemoryStateFixture,
  LearnerMisconceptionHypothesis: learnerMisconceptionHypothesisFixture,
  MisconceptionRemediationRecipe: misconceptionRemediationRecipeFixture,
  LanguageContext: languageContextFixture,
  GroundingReceipt: groundingReceiptFixture,
  DiscoveryBundleCoverage: discoveryBundleCoverageFixture,
  MeasurementClaim: measurementClaimFixture,
  SubjectMeasurement: subjectMeasurementFixture,
  CommunicationProfile: communicationProfileFixture,
  SelProfile: selProfileFixture,
  FamilyLearningProfileView: familyLearningProfileViewV2Fixture,
  RoleScopedPlacementSummary: roleScopedPlacementSummaryFixture,
  SubjectInstructionalContext: subjectInstructionalContextFixture,
  PlacementAreas: placementAreasFixture,
  FamilyLearningProfileViewV2_1: familyLearningProfileViewV2_1Fixture,
  TeacherMaterialResponse: teacherMaterialResponseFixture,
  InstructionalTargetResponse: instructionalTargetResponseFixture,
  LearnerHistoryForGeneration: learnerHistoryForGenerationFixture,
  CurriculumSourceHonesty: curriculumSourceHonestyFixture,
  ObjectiveCoverageLearning: objectiveCoverageLearningFixture,
  ClassObjectiveStatusSignalMetadata: classObjectiveStatusSignalMetadataFixture,
  CurriculumSourceFallbackSignalMetadata: curriculumSourceFallbackSignalMetadataFixture,
  LearnerSupportProfile: learnerSupportProfileFixture,
  LearnerPresentation: learnerPresentationFixture,
  SupportContext: supportContextFixture,
  TrialRecord: trialRecordFixture,
  AdultAlert: adultAlertFixture,
  ...LESSON_VIDEO_CONTRACT_FIXTURES,
} as const;

export * from "./learner-support-fixtures.js";
export * from "./learner-support-parity.js";
export * from "./learner-safety-fixtures.js";
export * from "./learner-safety-lexicon-file.js";
