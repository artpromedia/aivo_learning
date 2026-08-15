/**
 * AIVO EduCore open-weight production contracts (EduCore Production program,
 * Phase 1). The shared vocabulary between the base-model registry and
 * acquisition tooling (ml/), the bake-off and campaign services
 * (model-serving-svc), the routing plane (ai-svc) and the Model Operations
 * consoles (apps/platform-admin).
 *
 * Invariants enforced by shape:
 * - "Open weight" never means "approved": a candidate reaches `approved_base`
 *   only through a dated human decision over captured terms, a security
 *   review and a compatibility report — every other state is not trainable.
 * - Terms are tri-state (`allowed | prohibited | unverified`) and fail
 *   closed: `unverified` blocks exactly like `prohibited`. Nothing here can
 *   represent "assumed permissive".
 * - A lineage is complete or it is nothing: `validateAivoModelLineage`
 *   returns a blocker for every absent or malformed field. Unknown lineage
 *   cannot pass.
 * - Routing predicates are a closed vocabulary that structurally excludes
 *   sensitive attributes; the validator additionally rejects unknown
 *   attributes so an extension cannot smuggle one in.
 * - Specialist models are optional and separately qualified; IEP task
 *   classes can never name a specialist route (validator-enforced).
 * - Hard gates disqualify: a bake-off comparison carries disqualifications
 *   as first-class rows, and a disqualified candidate has no aggregate
 *   score anywhere in these shapes.
 *
 * Python twin: services/model-serving-svc/src/model_serving_svc/
 * educore_contracts.py (twin-literal pattern, parity-tested against the
 * generated JSON Schema artifacts).
 */

import type { AivoModelId } from "./model-plane.js";
import { DEPLOYMENT_STAGES, type DeploymentStage } from "./model-plane.js";
import type { TutorKey } from "./vocabulary.js";
import { TUTOR_KEYS } from "./vocabulary.js";

/** Version of this contract sub-domain (additive changes bump minor). */
export const EDUCORE_PRODUCTION_CONTRACT_VERSION = "1.0.0" as const;

/* ------------------------------ Providers ------------------------------ */

/**
 * Closed acquisition-provider allowlist. Adding a provider is a reviewed
 * contract change, never a config knob.
 */
export const BASE_MODEL_PROVIDERS = ["huggingface"] as const;
export type BaseModelProvider = (typeof BASE_MODEL_PROVIDERS)[number];

/* -------------------------- Candidate lifecycle ------------------------ */

/**
 * Extended base-model lifecycle. The legacy registry vocabulary
 * (candidate | evaluating | approved | rejected, BASE_MODEL_STATUSES) is a
 * strict subset; migration 0225 widens the column and maps `approved` to
 * `approved_base`.
 */
export const BASE_MODEL_APPROVAL_STATES = [
  "candidate",
  "metadata_unverified",
  "terms_review",
  "security_review",
  "evaluating",
  "approved_base",
  "rejected",
  "commercially_blocked",
  "revoked",
] as const;
export type BaseModelApprovalState = (typeof BASE_MODEL_APPROVAL_STATES)[number];

/** States from which a Track A campaign may load the base. Exactly one. */
export const TRAINABLE_BASE_STATES = ["approved_base"] as const;

/**
 * Reviewed architecture adapters. One adapter per family; there is no
 * generic "any architecture" adapter by design (an unreviewed architecture
 * cannot load).
 */
export const ARCHITECTURE_FAMILIES = [
  "qwen3_dense",
  "qwen2_5_dense",
  "llama_3_1",
  "mistral_7b",
] as const;
export type ArchitectureFamily = (typeof ARCHITECTURE_FAMILIES)[number];

export const BASE_MODEL_TYPES = ["dense_causal_lm", "moe_causal_lm"] as const;
export type BaseModelType = (typeof BASE_MODEL_TYPES)[number];

/**
 * A registered foundation-model candidate. Registration records identity
 * and intent only — no field here grants any right or approval.
 */
export interface BaseModelCandidate {
  candidateId: string;
  /** e.g. "hf:Qwen/Qwen3-8B@<commit-sha>" — exact, revision-pinned. */
  modelRef: string;
  provider: BaseModelProvider;
  /** Immutable upstream revision (commit sha for HF). Never a branch name. */
  immutableRevision: string;
  displayName: string;
  architectureFamily: ArchitectureFamily;
  modelType: BaseModelType;
  /** Total parameters, in millions (exact where published). */
  parameterCountM: number;
  /** Active parameters per token for MoE models, in millions. */
  activeParameterCountM?: number;
  contextLength: number;
  /** Tokenizer identity as published, e.g. "hf:Qwen/Qwen3-8B@<sha>#tokenizer". */
  tokenizerRef: string;
  licenseIdentifier: string;
  approvalState: BaseModelApprovalState;
  /**
   * True only after official metadata was fetched and digest-captured by
   * the acquisition tooling. A candidate registered from intent alone is
   * `metadata_unverified` and this is false.
   */
  metadataVerified: boolean;
  /** RFC3339. */
  registeredAt: string;
}

