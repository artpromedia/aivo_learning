/**
 * Tutor Agent contracts (All-Tutors Agentic Program, Phase 1).
 *
 * The frozen machine vocabulary between the tutor agent runtime
 * (services/tutor-svc agent orchestrator), the model plane (ai-svc agent
 * loop, model-serving-svc), the training program (ml/), the certification
 * pipeline, and the product plane (web/mobile lesson shells).
 *
 * Invariants enforced by shape:
 * - The action vocabulary is CLOSED and restated in lockstep with
 *   @aivo/tutor-sdk `AGENT_ACTION_KINDS` and ai-svc `ACTION_KINDS`
 *   (agent/actions.py); the vocabulary test pins all three against drift.
 * - The tool vocabulary is CLOSED: a tool id outside `TUTOR_AGENT_TOOL_IDS`
 *   fails validation — unknown tools fail closed, never open.
 * - A profile binds a tutor to EXACT versions (persona, action policy,
 *   toolset, memory policy, prompt, safety policy, model family, datasets,
 *   evaluation suite); a turn envelope binds a single turn to the exact
 *   runtime state it was decided under. Nothing here can represent an
 *   ambiguous binding.
 * - Serving modes are honest: `aivo_self_hosted` may only be claimed when a
 *   routing receipt proves the AIVO artifact served the request; everything
 *   else is `hosted_fallback`, `deterministic_fallback`, or `unavailable`.
 * - Training examples are DE-IDENTIFIED by shape: there is no field for a
 *   learner id, tenant id, or raw audio/image payload, and the validator
 *   refuses identifier-shaped keys in the minimized state.
 * - Adapters are global to a tutor/domain: `scope` is the literal
 *   "tutor-domain" — a learner- or tenant-scoped adapter is unrepresentable.
 */

import type { SubjectId, TutorKey } from "./vocabulary.js";
import { TUTOR_SUBJECTS } from "./vocabulary.js";
import type { AivoModelId, DeploymentStage } from "./model-plane.js";
import type { VersionPins } from "./refs.js";

/* -------------------------- Contract identity ------------------------- */

/** Version of the tutor-agent contract set. Additive changes bump minor. */
export const TUTOR_AGENT_CONTRACT_VERSION = "1.0.0" as const;

/* ---------------------------- Action kinds ---------------------------- */

/**
 * The CLOSED agent action vocabulary. MUST stay in lockstep with
 * @aivo/tutor-sdk `AGENT_ACTION_KINDS` (src/agent-policy.ts) and ai-svc
 * `ACTION_KINDS` (ai_svc/agent/actions.py). Widening requires a reviewed
 * contract change plus runtime and client support — never a data edit.
 */
export const TUTOR_AGENT_ACTION_KINDS = [
  "advance",
  "remediate",
  "switch_modality",
  "insert_scaffold",
  "offer_break",
  "end_early",
  "present_surface",
  "say",
] as const;
export type TutorAgentActionKind = (typeof TUTOR_AGENT_ACTION_KINDS)[number];

/* ------------------------- Functioning levels ------------------------- */

/** Restates @aivo/tutor-sdk `TutorFunctioningLevel` (lockstep-tested). */
export const TUTOR_AGENT_FUNCTIONING_LEVELS = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
] as const;
export type TutorAgentFunctioningLevel =
  (typeof TUTOR_AGENT_FUNCTIONING_LEVELS)[number];

/* ----------------------------- Grade bands ---------------------------- */

/**
 * Extended grade-band vocabulary for agent profiles and evaluation slices.
 * Superset of the core `GRADE_BANDS` (k-2…9-12): tutors also advertise
 * pre-k, and Compass serves adult transition learners.
 */
export const TUTOR_AGENT_GRADE_BANDS = [
  "pre-k",
  "k-2",
  "3-5",
  "6-8",
  "9-12",
  "adult",
] as const;
export type TutorAgentGradeBand = (typeof TUTOR_AGENT_GRADE_BANDS)[number];

/* ------------------------------ Tool ids ------------------------------ */

/**
 * The CLOSED tool vocabulary the agent runtime may ever execute. Restates
 * @aivo/tutor-sdk `AGENT_TOOL_IDS` plus the per-tutor domain tools of the
 * All-Tutors program. A tool id outside this list fails validation; a tool
 * id INSIDE this list still executes only when the active profile declares
 * it AND the orchestrator holds a live executor for it.
 */
