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
  AdaptationExplanation: adaptationExplanationFixture,
  StandardRef: standardRefFixture,
  LearnerInteractionEventV2: learnerInteractionEventV2Fixture,
  LearnerSkillMemoryState: learnerSkillMemoryStateFixture,
  LearnerMisconceptionHypothesis: learnerMisconceptionHypothesisFixture,
  MisconceptionRemediationRecipe: misconceptionRemediationRecipeFixture,
  LanguageContext: languageContextFixture,
  GroundingReceipt: groundingReceiptFixture,
} as const;