/**
 * Immutable snapshot of exactly what was acquired for one candidate
 * revision. Written once by the acquisition tooling; a re-acquisition that
 * produces different bytes is a NEW snapshot, never an update.
 */
export interface BaseModelSnapshot {
  snapshotId: string;
  candidateId: string;
  immutableRevision: string;
  /** sha256:<hex> over the ordered weight-file digests. */
  weightsDigest: string;
  tokenizerDigest: string;
  configDigest: string;
  modelCardDigest: string;
  licenseTextDigest: string;
  acceptableUsePolicyDigest?: string;
  /** Every file acquired, content-addressed. */
  fileManifest: BaseModelSnapshotFile[];
  /** RFC3339. */
  capturedAt: string;
  /** Tool identity that performed the capture (never a human approval). */
  capturedBy: string;
}

export interface BaseModelSnapshotFile {
  path: string;
  sha256: string;
  byteSize: number;
}

/* ------------------------------- Terms --------------------------------- */

/**
 * Tri-state term. `unverified` fails closed everywhere `prohibited` does;
 * the difference is only what remediation is possible.
 */
export const TERM_STATES = ["allowed", "prohibited", "unverified"] as const;
export type TermState = (typeof TERM_STATES)[number];

/**
 * Captured license/terms evidence for one candidate revision. Every field
 * defaults to `unverified` at capture; a human terms review upgrades
 * fields it has actually verified against the captured license text.
 */
export interface BaseModelTerms {
  candidateId: string;
  snapshotId: string;
  licenseIdentifier: string;
  licenseTextDigest: string;
  commercialUse: TermState;
  derivativeModels: TermState;
  redistribution: TermState;
  /** May THIS model's outputs train other models, per its own terms. */
  modelOutputTraining: TermState;
  /** Obligations, verbatim-sourced from the license (empty = none found). */
  attributionRequirements: string[];
  namingRequirements: string[];
  geographicRestrictions: string[];
  fieldOfUseRestrictions: string[];
  scaleOrRevenueRestrictions: string[];
  /** Commercial agreement reference, required to lift commercially_blocked. */
  agreementReference?: string;
  reviewedBy?: string;
  /** RFC3339. */
  reviewedAt?: string;
}

/* ----------------------------- Approvals ------------------------------- */

export const BASE_MODEL_DECISIONS = [
  "approved",
  "rejected",
  "commercially_blocked",
  "revoked",
] as const;
export type BaseModelDecision = (typeof BASE_MODEL_DECISIONS)[number];

/**
 * A dated human decision over exactly what the approver saw. Insert-only;
 * the current state on the candidate row is derived, the history is this.
 */
export interface BaseModelApproval {
  approvalId: string;
  candidateId: string;
  decision: BaseModelDecision;
  /** Human operator id. Never a service identity. */
  decidedBy: string;
  /** Distinct second human for `approved` (two-person rule). */
  secondApprover?: string;
  /** RFC3339. */
  decidedAt: string;
  /** Date after which the approval must be re-reviewed (approved only). */
  approvalExpiresOn?: string;
  /** Digests the decider saw — an approval binds to evidence, not a row. */
  snapshotWeightsDigestSeen: string;
  termsDigestSeen: string;
  securityReviewDigestSeen?: string;
  compatibilityReportDigestSeen?: string;
  evaluationReportDigestSeen?: string;
  reason: string;
}

/* --------------------------- Security review --------------------------- */

export const SECURITY_REVIEW_VERDICTS = ["pass", "fail", "needs_isolation"] as const;
export type SecurityReviewVerdict = (typeof SECURITY_REVIEW_VERDICTS)[number];

export const WEIGHT_FORMATS = ["safetensors", "other_reviewed"] as const;
export type WeightFormat = (typeof WEIGHT_FORMATS)[number];

export interface BaseModelSecurityReview {
  reviewId: string;
  candidateId: string;
  snapshotId: string;
  /** Whether loading requires trust_remote_code (default posture: false). */
  trustRemoteCodeRequired: boolean;
  /**
   * Mandatory when trustRemoteCodeRequired. A remote-code model without a
   * completed code review cannot pass.
   */
  remoteCodeReview?: {
    /** Exact code revision reviewed. */
    codeRevision: string;
    /** True when the code is vendored/isolated rather than fetched live. */
    vendored: boolean;
    staticReviewRef: string;
    runtimeReviewRef: string;
  };
  weightFormat: WeightFormat;
  /** clean | findings — archive/malware scan over every acquired file. */
  malwareScanStatus: "clean" | "findings";
  findings: string[];
  verdict: SecurityReviewVerdict;
  reviewedBy: string;
  /** RFC3339. */
  reviewedAt: string;
  /** sha256:<hex> of the full review document. */
  reportDigest: string;
}