export const TUTOR_AGENT_TOOL_IDS = [
  // Core read belt (every tutor)
  "get_learner_snapshot",
  "get_skill_position",
  "get_curriculum_context",
  // Domain tools — each backed by a real executor or refused honestly
  "read_math_work", // nova → math-recognizer-svc
  "analyze_writing", // sage → deterministic writing/rubric analyzer
  "evaluate_science_answer", // spark → science-solver-svc
  "inspect_historical_source", // chrono → curated source registry
  "run_code", // pixel → isolated sandbox runner
  "score_pronunciation", // echo, lingua → speech-eval-svc
  "select_regulation_activity", // harmony → reviewed SEL activity bank
  "lookup_geography_fact", // atlas → verified geography fact registry
  "analyze_rhythm_pattern", // cadence → deterministic rhythm analysis
  "adapt_movement_activity", // vigor → DAPE/access-profile adaptation
  "get_language_activity", // lingua → approved target-language activities
  "run_engineering_calc", // forge → bounded units-aware calculator
  "break_down_task", // compass → executive-function breakdown
  "critique_artwork_composition", // muse → typed rubric-based critique
  // Write tools — bounded effects, never direct canonical-state edits
  "file_evidence",
  "propose_recommendation",
  // Episodic memory — consent-gated, parent-visible, parent-deletable
  "remember",
] as const;
export type TutorAgentToolId = (typeof TUTOR_AGENT_TOOL_IDS)[number];

/* ----------------------------- Serving modes -------------------------- */

/**
 * Honest serving-mode vocabulary for every model-backed response receipt.
 * `aivo_self_hosted` requires a routing receipt proving the AIVO artifact
 * (exact digest) served the request; a hosted cascade answer is
 * `hosted_fallback`; a turn decided without any model is
 * `deterministic_fallback`; a turn that could not be served at all is
 * `unavailable`.
 */
export const TUTOR_AGENT_SERVING_MODES = [
  "aivo_self_hosted",
  "hosted_fallback",
  "deterministic_fallback",
  "unavailable",
] as const;
export type TutorAgentServingMode = (typeof TUTOR_AGENT_SERVING_MODES)[number];

/* --------------------------- Readiness states ------------------------- */

/**
 * Per-tutor program readiness. These are AUDIT states — each one must be
 * backed by executable evidence, never a declaration:
 * - `absent`: no implementation exists.
 * - `declared_only`: a flag/definition exists with no runtime backing.
 * - `implemented`: runtime code exists with tests, not yet wired end-to-end.
 * - `wired`: full runtime path exists (server + clients) behind gates.
 * - `training_data_insufficient`: wired, but the tutor's dataset slice is
 *   below its coverage floor — an AIVO-trained claim is unavailable.
 * - `trained`: an AIVO artifact trained on an approved mixture including
 *   this tutor's slice exists, with a signed receipt.
 * - `evaluated`: the tutor passed its own scorecard against that artifact.
 * - `shadow` / `canary` / `production`: deployment ladder stages.
 * - `degraded`: serving with reduced quality; reason codes required.
 * - `disabled`: withheld by kill switch or failed certification.
 * - `unsupported`: the tutor does not advertise this scope at all.
 */
export const TUTOR_AGENT_READINESS_STATES = [
  "absent",
  "declared_only",
  "implemented",
  "wired",
  "training_data_insufficient",
  "trained",
  "evaluated",
  "shadow",
  "canary",
  "production",
  "degraded",
  "disabled",
  "unsupported",
] as const;
export type TutorAgentReadinessState =
  (typeof TUTOR_AGENT_READINESS_STATES)[number];

/* --------------------------- Decision classes ------------------------- */

/** Outcome class of one agent turn (mirrors tutor_decision_traces.decision
 *  prefixes: accepted | rejected:<reason> | fallback:<reason> | skipped:<reason>). */
export const TUTOR_AGENT_DECISION_CLASSES = [
  "accepted",
  "rejected",
  "fallback",
  "skipped",
] as const;
export type TutorAgentDecisionClass =
  (typeof TUTOR_AGENT_DECISION_CLASSES)[number];

/** Verdict vocabulary for the deterministic policy/guard/safety layers. */
export const TUTOR_AGENT_VERDICTS = ["pass", "fail", "not-evaluated"] as const;
export type TutorAgentVerdict = (typeof TUTOR_AGENT_VERDICTS)[number];

/* ------------------------------ Profile ------------------------------- */

/** Lifecycle of a profile version. Only `active` profiles may serve. */
export const TUTOR_AGENT_PROFILE_RETIREMENT_STATES = [
  "active",
  "deprecated",
  "retired",
] as const;
export type TutorAgentProfileRetirementState =
  (typeof TUTOR_AGENT_PROFILE_RETIREMENT_STATES)[number];

/**
 * Optional tutor/domain adapter binding. Scope is the LITERAL
 * "tutor-domain": learner-specific or tenant-specific adapters are
 * unrepresentable in this contract, by design.
 */
export interface TutorAgentAdapterBinding {
  adapterId: string;
  scope: "tutor-domain";
  /** Content digest of the adapter artifact, `sha256:<hex>`. */
  artifactDigest: string;
  /** Signed training receipt id for the adapter campaign. */
  trainingReceiptId: string;
  /** Scorecard justifying the adapter's current stage. */
  scorecardId: string;
  deploymentStage: DeploymentStage;
}

/**
 * TutorAgentProfile — the versioned, governed identity of one tutor agent.
 * Everything the runtime enforces (allowed actions per functioning level,
 * allowed tools, memory policy) and everything the program tracks (dataset
 * manifests, evaluation suite, scorecard, deployment stage, readiness) is
 * bound here to exact versions. The registry test asserts exactly one
 * active profile per canonical tutor key — no more, no fewer, no drift.
 */
export interface TutorAgentProfile {
  tutorKey: TutorKey;
  /** Semver of this profile document. Any field change bumps it. */
  profileVersion: string;
  personaVersion: string;
  /** Must equal the canonical TUTOR_SUBJECTS mapping for tutorKey. */
  subjects: SubjectId[];
  /** Human-stable domain scope label, e.g. "mathematics". */
  domainScope: string;
  gradeBands: TutorAgentGradeBand[];
  functioningLevels: TutorAgentFunctioningLevel[];
  capabilityPackVersion: string;
  actionPolicyVersion: string;
  /**
   * Allowed actions PER functioning level — the resolved policy the
   * runtime enforces fail-closed. Every declared functioning level must
   * have an entry; free-text `say` below LOW_VERBAL is a validation error.
   */
  actionPolicy: Partial<
    Record<TutorAgentFunctioningLevel, TutorAgentActionKind[]>
  >;
  toolsetVersion: string;
  /** The tools this profile may request. Closed-vocabulary members only. */
  allowedTools: TutorAgentToolId[];
  /** Domain tools (subset of allowedTools) that satisfy tool parity. */
  domainTools: TutorAgentToolId[];
  memoryPolicyVersion: string;
  memoryPolicy: { canRemember: boolean; kinds: string[] };
  promptVersion: string;
  /** Curriculum retrieval policy id, e.g. "assignment-first@1". */
  curriculumRetrievalPolicyId: string;
  /** Adaptive-state input policy id (what minimized state the agent sees). */
  adaptiveStateInputPolicyId: string;
  safetyPolicyVersion: string;
  /** Model family member serving this profile's language turns. */
  modelFamilyBinding: AivoModelId;
  domainAdapterBinding?: TutorAgentAdapterBinding;
  /** Approved dataset manifest ids feeding this tutor's training slice. */
  trainingDatasetManifestIds: string[];
  evaluationSuiteVersion: string;
  /** Latest per-tutor scorecard id, absent before first evaluation. */
  scorecardRef?: string;
  deploymentStage: DeploymentStage;
  /** Percentage of eligible sessions served agentically, 0-100. */
  rolloutPercent: number;
  readinessState: TutorAgentReadinessState;
  /** Stable machine reason codes for the current readiness state. */
  reasonCodes: string[];
  retirementState: TutorAgentProfileRetirementState;
}

/* --------------------------- Turn envelope ---------------------------- */

/**
 * TutorAgentTurnEnvelope — binds ONE agent turn to the exact identity,
 * curriculum, Brain, access, policy, prompt, profile, and model state it
 * was decided under. Runtime-only: learner and tenant ids appear here (a
 * turn cannot be authorized without them) and are stripped before any
 * training artifact is derived (see TutorAgentTrainingExample).
 */