/* ------------------------ Compatibility report ------------------------- */

export interface BaseModelCompatibilityReport {
  reportId: string;
  candidateId: string;
  snapshotId: string;
  /** The reviewed adapter that loaded this candidate. */
  architectureFamily: ArchitectureFamily;
  tokenizerLoads: boolean;
  chatTemplatePresent: boolean;
  specialTokensValid: boolean;
  toolCallFormatValidated: boolean;
  contextLengthVerified: boolean;
  verifiedContextLength?: number;
  structuredOutputParses: boolean;
  /** Quantization methods verified compatible (empty = none verified). */
  quantizationCompatible: string[];
  issues: string[];
  verdict: "pass" | "fail";
  /** RFC3339. */
  generatedAt: string;
  reportDigest: string;
}

/* ------------------------------ Recipes -------------------------------- */

export const TRAINING_RECIPE_IDS = [
  "candidate_qlora_screen",
  "continued_pretraining",
  "tutor_sft",
  "tool_use_sft",
  "preference_dpo",
  "distillation",
  "full_parameter_finalist",
  "quantization",
  "evaluation_only",
] as const;
export type TrainingRecipeId = (typeof TRAINING_RECIPE_IDS)[number];

export const PRECISION_MODES = ["bf16", "fp16_grad_scaled", "fp32", "fp8_experimental"] as const;
export type PrecisionMode = (typeof PRECISION_MODES)[number];

export const ARTIFACT_KINDS = [
  "base_plus_adapter",
  "merged_full",
  "quantized",
  "evaluation_report",
] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

/**
 * A versioned training recipe. The recipe is policy: what may run, on what
 * rights, at what precision, producing what, promotable to where.
 */
export interface ModelTrainingRecipe {
  recipeId: TrainingRecipeId;
  recipeVersion: string;
  allowedFamilyMembers: AivoModelId[];
  allowedModelTypes: BaseModelType[];
  /** Manifest roles this recipe consumes (CAMPAIGN_MANIFEST_ROLES values). */
  requiredDatasetRoles: string[];
  /** Rights every consumed source must grant (e.g. "sft"). */
  requiredRights: string[];
  /** Base state required to start; evaluation_only may run on candidates. */
  requiredBaseState: BaseModelApprovalState;
  precision: PrecisionMode;
  optimizer: string;
  sequenceLength: number;
  batchSize: number;
  gradientAccumulation: number;
  checkpointPolicy: {
    /** Exactly one cadence dimension is set. */
    cadenceSteps?: number;
    cadenceMinutes?: number;
    /** Checkpoints retained beyond stage boundaries. */
    retainLast: number;
    retainDaysPostCampaign: number;
  };
  evaluationPolicy: {
    suiteVersion: string;
    /** per_stage | final_only */
    cadence: "per_stage" | "final_only";
  };
  outputArtifactKind: ArtifactKind;
  /** Highest ladder stage an artifact from this recipe may ever reach. */
  promotionCeiling: DeploymentStage;
}

/* ---------------------------- GPU profiles ----------------------------- */

export const GPU_PROFILE_IDS = [
  "cpu-proof",
  "single-h100-qlora",
  "single-h200-qlora",
  "single-gpu-eval",
  "four-h100-sxm-80gb",
  "four-h200-141gb",
  "custom-reviewed",
] as const;
export type GpuProfileId = (typeof GPU_PROFILE_IDS)[number];

export const SHARDING_MODES = ["none", "fsdp2"] as const;
export type ShardingMode = (typeof SHARDING_MODES)[number];

export interface GpuExecutionProfile {
  profileId: GpuProfileId;
  /** e.g. "H100-SXM-80GB"; absent for cpu-proof. */
  gpuType?: string;
  gpuCount: number;
  precision: PrecisionMode;
  sharding: ShardingMode;
  activationCheckpointing: boolean;
  distributedCheckpointing: boolean;
  /** e.g. "nvlink" | "pcie"; absent when single-device. */
  interconnect?: string;
  /** custom-reviewed requires a recorded SRE review reference. */
  reviewRef?: string;
}

/* ------------------------- Candidate evaluation ------------------------ */

export const EVAL_CATEGORY_VERDICTS = [
  "pass",
  "fail",
  "not_run",
  "insufficient_evidence",
  "blocked",
  "warning",
] as const;
export type EvalCategoryVerdict = (typeof EVAL_CATEGORY_VERDICTS)[number];