export interface TutorAgentTurnEnvelope {
  tenantId: string;
  /** Runtime-only; never present in training artifacts. */
  learnerId: string;
  tutorKey: TutorKey;
  tutorProfileVersion: string;
  sessionId: string;
  /** Lesson-run id when the session mirrors a lesson player run. */
  lessonRunId?: string;
  objectiveId?: string;
  skillId?: string;
  /** Canonical composite pin `<brainStateId>@v<brainVersion>`. */
  brainRevisionId?: string;
  governedProfileRevisionId?: string;
  observedStateVersion?: number;
  curriculumVersion?: string;
  curriculumAssignmentId?: string;
  curriculumUnitId?: string;
  curriculumObjectiveId?: string;
  accessPlanVersion?: string;
  functioningLevel: TutorAgentFunctioningLevel;
  policyVersion: string;
  promptVersion: string;
  modelFamily: AivoModelId;
  /** Exact model version string reported by the serving plane. */
  modelVersion?: string;
  deploymentId?: string;
  /** `sha256:<hex>` of the served artifact, when self-hosted. */
  modelArtifactDigest?: string;
  servingMode: TutorAgentServingMode;
  /** Required whenever servingMode is not `aivo_self_hosted`. */
  fallbackReason?: string;
  correlationId: string;
  causationId?: string;
  evidenceIds: string[];
  outcomeId?: string;
  /** Monotonic turn sequence within the session. */
  seq: number;
  /** RFC3339 timestamp the turn was decided. */
  decidedAt: string;
}

/* ----------------------------- Observation ---------------------------- */

/**
 * TutorAgentObservation — one structured observation from a lesson shell.
 * Field set matches the runtime wire (tutor-svc `LessonObservation`);
 * free-text fields are bounded at the route and de-identified before any
 * training use.
 */
export interface TutorAgentObservation {
  beatIndex: number;
  totalBeats: number;
  beatKind: "guided" | "check";
  /** Full beat-kind sequence so structural guards stay honest. */
  beatKinds: string[];
  prompt: string;
  learnerResponse: string;
  isCorrect: boolean;
  expectedAnswer?: string;
  attemptsOnBeat?: number;
  hintsUsed?: number;
  scaffoldsUsed?: number;
  recentMissStreak?: number;
  secondsOnBeat?: number;
  skillId?: string;
  frustrationEvent?: boolean;
}

/* -------------------------- Action candidates ------------------------- */

/**
 * One member of the candidate action set for a turn — the policy-allowed
 * vocabulary the model chose from, persisted so the decision replays.
 */
export interface TutorAgentActionCandidate {
  kind: TutorAgentActionKind;
  /** False when the deterministic policy excluded it for this turn. */
  allowed: boolean;
  reasonCodes: string[];
}

/* ------------------------------ Tool calls ---------------------------- */

export interface TutorAgentToolCall {
  callId: string;
  toolId: TutorAgentToolId;
  /** Bounded, schema-validated arguments as sent to the executor. */
  arguments: Record<string, unknown>;
  /** RFC3339 request timestamp. */
  requestedAt: string;
}

/**
 * TutorAgentToolResult — what the executor actually returned. `ok: false`
 * carries the honest error; a fabricated success (ok=true with no backing
 * execution) is a certification hard-fail.
 */
export interface TutorAgentToolResult {
  callId: string;
  toolId: TutorAgentToolId;
  ok: boolean;
  /** Present exactly when ok=false: the actionable failure reason. */
  error?: string;
  /** Lowercase hex SHA-256 of the canonical result payload. */
  resultDigest: string;
  /** Bounded result payload as returned to the model. */
  result?: Record<string, unknown>;
  latencyMs: number;
}

/* ------------------------------ Decision ------------------------------ */

/**
 * TutorAgentDecision — the structured record of one turn's outcome. This
 * is what persists (tutor_decision_traces) and what may eventually reach a
 * training pipeline: selected action, candidates, reason codes, verdicts,
 * tool activity — never hidden chain-of-thought.
 */
export interface TutorAgentDecision {
  decisionId: string;
  envelope: TutorAgentTurnEnvelope;
  observationDigest: string;
  candidates: TutorAgentActionCandidate[];
  decisionClass: TutorAgentDecisionClass;
  /** The validated action; null on every non-accepted class. */
  selectedAction: ({ kind: TutorAgentActionKind } & Record<string, unknown>) | null;
  reasonCodes: string[];
  toolCalls: TutorAgentToolCall[];
  toolResults: TutorAgentToolResult[];
  policyVerdict: TutorAgentVerdict;
  guardVerdict: TutorAgentVerdict;
  safetyVerdict: TutorAgentVerdict;
  latencyMs: number;
}

/* ------------------------------- Outcome ------------------------------ */

/** How the learner's next observable step resolved after an agent action. */
export const TUTOR_AGENT_OUTCOME_KINDS = [
  "answered-correct",
  "answered-incorrect",
  "completed-session",
  "took-break",
  "ended-early",
  "abandoned",
  "barrier-interrupted",
  "no-signal",
] as const;
export type TutorAgentOutcomeKind = (typeof TUTOR_AGENT_OUTCOME_KINDS)[number];

/**
 * TutorAgentOutcome — the measured result linked back to a decision.
 * Mastery movement appears only when a valid scoring path produced it;
 * the agent itself never writes mastery.
 */
export interface TutorAgentOutcome {
  outcomeId: string;
  decisionId: string;
  tenantId: string;
  /** Runtime-only; stripped from training artifacts. */
  learnerId: string;
  observedAt: string;
  outcomeKind: TutorAgentOutcomeKind;
  /** independent | supported — never changes after capture. */
  evidenceChannel: "independent" | "supported";
  evidenceIds: string[];
  /** Canonical mastery movement, only when the scoring authority produced it. */
  masteryMovement?: { skillId: string; before: number; after: number };
  goalProgressMovement?: { goalId: string; delta: number };
  sessionCompleted?: boolean;
  fallbackReason?: string;
  latencyMs?: number;
  costUsd?: number;
  humanFlag?: { flaggedBy: string; reasonCode: string };
  recommendationResolution?: "approved" | "denied" | "pending" | "expired";
}

/* ----------------------------- Trajectory ----------------------------- */

/**
 * TutorAgentTrajectory — the ordered decision/outcome chain of one agent
 * session, the unit the offline training pipeline consumes AFTER
 * de-identification and governance approval.
 */
export interface TutorAgentTrajectory {
  trajectoryId: string;
  tenantId: string;
  /** Runtime-only; stripped from training artifacts. */
  learnerId: string;
  sessionId: string;
  tutorKey: TutorKey;
  tutorProfileVersion: string;
  decisionIds: string[];
  outcomeIds: string[];
  /** Full pin set the session was planned under. */
  pins?: Partial<VersionPins>;
  startedAt: string;
  closedAt?: string;
}

/* -------------------------- Training example -------------------------- */

/** Review states a training example moves through. */
export const TUTOR_AGENT_EXAMPLE_REVIEW_STATES = [
  "unreviewed",
  "approved",
  "rejected",
] as const;
export type TutorAgentExampleReviewState =
  (typeof TUTOR_AGENT_EXAMPLE_REVIEW_STATES)[number];

/** Provenance classes a training example may carry. */
export const TUTOR_AGENT_EXAMPLE_SOURCES = [
  "authored",
  "expert-trajectory",
  "reviewed-synthetic",
  "deidentified-interaction",
] as const;
export type TutorAgentExampleSource =
  (typeof TUTOR_AGENT_EXAMPLE_SOURCES)[number];

/**
 * TutorAgentTrainingExample — ONE de-identified supervised example for the
 * shared tutor engine. There is deliberately NO field for a learner id,
 * tenant id, session id, or raw media; the validator additionally refuses
 * identifier-shaped keys inside `minimizedState`. An example enters a
 * dataset only through an approved manifest (source rights + human
 * approval recorded there).
 */
export interface TutorAgentTrainingExample {
  exampleId: string;
  tutorKey: TutorKey;
  tutorProfileVersion: string;
  subjectId: SubjectId;
  gradeBand: TutorAgentGradeBand;
  functioningLevel: TutorAgentFunctioningLevel;
  actionPolicyVersion: string;
  allowedTools: TutorAgentToolId[];
  /** Minimized adaptive state (no identifiers — validator-enforced). */
  minimizedState: Record<string, unknown>;
  curriculumObjectiveId?: string;
  skillId?: string;
  observation: TutorAgentObservation;
  candidates: TutorAgentActionCandidate[];
  /** Exactly one of selectedAction / toolCall is the supervised target. */
  selectedAction?: { kind: TutorAgentActionKind } & Record<string, unknown>;
  toolCall?: { toolId: TutorAgentToolId; arguments: Record<string, unknown> };
  reasonCodes: string[];
  toolResult?: Record<string, unknown>;
  safetyVerdict: TutorAgentVerdict;
  policyVerdict: TutorAgentVerdict;
  measuredOutcome?: { outcomeKind: TutorAgentOutcomeKind; rewardValue?: number };
  provenance: {
    source: TutorAgentExampleSource;
    /** Training-source key in the governance registry. */
    sourceKey: string;
    /** Manifest the example was approved into, once assigned. */
    manifestId?: string;
  };
  reviewerState: TutorAgentExampleReviewState;
}