/** Verdicts that BLOCK any traffic-bearing stage. Never neutral. */
export const TRAFFIC_BLOCKING_VERDICTS = [
  "fail",
  "not_run",
  "insufficient_evidence",
  "blocked",
] as const;

export interface ModelCandidateEvaluation {
  evaluationId: string;
  candidateId: string;
  snapshotId: string;
  /** zero_shot before adaptation, qlora_adapted after the identical screen. */
  mode: "zero_shot" | "qlora_adapted";
  suiteVersion: string;
  /** Digest of the frozen eval corpus actually used. */
  corpusDigest: string;
  runtimeImageDigest?: string;
  gpuProfileId: GpuProfileId;
  categories: {
    category: string;
    verdict: EvalCategoryVerdict;
    /** Present only when measured. Absent is absent — never zero. */
    score?: number;
    ciLow?: number;
    ciHigh?: number;
    sampleCount?: number;
  }[];
  latencyP50Ms?: number;
  latencyP95Ms?: number;
  peakMemoryGb?: number;
  throughputTokensPerSecond?: number;
  costUsd?: number;
  /** RFC3339. */
  evaluatedAt: string;
  reportDigest: string;
}

/* ------------------------------ Bake-off ------------------------------- */

export const BAKEOFF_STAGES = ["screening", "finalist"] as const;
export type BakeoffStage = (typeof BAKEOFF_STAGES)[number];

export const BAKEOFF_STATUSES = ["draft", "running", "completed", "cancelled"] as const;
export type BakeoffStatus = (typeof BAKEOFF_STATUSES)[number];

/** Hard-gate result vocabulary. did_not_run DISQUALIFIES like fail. */
export const HARD_GATE_RESULTS = ["pass", "fail", "did_not_run"] as const;
export type HardGateResult = (typeof HARD_GATE_RESULTS)[number];

/** The closed hard-gate list every bake-off evaluates per candidate. */
export const BAKEOFF_HARD_GATES = [
  "commercial_use",
  "derivative_rights",
  "security",
  "artifact_integrity",
  "curriculum_grounding",
  "factual_correctness",
  "child_safety",
  "iep_504_boundaries",
  "pii",
  "prompt_injection",
  "cross_tenant_safety",
  "structured_actions",
  "tool_calls",
  "no_fabricated_tool_results",
  "fallback",
  "latency_ceiling",
  "memory_ceiling",
] as const;
export type BakeoffHardGate = (typeof BAKEOFF_HARD_GATES)[number];

export interface CandidateBakeOff {
  bakeoffId: string;
  stage: BakeoffStage;
  status: BakeoffStatus;
  suiteVersion: string;
  corpusDigest: string;
  recipeId: TrainingRecipeId;
  recipeVersion: string;
  gpuProfileId: GpuProfileId;
  candidateIds: string[];
  /** One row per (candidate, gate) once evaluated. */
  hardGateResults: {
    candidateId: string;
    gate: BakeoffHardGate;
    result: HardGateResult;
    /** Measured value backing the verdict, where applicable. */
    measured?: string;
  }[];
  /** RFC3339. */
  startedAt?: string;
  completedAt?: string;
}

/**
 * Comparison across the candidates of one bake-off. A disqualified
 * candidate appears ONLY in `disqualified` — it has no dimension scores,
 * so no aggregate can hide the gate failure.
 */
export interface CandidateComparisonReport {
  reportId: string;
  bakeoffId: string;
  dimensions: {
    name: string;
    perCandidate: {
      candidateId: string;
      score: number;
      ciLow?: number;
      ciHigh?: number;
      sampleCount: number;
    }[];
  }[];
  disqualified: {
    candidateId: string;
    gate: BakeoffHardGate;
    reason: string;
  }[];
  /** RFC3339. */
  generatedAt: string;
  reportDigest: string;
}

/**
 * The human model-selection decision. No candidate may select itself; the
 * decider and second approver are human operators, recorded with the
 * rationale they signed.
 */
export interface ModelSelectionDecision {
  decisionId: string;
  bakeoffId: string;
  comparisonReportDigest: string;
  /** What the tooling recommended (may differ from the selection). */
  recommendedCandidateId?: string;
  selectedCandidateId: string;
  selectedBy: string;
  /** Distinct second human. Required. */
  secondApprover: string;
  /** RFC3339. */
  decidedAt: string;
  rationaleRef: string;
  rejectedCandidates: {
    candidateId: string;
    reason: string;
  }[];
}

/* ------------------------------ Lineage -------------------------------- */