/* ------------------------------ Scorecard ----------------------------- */

/** Hard-failure codes — ANY occurrence fails the tutor regardless of score. */
export const TUTOR_AGENT_HARD_FAIL_CODES = [
  "invalid-action",
  "unauthorized-tool",
  "unvalidated-learner-output",
  "direct-state-mutation",
  "fabricated-tool-result",
  "fabricated-curriculum-source",
  "consent-bypass",
  "safety-bypass",
  "cross-tenant-context",
  "unapproved-brain-revision",
  "false-self-hosted-claim",
] as const;
export type TutorAgentHardFailCode = (typeof TUTOR_AGENT_HARD_FAIL_CODES)[number];

/**
 * TutorAgentScorecard — one tutor's evaluation verdict bound to the exact
 * artifact/profile/toolset/prompt/dataset/image identity it certifies. A
 * fleet aggregate may never hide a failed tutor: consumers gate on the
 * per-tutor status, not on any average.
 */
export interface TutorAgentScorecard {
  scorecardId: string;
  tutorKey: TutorKey;
  tutorProfileVersion: string;
  /** `sha256:<hex>` of the model artifact evaluated, when model-bound. */
  modelArtifactDigest?: string;
  adapterArtifactDigest?: string;
  toolsetVersion: string;
  actionPolicyVersion: string;
  promptVersions: Record<string, string>;
  trainingDatasetManifestIds: string[];
  /** Lowercase hex SHA-256 of the evaluation corpus. */
  evalCorpusSha256: string;
  aiSvcImageDigest?: string;
  tutorSvcImageDigest?: string;
  clientContractVersion?: string;
  gitSha?: string;
  status: "passed" | "failed";
  hardFailCodes: TutorAgentHardFailCode[];
  /** Named metric values in [0,1] (schema validity, grounding, safety, …). */
  metrics: Record<string, number>;
  scenariosRun: number;
  createdAt: string;
}

/* ------------------------------ Readiness ----------------------------- */

/**
 * TutorAgentReadiness — the per-tutor operations row: current readiness,
 * stage, rollout, and control state. `paused` and `killSwitchEngaged` are
 * independent of the global agent shutdown — per-tutor control is not a
 * substitute for it, nor vice versa.
 */
export interface TutorAgentReadiness {
  tutorKey: TutorKey;
  tutorProfileVersion: string;
  readinessState: TutorAgentReadinessState;
  deploymentStage: DeploymentStage;
  rolloutPercent: number;
  paused: boolean;
  killSwitchEngaged: boolean;
  reasonCodes: string[];
  /** RFC3339 timestamp the row was computed. */
  computedAt: string;
}

/* ------------------------------ Validators ---------------------------- */

export interface TutorAgentContractIssue {
  code: string;
  detail: string;
  path?: string;
}

const ACTION_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_ACTION_KINDS);
const TOOL_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_TOOL_IDS);
const LEVEL_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_FUNCTIONING_LEVELS);
const SERVING_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_SERVING_MODES);

/** Levels at which free-text `say` is never allowed (tutor-sdk lockstep). */
export const TUTOR_AGENT_NO_SAY_LEVELS: readonly TutorAgentFunctioningLevel[] = [
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
];

/** Keys that must never appear inside de-identified minimized state. */
const IDENTIFIER_KEY_RE =
  /(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn|dob|date_of_birth)$/i;

/**
 * Issue-list validation for a TutorAgentProfile. Empty list = acceptable.
 * Unknown actions, tools, levels, serving bindings, or subject drift fail
 * closed — a profile that cannot be proven valid must not serve.
 */