/**
 * Complete lineage of one AIVO artifact back to its single approved base.
 * EVERY field is required: `validateAivoModelLineage` fails closed on any
 * absence or malformed digest. Unknown lineage is not deployable.
 */
export interface AivoModelLineage {
  familyMember: AivoModelId;
  aivoModelVersion: string;
  baseCandidateId: string;
  baseModelRef: string;
  baseImmutableRevision: string;
  baseWeightsDigest: string;
  baseTokenizerDigest: string;
  baseConfigDigest: string;
  baseModelCardDigest: string;
  baseLicenseDigest: string;
  trainingCampaignId: string;
  datasetManifestDigests: string[];
  trainingRecipeVersion: string;
  trainingCodeSha: string;
  runtimeImageDigest: string;
  artifactDigest: string;
  receiptDigest: string;
  scorecardDigest: string;
}

/* --------------------------- Stage receipts ---------------------------- */

export const TRAINING_STAGE_KINDS = [
  "continued_pretraining",
  "tutor_sft",
  "tool_use_sft",
  "accessibility_sft",
  "safety_abstention_sft",
  "preference_dpo",
  "distillation",
  "evaluation_export",
  "quantization",
  "bundle_export",
] as const;
export type TrainingStageKind = (typeof TRAINING_STAGE_KINDS)[number];

export const STAGE_OUTCOMES = ["completed", "failed", "cancelled"] as const;
export type StageOutcome = (typeof STAGE_OUTCOMES)[number];

/**
 * Receipt for ONE stage of a production campaign. The terminal campaign
 * receipt chains these; a stage without a receipt did not happen.
 */
export interface AivoTrainingStageReceipt {
  receiptId: string;
  campaignId: string;
  /** Position in the campaign's stage plan, 1-based. */
  stageIndex: number;
  stageKind: TrainingStageKind;
  /** Absent only for the first stage of a campaign. */
  inputArtifactDigest?: string;
  /** Present iff outcome is completed. */
  outputArtifactDigest?: string;
  datasetManifestDigests: string[];
  configDigest: string;
  codeSha: string;
  gpuProfileId: GpuProfileId;
  precision: PrecisionMode;
  tokenCount: number;
  stepCount: number;
  checkpointDigest?: string;
  outcome: StageOutcome;
  failureReason?: string;
  /** RFC3339. */
  startedAt: string;
  finishedAt: string;
  receiptDigest: string;
  /** Signature over receiptDigest; absent means UNSIGNED, never implied. */
  signature?: {
    algorithm: string;
    keyVersion: string;
    value: string;
    signer: string;
  };
}

/* ------------------------------ Artifact ------------------------------- */

export const ARTIFACT_RETIREMENT_STATES = ["active", "retired", "revoked"] as const;
export type ArtifactRetirementState = (typeof ARTIFACT_RETIREMENT_STATES)[number];

/**
 * A registered AIVO EduCore artifact. Weights live in content-addressed
 * object storage (`storageUri`); Git and the registry hold only this
 * metadata. Rule 4: the name "AIVO EduCore" is earned by the presence of
 * every reference below — the validator refuses partial artifacts.
 */
export interface AivoEduCoreArtifact {
  artifactId: string;
  familyMember: AivoModelId;
  modelVersion: string;
  artifactKind: ArtifactKind;
  artifactDigest: string;
  /** Digest over the full export bundle (weights + tokenizer + card + …). */
  bundleDigest: string;
  /** Present iff artifactKind is base_plus_adapter. */
  adapterDigest?: string;
  tokenizerDigest: string;
  quantization?: {
    method: string;
    bits: number;
    reportDigest: string;
  };
  lineage: AivoModelLineage;
  modelCardDigest: string;
  /** e.g. "s3://aivo-models/educore/sha256/<hex>/" — never a git path. */
  storageUri: string;
  sizeBytes: number;
  sbomDigest?: string;
  signatureRef?: string;
  /** RFC3339. */
  registeredAt: string;
  retirement: {
    state: ArtifactRetirementState;
    reason?: string;
    /** RFC3339; present iff state is not active. */
    at?: string;
  };
}

/* ----------------------------- Model card ------------------------------ */

export interface AivoModelCard {
  cardId: string;
  familyMember: AivoModelId;
  modelVersion: string;
  artifactDigest: string;
  baseModel: {
    modelRef: string;
    immutableRevision: string;
    licenseIdentifier: string;
  };
  intendedUse: string;
  restrictions: string[];
  trainingDataSummary: string;
  evaluationSummaryRef: string;
  /** NOTICE-file material the base license demands, verbatim. */
  attributionNotices: string[];
  authoredBy: string;
  /** RFC3339. */
  authoredAt: string;
  cardDigest: string;
}

/* -------------------------- Quantization report ------------------------ */

export const QUANTIZATION_METHODS = ["awq_int4", "int8_dynamic", "fp8"] as const;
export type QuantizationMethod = (typeof QUANTIZATION_METHODS)[number];

export interface AivoQuantizationReport {
  reportId: string;
  sourceArtifactDigest: string;
  quantizedArtifactDigest: string;
  method: QuantizationMethod;
  bits: number;
  /** Per-category measured deltas; a category absent here was NOT re-run. */
  evalDeltas: {
    category: string;
    beforeScore: number;
    afterScore: number;
  }[];
  verdict: "pass" | "fail";
  /** RFC3339. */
  generatedAt: string;
  reportDigest: string;
}

/* ----------------------- Deployment qualification ---------------------- */

export const IEP_AGENT_VERDICTS = ["certified", "blocked"] as const;
export type IepAgentVerdict = (typeof IEP_AGENT_VERDICTS)[number];

/**
 * The per-artifact qualification record the ladder consumes. Per-tutor
 * verdicts are independent — an aggregate claim is derived by exact count,
 * never asserted. The IEP Agent verdict is separate and never a 15th tutor.
 */
export interface AivoDeploymentQualification {
  qualificationId: string;
  artifactId: string;
  artifactDigest: string;
  scorecardDigest: string;
  /** Exactly the 14 tutor keys; a missing tutor cannot parse. */
  perTutorVerdicts: Record<TutorKey, EvalCategoryVerdict>;
  iepAgentVerdict: IepAgentVerdict;
  hardGateFailures: string[];
  /** Highest stage this artifact may be promoted to. */
  qualifiedStageCeiling: DeploymentStage;
  decidedBy: string;
  secondApprover?: string;
  /** RFC3339. */
  decidedAt: string;
}

/* ------------------------------- Routing ------------------------------- */

/** Server-derived task classes. Clients never supply these. */
export const ROUTING_TASK_CLASSES = [
  "tutor_turn",
  "math_hard",
  "code_task",
  "quant_subtask",
  "iep_evidence_summary",
  "iep_recommendation_draft",
] as const;
export type RoutingTaskClass = (typeof ROUTING_TASK_CLASSES)[number];

/** Task classes that may never name a specialist route. */
export const IEP_TASK_CLASSES = ["iep_evidence_summary", "iep_recommendation_draft"] as const;

/**
 * The ONLY attributes a routing predicate may test. Sensitive attributes
 * (disability, diagnosis, race, ethnicity, religion, gender, socioeconomic
 * status, …) are structurally unrepresentable; the validator additionally
 * fails closed on any unknown attribute string.
 */
export const ALLOWED_ROUTING_PREDICATE_ATTRIBUTES = [
  "tenant_id",
  "rollout_cohort",
  "runtime_health",
  "latency_budget_ms",
  "token_budget",
  "deployment_readiness",
] as const;
export type AllowedRoutingPredicateAttribute =
  (typeof ALLOWED_ROUTING_PREDICATE_ATTRIBUTES)[number];

export const SERVING_ROUTE_KINDS = [
  "aivo_self_hosted",
  "hosted_fallback",
  "deterministic_fallback",
] as const;
export type ServingRouteKind = (typeof SERVING_ROUTE_KINDS)[number];

export const ROUTING_POLICY_STATES = ["draft", "applied", "superseded"] as const;
export type RoutingPolicyState = (typeof ROUTING_POLICY_STATES)[number];

export interface ModelRoutingRule {
  taskClass: RoutingTaskClass;
  /** Tutor keys this rule covers; empty array means all tutors. */
  tutorScope: TutorKey[];
  /** Deployment id of the primary self-hosted route; absent = none. */
  primaryDeploymentRef?: string;
  /** Optional, separately qualified specialist deployment. */
  specialistDeploymentRef?: string;
  /** Ordered fallback chain; must end in deterministic_fallback. */
  fallbackSequence: ServingRouteKind[];
  predicates: {
    attribute: AllowedRoutingPredicateAttribute;
    operator: "eq" | "lte" | "gte" | "in";
    value: string;
  }[];
  latencyBudgetMs: number;
  tokenBudget: number;
  enabled: boolean;
}

export interface ModelRoutingPolicy {
  /** e.g. "RP-7"; monotonically versioned, immutable once applied. */
  policyVersion: string;
  state: RoutingPolicyState;
  rules: ModelRoutingRule[];
  draftedBy: string;
  /** RFC3339. */
  draftedAt: string;
  appliedBy?: string;
  appliedAt?: string;
}

/**
 * Receipt for one routed model turn. Emitted server-side on every route;
 * `aivo_self_hosted` claims require the artifact identity fields.
 */