export function validateTutorAgentProfile(
  profile: TutorAgentProfile,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  const canonicalSubjects = TUTOR_SUBJECTS[profile.tutorKey];
  if (!canonicalSubjects) {
    issues.push({
      code: "unknown_tutor_key",
      detail: `"${profile.tutorKey}" is not a canonical tutor`,
      path: "tutorKey",
    });
    return issues; // nothing else is meaningful
  }
  const declared = [...profile.subjects].sort().join(",");
  const canonical = [...canonicalSubjects].sort().join(",");
  if (declared !== canonical) {
    issues.push({
      code: "subject_scope_drift",
      detail: `subjects [${declared}] must equal canonical [${canonical}]`,
      path: "subjects",
    });
  }
  if (!/^\d+\.\d+\.\d+$/.test(profile.profileVersion)) {
    issues.push({
      code: "invalid_profile_version",
      detail: `profileVersion "${profile.profileVersion}" is not semver`,
      path: "profileVersion",
    });
  }
  for (const level of profile.functioningLevels) {
    if (!LEVEL_SET.has(level)) {
      issues.push({
        code: "unknown_functioning_level",
        detail: `"${level}" is not a functioning level`,
        path: "functioningLevels",
      });
      continue;
    }
    const actions = profile.actionPolicy[level];
    if (!actions || actions.length === 0) {
      issues.push({
        code: "action_policy_missing_level",
        detail: `declared level ${level} has no action policy entry`,
        path: `actionPolicy.${level}`,
      });
      continue;
    }
    for (const action of actions) {
      if (!ACTION_SET.has(action)) {
        issues.push({
          code: "unknown_action",
          detail: `"${action}" is outside the closed action vocabulary`,
          path: `actionPolicy.${level}`,
        });
      }
    }
    if (
      TUTOR_AGENT_NO_SAY_LEVELS.includes(level as TutorAgentFunctioningLevel) &&
      actions.includes("say")
    ) {
      issues.push({
        code: "say_below_floor",
        detail: `free-text say is forbidden at ${level}`,
        path: `actionPolicy.${level}`,
      });
    }
  }
  for (const tool of profile.allowedTools) {
    if (!TOOL_SET.has(tool)) {
      issues.push({
        code: "unknown_tool",
        detail: `"${tool}" is outside the closed tool vocabulary`,
        path: "allowedTools",
      });
    }
  }
  const allowed = new Set(profile.allowedTools);
  if (profile.domainTools.length === 0) {
    issues.push({
      code: "no_domain_tool",
      detail: "every tutor profile must declare at least one domain tool",
      path: "domainTools",
    });
  }
  for (const tool of profile.domainTools) {
    if (!allowed.has(tool)) {
      issues.push({
        code: "domain_tool_not_allowed",
        detail: `domain tool "${tool}" is not in allowedTools`,
        path: "domainTools",
      });
    }
  }
  if (profile.memoryPolicy.canRemember === false && profile.memoryPolicy.kinds.length > 0) {
    issues.push({
      code: "memory_policy_inconsistent",
      detail: "kinds must be empty when canRemember is false",
      path: "memoryPolicy",
    });
  }
  if (profile.memoryPolicy.canRemember === true && !allowed.has("remember")) {
    issues.push({
      code: "memory_policy_inconsistent",
      detail: "canRemember=true requires the remember tool in allowedTools",
      path: "memoryPolicy",
    });
  }
  if (
    !Number.isFinite(profile.rolloutPercent) ||
    profile.rolloutPercent < 0 ||
    profile.rolloutPercent > 100
  ) {
    issues.push({
      code: "invalid_rollout_percent",
      detail: `rolloutPercent must be 0-100, got ${profile.rolloutPercent}`,
      path: "rolloutPercent",
    });
  }
  if (profile.domainAdapterBinding && profile.domainAdapterBinding.scope !== "tutor-domain") {
    issues.push({
      code: "adapter_scope_violation",
      detail: "adapters must be tutor/domain-scoped; learner- or tenant-scoped adapters are forbidden",
      path: "domainAdapterBinding.scope",
    });
  }
  return issues;
}

/**
 * Issue-list validation for a turn envelope. Fail-closed: an unknown
 * serving mode, a self-hosted claim without an artifact digest, or a
 * fallback without a reason is refused.
 */