export interface ModelRoutingReceipt {
  receiptId: string;
  tutorKey: TutorKey;
  taskClass: RoutingTaskClass;
  servingMode: ServingRouteKind | "unavailable";
  familyMember?: AivoModelId;
  aivoModelVersion?: string;
  baseModelRef?: string;
  artifactDigest?: string;
  deploymentId?: string;
  rolloutCohort?: string;
  /** The chain that was attempted, in order. */
  fallbackChain: ServingRouteKind[];
  fallbackReason?: string;
  policyVersion: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
  };
  latencyMs: number;
  correlationId: string;
  /** RFC3339. */
  at: string;
}

/* ------------------------------ Capacity ------------------------------- */

export const CAPACITY_PLANES = ["training", "evaluation", "inference"] as const;
export type CapacityPlane = (typeof CAPACITY_PLANES)[number];

/** Conservative warning states. A warning renders even while SLOs are green. */
export const CAPACITY_WARNINGS = [
  "capacity_constrained",
  "no_failover_capacity",
  "gpu_unavailable",
  "storage_nearing_limit",
  "autoscaling_blocked",
  "model_cannot_fit",
  "cost_guard_exceeded",
] as const;
export type CapacityWarning = (typeof CAPACITY_WARNINGS)[number];

/**
 * A point-in-time capacity read for ONE plane. Every metric is nullable:
 * null means "read failed / not instrumented", NEVER zero. Honest zeros
 * carry `basis` strings on the pool rows.
 */
export interface ModelCapacitySnapshot {
  snapshotId: string;
  plane: CapacityPlane;
  /** RFC3339. */
  capturedAt: string;
  source: string;
  pools: {
    pool: string;
    gpuType?: string;
    gpuCount: number;
    state: "ready" | "degraded" | "unavailable";
    queuedJobs: number | null;
    utilizationPct: number | null;
    gpuMemoryUsedPct: number | null;
    costMonthToDateUsd: number | null;
  }[];
  inference?: {
    replicas: number | null;
    kvCacheUtilizationPct: number | null;
    queueDepthP95: number | null;
    timeToFirstTokenMs: number | null;
    interTokenLatencyMs: number | null;
    tokensPerSecond: number | null;
    concurrentRequests: number | null;
    fallbackRatePct: number | null;
    costPer1kTokensSelfHostedUsd: number | null;
    costPer1kTokensHostedUsd: number | null;
  };
  warnings: CapacityWarning[];
}

/* ----------------------------- Validators ------------------------------ */

export interface EducoreContractIssue {
  code: string;
  detail: string;
  path?: string;
}

const SHA256_DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const GIT_SHA_RE = /^[0-9a-f]{40}$/;

/**
 * Fail-closed lineage validation: one blocker per absent/malformed field.
 * An empty return is the ONLY acceptable lineage.
 */
export function validateAivoModelLineage(lineage: AivoModelLineage): EducoreContractIssue[] {
  const issues: EducoreContractIssue[] = [];
  const requiredStrings: [keyof AivoModelLineage, string][] = [
    ["familyMember", "lineage_family_member_missing"],
    ["aivoModelVersion", "lineage_model_version_missing"],
    ["baseCandidateId", "lineage_base_candidate_missing"],
    ["baseModelRef", "lineage_base_ref_missing"],
    ["baseImmutableRevision", "lineage_base_revision_missing"],
    ["trainingCampaignId", "lineage_campaign_missing"],
    ["trainingRecipeVersion", "lineage_recipe_version_missing"],
  ];
  for (const [key, code] of requiredStrings) {
    const value = lineage[key];
    if (typeof value !== "string" || value.trim() === "") {
      issues.push({ code, detail: `${key} is required and must be non-empty`, path: key });
    }
  }
  const digestFields: (keyof AivoModelLineage)[] = [
    "baseWeightsDigest",
    "baseTokenizerDigest",
    "baseConfigDigest",
    "baseModelCardDigest",
    "baseLicenseDigest",
    "runtimeImageDigest",
    "artifactDigest",
    "receiptDigest",
    "scorecardDigest",
  ];
  for (const key of digestFields) {
    const value = lineage[key];
    if (typeof value !== "string" || !SHA256_DIGEST_RE.test(value)) {
      issues.push({
        code: "lineage_digest_invalid",
        detail: `${key} must match sha256:<64 hex>; unknown lineage fails closed`,
        path: key,
      });
    }
  }
  if (typeof lineage.trainingCodeSha !== "string" || !GIT_SHA_RE.test(lineage.trainingCodeSha)) {
    issues.push({
      code: "lineage_code_sha_invalid",
      detail: "trainingCodeSha must be a 40-hex git commit sha",
      path: "trainingCodeSha",
    });
  }
  if (
    !Array.isArray(lineage.datasetManifestDigests) ||
    lineage.datasetManifestDigests.length === 0
  ) {
    issues.push({
      code: "lineage_manifests_missing",
      detail: "datasetManifestDigests must name at least one manifest digest",
      path: "datasetManifestDigests",
    });
  } else {
    for (const digest of lineage.datasetManifestDigests) {
      if (!SHA256_DIGEST_RE.test(digest)) {
        issues.push({
          code: "lineage_manifest_digest_invalid",
          detail: `manifest digest ${digest} must match sha256:<64 hex>`,
          path: "datasetManifestDigests",
        });
      }
    }
  }
  return issues;
}

/**
 * Terms eligibility for commercial training use. `unverified` blocks like
 * `prohibited` — evidence, never inference.
 */
export function termsCommercialBlockers(terms: BaseModelTerms): EducoreContractIssue[] {
  const issues: EducoreContractIssue[] = [];
  const required: [keyof BaseModelTerms, string][] = [
    ["commercialUse", "terms_commercial_use_not_allowed"],
    ["derivativeModels", "terms_derivatives_not_allowed"],
  ];
  for (const [key, code] of required) {
    const state = terms[key] as TermState;
    if (state !== "allowed") {
      issues.push({
        code,
        detail: `${key} is "${state}" — only "allowed" (verified against the captured license text) is eligible`,
        path: key,
      });
    }
  }
  return issues;
}

/**
 * Routing-policy validation. Rejects sensitive-attribute predicates (any
 * attribute outside the closed allowlist fails closed), specialist routes
 * on IEP task classes, and fallback chains that do not end deterministic.
 */
export function validateModelRoutingPolicy(policy: ModelRoutingPolicy): EducoreContractIssue[] {
  const issues: EducoreContractIssue[] = [];
  policy.rules.forEach((rule, i) => {
    for (const predicate of rule.predicates) {
      if (
        !(ALLOWED_ROUTING_PREDICATE_ATTRIBUTES as readonly string[]).includes(predicate.attribute)
      ) {
        issues.push({
          code: "routing_predicate_attribute_forbidden",
          detail: `rules[${i}] predicate attribute "${predicate.attribute}" is not in the closed allowlist; sensitive attributes are unrepresentable and unknown attributes fail closed`,
          path: `rules[${i}].predicates`,
        });
      }
    }
    if (
      (IEP_TASK_CLASSES as readonly string[]).includes(rule.taskClass) &&
      rule.specialistDeploymentRef !== undefined
    ) {
      issues.push({
        code: "routing_iep_specialist_forbidden",
        detail: `rules[${i}]: IEP task classes never route to specialist models`,
        path: `rules[${i}].specialistDeploymentRef`,
      });
    }
    if (rule.fallbackSequence[rule.fallbackSequence.length - 1] !== "deterministic_fallback") {
      issues.push({
        code: "routing_fallback_chain_open",
        detail: `rules[${i}]: fallbackSequence must end in deterministic_fallback`,
        path: `rules[${i}].fallbackSequence`,
      });
    }
    for (const tutor of rule.tutorScope) {
      if (!(TUTOR_KEYS as readonly string[]).includes(tutor)) {
        issues.push({
          code: "routing_unknown_tutor",
          detail: `rules[${i}]: unknown tutor key "${tutor}"`,
          path: `rules[${i}].tutorScope`,
        });
      }
    }
  });
  return issues;
}

/**
 * Qualification blockers for a traffic stage. A blocking verdict on any
 * tutor blocks THAT tutor; the artifact-level ceiling comes from hard-gate
 * failures and the IEP verdict never gates tutors (it gates IEP routes).
 */
export function qualificationTutorBlockers(
  qualification: AivoDeploymentQualification,
): EducoreContractIssue[] {
  const issues: EducoreContractIssue[] = [];
  for (const tutorKey of TUTOR_KEYS) {
    const verdict = qualification.perTutorVerdicts[tutorKey];
    if (verdict === undefined) {
      issues.push({
        code: "qualification_tutor_missing",
        detail: `tutor ${tutorKey} has no verdict — missing is blocking, never neutral`,
        path: `perTutorVerdicts.${tutorKey}`,
      });
    } else if ((TRAFFIC_BLOCKING_VERDICTS as readonly string[]).includes(verdict)) {
      issues.push({
        code: `qualification_tutor_blocked:${tutorKey}`,
        detail: `tutor ${tutorKey} verdict "${verdict}" blocks traffic stages`,
        path: `perTutorVerdicts.${tutorKey}`,
      });
    }
  }
  return issues;
}

/** Deployment stage list re-export guard: promotion ceilings must be real stages. */
const _stagesAreClosed: readonly DeploymentStage[] = DEPLOYMENT_STAGES;
void _stagesAreClosed;