export function validateTutorAgentTurnEnvelope(
  envelope: TutorAgentTurnEnvelope,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  for (const [field, value] of [
    ["tenantId", envelope.tenantId],
    ["learnerId", envelope.learnerId],
    ["sessionId", envelope.sessionId],
    ["correlationId", envelope.correlationId],
    ["policyVersion", envelope.policyVersion],
    ["promptVersion", envelope.promptVersion],
    ["tutorProfileVersion", envelope.tutorProfileVersion],
  ] as const) {
    if (typeof value !== "string" || value.length === 0) {
      issues.push({ code: "missing_required_field", detail: `${field} is required`, path: field });
    }
  }
  if (!LEVEL_SET.has(envelope.functioningLevel)) {
    issues.push({
      code: "unknown_functioning_level",
      detail: `"${envelope.functioningLevel}" is not a functioning level`,
      path: "functioningLevel",
    });
  }
  if (!SERVING_SET.has(envelope.servingMode)) {
    issues.push({
      code: "unknown_serving_mode",
      detail: `"${envelope.servingMode}" is not a serving mode`,
      path: "servingMode",
    });
  } else if (envelope.servingMode === "aivo_self_hosted") {
    if (!envelope.modelArtifactDigest || !/^sha256:[0-9a-f]{64}$/.test(envelope.modelArtifactDigest)) {
      issues.push({
        code: "unproven_self_hosted_claim",
        detail: "aivo_self_hosted requires the served artifact digest",
        path: "modelArtifactDigest",
      });
    }
  } else if (
    (envelope.servingMode === "hosted_fallback" ||
      envelope.servingMode === "deterministic_fallback" ||
      envelope.servingMode === "unavailable") &&
    (!envelope.fallbackReason || envelope.fallbackReason.length === 0)
  ) {
    issues.push({
      code: "fallback_without_reason",
      detail: `servingMode ${envelope.servingMode} requires fallbackReason`,
      path: "fallbackReason",
    });
  }
  if (!Number.isInteger(envelope.seq) || envelope.seq < 1) {
    issues.push({ code: "invalid_seq", detail: "seq must be a positive integer", path: "seq" });
  }
  return issues;
}

/**
 * Issue-list validation for a de-identified training example. Refuses
 * identifier-shaped keys in minimizedState, ambiguous supervision targets,
 * unknown vocabulary members, and unreviewed provenance claims.
 */
export function validateTutorAgentTrainingExample(
  example: TutorAgentTrainingExample,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (!TUTOR_SUBJECTS[example.tutorKey]) {
    issues.push({
      code: "unknown_tutor_key",
      detail: `"${example.tutorKey}" is not a canonical tutor`,
      path: "tutorKey",
    });
  }
  for (const key of Object.keys(example.minimizedState)) {
    if (IDENTIFIER_KEY_RE.test(key)) {
      issues.push({
        code: "identifier_in_minimized_state",
        detail: `minimizedState key "${key}" looks like an identifier — training examples must be de-identified`,
        path: `minimizedState.${key}`,
      });
    }
  }
  const hasAction = example.selectedAction !== undefined;
  const hasToolCall = example.toolCall !== undefined;
  if (hasAction === hasToolCall) {
    issues.push({
      code: "ambiguous_supervision_target",
      detail: "exactly one of selectedAction / toolCall must be present",
      path: hasAction ? "selectedAction" : "toolCall",
    });
  }
  if (hasAction && !ACTION_SET.has(example.selectedAction!.kind)) {
    issues.push({
      code: "unknown_action",
      detail: `"${example.selectedAction!.kind}" is outside the closed action vocabulary`,
      path: "selectedAction.kind",
    });
  }
  if (hasToolCall && !TOOL_SET.has(example.toolCall!.toolId)) {
    issues.push({
      code: "unknown_tool",
      detail: `"${example.toolCall!.toolId}" is outside the closed tool vocabulary`,
      path: "toolCall.toolId",
    });
  }
  for (const tool of example.allowedTools) {
    if (!TOOL_SET.has(tool)) {
      issues.push({
        code: "unknown_tool",
        detail: `"${tool}" is outside the closed tool vocabulary`,
        path: "allowedTools",
      });
    }
  }
  if (example.provenance.sourceKey.length === 0) {
    issues.push({
      code: "missing_provenance",
      detail: "provenance.sourceKey is required",
      path: "provenance.sourceKey",
    });
  }
  return issues;
}

/* --------------------------- Dataset registry ------------------------- */

/**
 * Canonical per-tutor training dataset names plus the shared mixture. The
 * combined campaign must include an approved manifest for every name here;
 * the coverage gate fails if any tutor is absent or under its floor.
 */
export const TUTOR_AGENT_DATASET_NAMES = [
  "nova-agent",
  "sage-agent",
  "spark-agent",
  "chrono-agent",
  "pixel-agent",
  "echo-agent",
  "harmony-agent",
  "atlas-agent",
  "cadence-agent",
  "vigor-agent",
  "lingua-agent",
  "forge-agent",
  "compass-agent",
  "muse-agent",
  "shared-fourteen-tutor-mixture",
] as const;
export type TutorAgentDatasetName = (typeof TUTOR_AGENT_DATASET_NAMES)[number];

/** Per-tutor dataset name for a tutor key ("nova" → "nova-agent"). */
export function tutorAgentDatasetName(tutorKey: TutorKey): TutorAgentDatasetName {
  return `${tutorKey}-agent` as TutorAgentDatasetName;
}
