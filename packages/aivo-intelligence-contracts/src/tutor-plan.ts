/**
 * Tutor Learning Plan contracts (14-Tutor Agentic Completeness, Prompt 0A).
 *
 * The frozen machine vocabulary for the three-layer instructional
 * architecture that turns a reactive next-move agent into a
 * curriculum-grounded planning and outcome system:
 *
 *   A. `TutorLearningPlanner` (tutor-svc) creates a `TutorLearningPlanV2`
 *      BEFORE instruction — grounded in signed skill graphs and reviewed
 *      content packs, bound to a consent-minimized `TutorAdaptiveStateV2`.
 *   B. `TutorTurnAgent` (the existing guarded orchestrator) selects one
 *      bounded action per turn INSIDE the plan and the deterministic guard
 *      chain — the plan constrains the agent, never the other way around.
 *   C. `TutorOutcomeUpdater` records skill-node and misconception-level
 *      evidence AFTER instruction, separating independent from supported
 *      performance, and schedules retrieval — no client-side fake mastery.
 *
 * Invariants enforced by shape and validator:
 * - The instructional-loop phase vocabulary is CLOSED and complete:
 *   a plan that skips prerequisites, context, independent application,
 *   novel transfer, or retrieval fails validation — "a chatbot with
 *   examples" is unrepresentable as a valid plan.
 * - Mastery criteria cannot be satisfied by completion, time-on-task, or
 *   praise: the insufficient-signal list is a frozen constant and the
 *   validator refuses criteria built only from it.
 * - `TutorAdaptiveStateV2` is purpose-limited BY SHAPE: there is no field
 *   for a diagnosis, raw assessment, raw IEP document, exact address, or
 *   caregiver identity, and the validator additionally refuses
 *   clinical/identifier-shaped keys anywhere in the payload.
 * - Plans are immutable and versioned: remediation produces a NEW plan
 *   version through `TutorPlanRevision` (server-authoritative), never an
 *   in-place edit — every version replays.
 * - Learner-facing rationale ("Why this?") is validated clinical-language
 *   free; adult-facing provenance carries exact version identities.
 */

import type { SubjectId, TutorKey } from "./vocabulary.js";
import { TUTOR_SUBJECTS } from "./vocabulary.js";
import type {
  TutorAgentFunctioningLevel,
  TutorAgentContractIssue,
} from "./tutor-agent.js";

/* -------------------------- Contract identity ------------------------- */

/** Version of the tutor-plan contract set. Additive changes bump minor. */
export const TUTOR_PLAN_CONTRACT_VERSION = "2.0.0" as const;

/* ------------------------- Instructional loop ------------------------- */

/**
 * The CLOSED instructional-loop phase vocabulary. Ordered: a complete
 * plan walks the loop from evidence-gathering through retrieval. This is
 * the machine form of the program's non-negotiable definition of
 * "complete": concept → context → application → transfer → retention.
 */
export const TUTOR_PLAN_PHASES = [
  /** Establish the goal and probe prerequisite evidence. */
  "prerequisite_check",
  /** Teach the concept through an appropriate representation. */
  "concept",
  /** Establish context — why the concept matters, anchored to interests. */
  "context",
  /** Model the skill with a worked example. */
  "worked_example",
  /** Guided practice with fading support. */
  "guided_practice",
  /** Independent practice — no scaffold, evidence counts as independent. */
  "independent_practice",
  /** Apply the concept inside its taught context family. */
  "application",
  /** Transfer to a MATERIALLY NEW context family. */
  "transfer",
  /** Explain/reflect in an accessible response mode. */
  "reflection",
  /** Delayed retrieval — scheduled by the retention schedule. */
  "retrieval",
] as const;
export type TutorPlanPhase = (typeof TUTOR_PLAN_PHASES)[number];

/**
 * Phases every valid plan MUST schedule (retrieval rides on the retention
 * schedule rather than a same-session segment, so it is excluded here).
 */
export const TUTOR_PLAN_REQUIRED_PHASES = [
  "prerequisite_check",
  "concept",
  "context",
  "guided_practice",
  "independent_practice",
  "transfer",
  "reflection",
] as const satisfies readonly TutorPlanPhase[];

/**
 * The learner-visible six-stage roadmap (Learner Stage architecture).
 * Plans map phases onto these stages so the shell shows the existing
 * roadmap — no new stage chrome to "look agentic".
 */
export const TUTOR_PLAN_STAGES = [
  "ready",
  "learn",
  "guided",
  "practice",
  "show",
  "reflect",
] as const;
export type TutorPlanStage = (typeof TUTOR_PLAN_STAGES)[number];

/** Canonical phase → stage mapping (Ready/Learn/Guided/Practice/Show/Reflect). */
export const TUTOR_PLAN_PHASE_STAGE: Readonly<Record<TutorPlanPhase, TutorPlanStage>> = {
  prerequisite_check: "ready",
  concept: "learn",
  context: "learn",
  worked_example: "guided",
  guided_practice: "guided",
  independent_practice: "practice",
  application: "show",
  transfer: "show",
  reflection: "reflect",
  retrieval: "reflect",
} as const;

/* --------------------------- Representations -------------------------- */

/**
 * Cross-domain representation vocabulary. Domain packs pick an ordered
 * ladder (e.g. mathematics: concrete → pictorial → abstract) and may skip
 * rungs when the learner has demonstrated readiness.
 */
export const TUTOR_REPRESENTATION_KINDS = [
  "concrete",
  "pictorial",
  "abstract",
  "verbal",
  "symbolic",
  "audio",
  "kinesthetic",
  "interactive",
] as const;
export type TutorRepresentationKind = (typeof TUTOR_REPRESENTATION_KINDS)[number];

/* ------------------------ Misconception classes ----------------------- */

/**
 * Error-source classes — diagnosing WHICH of these produced an error is
 * what separates remediation from "try again". `access_barrier` and
 * `motor_input` are access facts, not concept facts: they must never be
 * scored as "the concept needs another try".
 */
export const TUTOR_MISCONCEPTION_CLASSES = [
  "conceptual",
  "procedural",
  "language",
  "motor_input",
  "attention_guess",
  "access_barrier",
] as const;
export type TutorMisconceptionClass = (typeof TUTOR_MISCONCEPTION_CLASSES)[number];

/* ------------------------- Response methods --------------------------- */

/** How a learner may produce evidence — response-method choice is a plan
 *  requirement, not a rendering detail. */
export const TUTOR_RESPONSE_METHODS = [
  "verbal",
  "single_word",
  "text",
  "selection",
  "pointing",
  "aac_symbol",
  "switch_scan",
  "eye_gaze",
  "gesture",
  "manipulation",
  "drawing",
  "partner_assisted",
] as const;
export type TutorResponseMethod = (typeof TUTOR_RESPONSE_METHODS)[number];

/* ------------------------- Evidence channels -------------------------- */

/** Supported vs independent performance never mix. */
export const TUTOR_EVIDENCE_CHANNELS = ["independent", "supported"] as const;
export type TutorEvidenceChannel = (typeof TUTOR_EVIDENCE_CHANNELS)[number];

/**
 * Signals that are NEVER sufficient proof of mastery, alone or together.
 * The validator refuses mastery criteria expressed only in these terms;
 * outcome updaters must not write mastery evidence sourced only from them.
 */
export const TUTOR_MASTERY_INSUFFICIENT_SIGNALS = [
  "completion",
  "time_on_task",
  "praise",
  "single_correct_answer",
  "scripted_example_completion",
  // Honest origin labels that are still not mastery proof on their own:
  // an adult's unscored observation and a model's hypothesis inform the
  // plan, they never certify independent performance (F13).
  "adult_observation",
  "model_hypothesis",
] as const;
export type TutorMasteryInsufficientSignal =
  (typeof TUTOR_MASTERY_INSUFFICIENT_SIGNALS)[number];

/* ----------------------------- Objective ------------------------------ */

/** A standards-framework reference carried with full provenance. */
export interface TutorPlanStandardRef {
  framework: string;
  code: string;
  label?: string;
}

/** The plan's single learning objective — stable across adaptations. */
export interface TutorPlanObjective {
  objectiveId: string;
  /** Learner-facing goal statement, register-appropriate. */
  statement: string;
  subjectId: SubjectId;
  /** Grade band of the OBJECTIVE (instructional level, not enrollment). */
  gradeBand: string;
  /** Skill-graph node ids this objective teaches (≥1). */
  skillIds: string[];
  /** Standards provenance — empty only for pedagogical-bridge skills. */
  standardRefs: TutorPlanStandardRef[];
}

/* ----------------------------- Provenance ----------------------------- */

/**
 * Draft-content provenance on a pack binding: the plan cites activities
 * from a supplement that NO human has reviewed yet. The pack's
 * `contentDigest` (and its review attestation) covers only the reviewed
 * base content; the supplement is pinned separately by its own digest so
 * a replay can re-apply exactly this draft content — or refuse.
 *
 * Additive and optional: plans written before draft supplements existed
 * (and plans that cite only reviewed content) simply omit it, so the
 * contract version is unchanged.
 */
export interface TutorPlanDraftSupplementRef {
  /** `sha256:<hex>` of the canonical supplement document. */
  digest: string;
  /** Every activity id the pinned supplement adds to the pack. */
  activityIds: string[];
  /** Never "reviewed": a reviewed activity belongs in the sealed pack. */
  status: "draft_pending_review";
}

/** Draft-supplement status vocabulary (closed). */
export const TUTOR_PLAN_DRAFT_SUPPLEMENT_STATUS = "draft_pending_review" as const;

/** A content-pack binding pinned to exact version + digest. */
export interface TutorPlanContentPackRef {
  packId: string;
  version: string;
  /** Content digest (`sha256:<hex>` or bare hex) when the pack is sealed. */
  contentDigest?: string;
  /**
   * Present ONLY when the plan cites at least one draft (pending human
   * review) activity layered on this pack. `contentDigest` above never
   * attests the draft activities.
   */
  draftSupplement?: TutorPlanDraftSupplementRef;
}

/**
 * Everything the plan was derived FROM, pinned to exact versions so the
 * plan is auditable and replayable. An adult provenance view renders this;
 * learners get the clinical-language-free `whyThis` instead.
 */
export interface TutorPlanProvenance {
  /** Signed skill-graph ids consulted, e.g. `"ccss-math-1-8@1.0.0"`. */
  skillGraphRefs: string[];
  contentPackRefs: TutorPlanContentPackRef[];
  /** Curriculum retrieval policy, e.g. `"assignment-first@1"`. */
  curriculumPolicyId: string;
  /** The pedagogy pack version the plan was composed under. */
  pedagogyPackVersion: string;
  /** Planner implementation version, e.g. `"tutor-learning-planner@2.0.0"`. */
  plannerVersion: string;
  /** SHA-256 digest of the `TutorAdaptiveStateV2` the plan consumed. */
  adaptiveStateDigest: string;
  /**
   * PF01: the digest scheme that produced `adaptiveStateDigest`. Absent on
   * plans written before the scheme was versioned — those digests are the
   * legacy top-level replacer (`ADAPTIVE_STATE_DIGEST_SCHEME_LEGACY`), which
   * did NOT cover nested fields; they stay as recorded, never re-attested.
   */
  adaptiveStateDigestScheme?: string;
  /** Tutor agent profile version active at planning time. */
  tutorProfileVersion: string;
}

/** PF01: the legacy scheme label for plans that carry no scheme field. */
export const ADAPTIVE_STATE_DIGEST_SCHEME_LEGACY = "adaptive-state-digest/1-toplevel" as const;

/**
 * PF01: what a plan's adaptive-state digest actually attests. A legacy
 * digest covered top-level scalars only (nested mastery, consent, language
 * and access fields were dropped by the array replacer).
 */
export function adaptiveStateDigestSchemeOf(provenance: TutorPlanProvenance): string {
  return provenance.adaptiveStateDigestScheme ?? ADAPTIVE_STATE_DIGEST_SCHEME_LEGACY;
}

/* ------------------------- Prerequisite probes ------------------------ */

/** A short evidence probe for one prerequisite skill, run in Ready. */
export interface TutorPrerequisiteProbe {
  probeId: string;
  /** The prerequisite skill being probed (skill-graph node id). */
  skillId: string;
  /** Content-pack activity that carries the probe, when authored. */
  activityRef?: string;
  /** Segment inserted when the probe reveals a gap (must exist in plan). */
  onGapSegmentId?: string;
}

/* ---------------------- Misconception hypotheses ---------------------- */

/**
 * A misconception the planner expects MIGHT be live for this learner,
 * drawn from the tutor's pedagogy-pack taxonomy (never invented ad hoc).
 */
export interface TutorMisconceptionHypothesis {
  /** Taxonomy id, `<tutorKey>.<code>` (e.g. `"nova.place_value_alignment"`). */
  misconceptionId: string;
  skillId: string;
  priorLikelihood: "low" | "medium" | "high";
  /** Where the plan checks for it (segment id in this plan). */
  checkSegmentId?: string;
}

/* ------------------------------ Segments ------------------------------ */

/** Mastery signal a segment can contribute (never sufficient alone). */
export interface TutorSegmentMasterySignal {
  /** What the scorer observes, e.g. "chooses a strategy unprompted". */
  criterion: string;
  /** Threshold in [0,1] for scored activities; omit for rubric evidence. */
  threshold?: number;
}

/**
 * One schedulable unit of the plan. Segments are ordered; the deterministic
 * lesson engine owns the cursor and the turn agent may only act on the
 * current segment through the guard chain.
 */
export interface TutorPlanSegment {
  segmentId: string;
  phase: TutorPlanPhase;
  /** Learner-visible stage; must equal TUTOR_PLAN_PHASE_STAGE[phase]. */
  stage: TutorPlanStage;
  /** Skill this segment teaches or measures. */
  skillId: string;
  representation: TutorRepresentationKind;
  /** Reviewed content-pack activity ids backing the segment (≥1 unless
   *  the fallback plan covers the phase deterministically). */
  activityRefs: string[];
  /** Response methods the learner may choose from (≥1). */
  responseMethodOptions: TutorResponseMethod[];
  /** Concrete supports active during the segment. */
  supports: string[];
  /** Which ledger channel this segment's evidence lands in. */
  evidenceChannel: TutorEvidenceChannel;
  masterySignal?: TutorSegmentMasterySignal;
  /** For transfer segments: what makes the context materially new. */
  novelContextDescriptor?: string;
  /**
   * PF03: what this segment serves. `target` segments teach/measure an
   * objective skill; a `prerequisite_bridge` teaches its own prerequisite
   * skill, returns to `returnToSegmentId`, and never earns target credit.
   * `prerequisite_probe` is the Ready-stage readiness check. Absent on
   * plans composed before objective binding (treated as unverified).
   */
  objectiveRole?: "target" | "prerequisite_bridge" | "prerequisite_probe";
  /** For a prerequisite bridge: the segment the learner returns to. */
  returnToSegmentId?: string;
  /**
   * PF03: where `representation` came from. `activity_metadata` = the
   * reviewed activity's own type/assets/tags (the rendered content);
   * `phase_ladder` = a planning label only (legacy) — never evidence that
   * the learner saw a distinct representation.
   */
  representationSource?: "activity_metadata" | "phase_ladder";
  /** PF03: reviewed context family of the segment's activities, when tagged. */
  contextFamily?: string;
  /** C8: true when all activityRefs were already seen by the learner because no unseen check existed. */
  reexposure?: boolean;
}

/* ------------------------- Planned adaptations ------------------------ */

/** Closed adaptation vocabulary — "personalized" means one of these
 *  actually applied, never merely a font-size or difficulty change. */
export const TUTOR_PLAN_ADAPTATION_KINDS = [
  "chunked_instructions",
  "extra_processing_time",
  "reduced_choices",
  "visual_organizer",
  "worked_example_first",
  "representation_shift",
  "response_method_alternative",
  "aac_overlay",
  "switch_scan_layout",
  "partner_assist_script",
  "interest_context",
  "register_shift",
  "sensory_reduction",
  "prompt_fading_plan",
] as const;
export type TutorPlanAdaptationKind = (typeof TUTOR_PLAN_ADAPTATION_KINDS)[number];

/**
 * One planned adaptation, bound to the adaptive-state field that justified
 * it. `reason` is learner-safe (validated clinical-language free).
 */
export interface TutorPlannedAdaptation {
  adaptationId: string;
  kind: TutorPlanAdaptationKind;
  /** Learner-safe rationale ("shorter steps help you keep your place"). */
  reason: string;
  /** Dotted path into TutorAdaptiveStateV2 that justified the adaptation. */
  sourceField: string;
  /** Segments the adaptation applies to; empty = whole plan. */
  segmentIds: string[];
}

/* --------------------------- Mastery criteria ------------------------- */

/**
 * What this plan accepts as mastery. Transfer and independent evidence
 * are structurally required — the validator refuses criteria without them.
 */
export interface TutorMasteryCriteria {
  /** Independent-channel successes required (≥1). */
  independentSuccessesRequired: number;
  /** Distinct representations the learner must succeed under (≥1). */
  representationsRequired: number;
  /** Novel-context transfer is non-negotiable for mastery. */
  transferRequired: true;
  /** Reflection/explanation in an accessible response mode required? */
  explanationRequired: boolean;
  /** Delayed retrieval must later confirm retention. */
  retrievalRequired: boolean;
}

/** Transfer acceptance rules. */
export interface TutorTransferCriteria {
  /** Transfer items must present a materially new context. */
  requiresNovelContext: true;
  /** Minimum distinct transfer items (≥1). */
  minTransferItems: number;
  /** Context families the plan draws transfer items from. */
  contextFamilies: string[];
}

/* ------------------------- Retention schedule ------------------------- */

/** One spaced-retrieval checkpoint. */
export interface TutorRetentionInterval {
  /** Days after plan completion (strictly increasing across intervals). */
  afterDays: number;
  /** Skills reviewed at this checkpoint. */
  skillIds: string[];
}

/**
 * TutorRetentionSchedule — the plan's delayed-retrieval commitment. The
 * outcome updater re-anchors `anchoredAt` when the plan completes and the
 * scheduler surfaces reviews from it; retention evidence closes the loop.
 */
export interface TutorRetentionSchedule {
  scheduleVersion: string;
  /** Spaced intervals, ≥1, strictly increasing afterDays. */
  intervals: TutorRetentionInterval[];
  /** RFC3339 anchor timestamp; set when instruction completes. */
  anchoredAt?: string;
}

/* ----------------------------- Fallback ------------------------------- */

/**
 * Honest degradation: agent/model failure must land the learner in the
 * deterministic lesson engine with work preserved — never a blank UI.
 */
export interface TutorPlanFallback {
  kind: "deterministic_lesson";
  /** Content pack the deterministic engine composes from. */
  contentPackRef: TutorPlanContentPackRef;
  /** What the learner sees when fallback engages (honest, calm). */
  learnerNote: string;
}

/* ------------------------------ Why this ------------------------------ */

/**
 * Adaptation transparency: a learner-safe "Why this?" plus the adult
 * provenance summary. The learner text is validated clinical-language
 * free; adults get exact version identities via `TutorPlanProvenance`.
 */
export interface TutorPlanWhyThis {
  learnerExplanation: string;
  adultExplanation: string;
}

/* ----------------------------- The plan ------------------------------- */

/**
 * TutorLearningPlanV2 — the versioned, immutable instructional plan one
 * session (or short arc) runs under. Created by the planner BEFORE
 * instruction; revised only through `TutorPlanRevision` (a NEW version);
 * replayed byte-for-byte in audits.
 */
export interface TutorLearningPlanV2 {
  planId: string;
  /** Monotonic plan version, ≥1. Revisions increment it. */
  planVersion: number;
  contractVersion: string;
  tutorKey: TutorKey;
  /** Runtime-only routing ids; stripped from any training artifact. */
  tenantId: string;
  learnerId: string;
  functioningLevel: TutorAgentFunctioningLevel;
  objective: TutorPlanObjective;
  provenance: TutorPlanProvenance;
  prerequisiteProbes: TutorPrerequisiteProbe[];
  misconceptionHypotheses: TutorMisconceptionHypothesis[];
  /** Ordered representation ladder for this plan. */
  representationLadder: TutorRepresentationKind[];
  /** Interest/context anchor ("space mission", "soccer stats"). */
  contextAnchor: { label: string; interestProvenance?: string };
  segments: TutorPlanSegment[];
  plannedAdaptations: TutorPlannedAdaptation[];
  /** Safety requirements active for the whole plan (from the pedagogy
   *  pack's boundaries — e.g. Harmony's crisis path, Vigor's supervision). */
  safetyRequirements: string[];
  masteryCriteria: TutorMasteryCriteria;
  transferCriteria: TutorTransferCriteria;
  retentionSchedule: TutorRetentionSchedule;
  fallback: TutorPlanFallback;
  whyThis: TutorPlanWhyThis;
  /**
   * PF02/PF03: the learner's usable response methods and required
   * accommodations the plan was composed under, so a replan recomputes
   * compatibility for new content instead of copying the old segment.
   * Absent on plans composed before this field existed.
   */
  learnerAccess?: {
    responseMethods: TutorResponseMethod[];
    requiredAccommodations: string[];
  };
  /** RFC3339 creation timestamp. */
  createdAt: string;
}

/* --------------------------- Plan revisions --------------------------- */

/** Why a plan segment was replaced or inserted mid-arc. */
export const TUTOR_PLAN_REVISION_REASONS = [
  "misconception_confirmed",
  "prerequisite_gap",
  "access_barrier",
  "representation_ineffective",
  "frustration",
  "content_unavailable",
  "tool_unavailable",
  "new_evidence_contradicts_profile",
] as const;
export type TutorPlanRevisionReason = (typeof TUTOR_PLAN_REVISION_REASONS)[number];

/**
 * TutorReplanRequest — a server-validated ask to replace or insert plan
 * segments. The turn agent may REQUEST it; only the planner service
 * (deterministic, curriculum-grounded) may produce the replacement.
 */
export interface TutorReplanRequest {
  requestId: string;
  planId: string;
  /** The plan version the requester was looking at (optimistic lock). */
  basePlanVersion: number;
  targetSegmentId: string;
  reason: TutorPlanRevisionReason;
  /** Confirmed misconception driving the revision, when applicable. */
  misconceptionId?: string;
  /**
   * PF06: derived from the VERIFIED caller (role / named service), never
   * from a body label. `learner` = the learner's own help control.
   */
  requestedBy: "turn_agent" | "deterministic_engine" | "adult" | "outcome_updater" | "learner";
}

/**
 * TutorPlanRevision — the server-authoritative result. `disposition`
 * "replaced"/"inserted" carry schema-valid new segments and bump the plan
 * version; "refused" carries the honest reason. `cursorSegmentId` pins
 * where the learner resumes so revision never desynchronizes the shell.
 */
export interface TutorPlanRevision {
  requestId: string;
  planId: string;
  /** basePlanVersion + 1 on success; base version echoed on refusal. */
  newPlanVersion: number;
  disposition: "replaced" | "inserted" | "refused";
  /** Present exactly when disposition ≠ "refused". */
  newSegments?: TutorPlanSegment[];
  /** Present exactly when disposition === "refused". */
  refusalReason?: string;
  /** Segment the learner's cursor continues on after the revision. */
  cursorSegmentId: string;
  appliedAt: string;
  /**
   * PF06: digest of the idempotent request content (target, reason, base
   * version, misconception, verified actor). A retry with the same
   * requestId and digest replays; the same requestId with different
   * content is refused. Absent on revisions written before PF06.
   */
  requestDigest?: string;
  /** PF06: server-derived actor attribution for the revision. */
  requestedBy?: TutorReplanRequest["requestedBy"];
  /**
   * PF03: what actually changed in the replacement (content, skill,
   * representation, response method, prerequisite) — only facts the new
   * activity metadata supports; a label-only change is never listed.
   */
  changes?: Array<"activity" | "skill" | "representation" | "response_method" | "prerequisite" | "supports">;
  /** Cross-pack prerequisite bridge packs newly pinned into provenance.contentPackRefs. */
  addedContentPackRefs?: TutorPlanContentPackRef[];
}

/* ------------------------ Adaptive state (V2) ------------------------- */

/** Closed sensory-need vocabulary (sensory-safe rendering contract). */
export const TUTOR_SENSORY_NEEDS = [
  "reduced_motion",
  "low_audio",
  "no_autoplay",
  "high_contrast",
  "calm_palette",
  "no_flashing",
  "reduced_density",
  "predictable_layout",
] as const;
export type TutorSensoryNeed = (typeof TUTOR_SENSORY_NEEDS)[number];

/** Provenance + staleness for one adaptive-state field. */
export interface TutorAdaptiveFieldProvenance {
  /** Producing system, e.g. "brain-svc", "learner-profile", "session-obs". */
  source: string;
  /**
   * RFC3339 time tutor-svc captured the field (the FETCH, not the
   * measurement). Kept for compatibility; equals `fetchedAt` when present.
   */
  capturedAt: string;
  /** RFC3339 expiry after which the field must be re-fetched, if any. */
  staleAfter?: string;
  /** PF02: when the field was retrieved for this session. */
  fetchedAt?: string;
  /**
   * PF02: when the SOURCE assessed/observed the fact. `null` = the source
   * did not supply it — the age is unknown, and a new session never makes
   * it newly assessed.
   */
  assessedAt?: string | null;
  /** PF02: the source record/version the value was read from. */
  sourceVersion?: string | null;
  /**
   * PF02: validity under the owning domain's policy. `unknown_age` when no
   * assessment time exists; staleness is never derived from the session clock.
   */
  validity?: "current" | "stale" | "unknown_age";
}

/** PF02: closed accommodation vocabulary (instructional meaning only). */
export const TUTOR_ACCOMMODATION_CODES = [
  "read_aloud",
  "extended_time",
  "chunked_instructions",
  "visual_supports",
  "movement_breaks",
  "reduced_items",
  "reduced_choices",
  "alternative_response",
  "quiet_environment",
  "repeat_directions",
  "large_print",
  "captions",
  "simplified_language",
  "graphic_organizer",
  "word_bank",
  "calculator",
  "scribe",
  "speech_to_text",
  "keyboard_access",
  "aac_access",
  "switch_access",
  "partner_assistance",
] as const;
export type TutorAccommodationCode = (typeof TUTOR_ACCOMMODATION_CODES)[number];

/**
 * PF02: the minimal, validated access contract the planner and frontend
 * read. Accommodations are canonical codes with learner-safe labels (the
 * diagnostic text they arrived with never crosses); response methods name
 * whether they came from the individual profile or a level default;
 * anything that could not be resolved safely is listed, never dropped.
 */
export interface TutorAccessProfile {
  contractVersion: "tutor-access-profile/1";
  accommodations: Array<{ code: TutorAccommodationCode; label: string; required: boolean }>;
  /** Where `responseMethods` came from. */
  responseMethodsSource: "individual" | "level_default";
  /** Methods the individual profile requires the plan to offer. */
  requiredResponseMethods: TutorResponseMethod[];
  /** Fields the adapter could not resolve; each needs review, not silence. */
  unresolvedFields: Array<{
    field: string;
    reason:
      | "clinical_text_needs_review"
      | "unknown_response_mode"
      | "unmapped_accommodation";
    /** Index into the source list (never the raw text). */
    index?: number;
  }>;
  /** Typed conflicts between level defaults and documented individual facts. */
  conflicts: Array<{
    kind: "individual_method_outside_level_default" | "level_default_method_not_individual";
    method: TutorResponseMethod;
  }>;
  /** PF02: distinguishes "none" from "no owner wired" for list fields. */
  fieldStatus: Record<"prerequisiteGaps" | "goalRefs" | "accommodations" | "skillMastery", "present" | "none" | "unmapped" | "unavailable">;
}

/**
 * TutorAdaptiveStateV2 — the purpose-limited, consent-minimized learner
 * picture that binds planning and turns. BY SHAPE it cannot carry a
 * diagnosis, raw assessment, raw IEP, exact address, or caregiver
 * identity; `validateTutorAdaptiveStateV2` additionally refuses
 * clinical/identifier-shaped keys that ride in through the open records.
 *
 * Consent rule: `interests`, `scaffoldHistory`, and `goalRefs` are
 * personalization memory — they must be EMPTY when
 * `consent.aiPersonalization` is false.
 */
export interface TutorAdaptiveStateV2 {
  stateVersion: 2;
  /** Input-policy id, e.g. "adaptive-state-v2@1". */
  policyId: string;
  builtAt: string;
  consent: { aiPersonalization: boolean };
  /** Where instruction should pitch (may sit below enrollment). */
  instructionalGradeBand?: string;
  enrolledGradeBand?: string;
  functioningLevel: TutorAgentFunctioningLevel;
  /** Per-skill mastery in [0,1], keyed by skill-graph node id. */
  skillMastery: Record<string, number>;
  /** Prerequisite skills with known gaps. */
  prerequisiteGaps: string[];
  languageProfile?: {
    instructionLanguage?: string;
    otherLanguages?: string[];
  };
  /** Response methods available to this learner (≥1). */
  responseMethods: TutorResponseMethod[];
  /** Non-clinical accommodation phrases ("extra thinking time"). */
  accommodations: string[];
  sensoryNeeds: TutorSensoryNeed[];
  processingPattern?: {
    extraThinkingTimeMs?: number;
    typicalResponseSeconds?: number;
    promptDependence?: "low" | "emerging" | "high";
  };
  regulationSignals?: {
    recentFrustrationEvents?: number;
    fatigueSignal?: boolean;
  };
  /** Learner-stated interests (consent-gated). */
  interests: Array<{ label: string; provenance: string }>;
  recentMisconceptions: Array<{
    misconceptionId: string;
    skillId: string;
    lastObservedAt: string;
  }>;
  /** What scaffolds worked / did not (consent-gated). */
  scaffoldHistory: { effective: string[]; ineffective: string[] };
  syllabusContext?: { assignmentId?: string; unitTitle?: string; dueAt?: string };
  /**
   * Approved learning-goal references — OPAQUE ids with learner-safe
   * labels only. The raw IEP/care-plan never crosses this boundary.
   */
  goalRefs: Array<{
    goalId: string;
    kind: "iep_aligned" | "care_team" | "family" | "learner";
    label: string;
  }>;
  /** Per-field provenance/staleness, keyed by top-level field name. */
  fieldProvenance: Record<string, TutorAdaptiveFieldProvenance>;
  /** PF02: the validated access contract (absent on pre-PF02 states). */
  accessProfile?: TutorAccessProfile;
}

/* ------------------------------ Evidence ------------------------------ */

/** Life-cycle of a misconception observation. */
export const TUTOR_MISCONCEPTION_STATUSES = [
  "suspected",
  "confirmed",
  "remediated",
  "ruled_out",
] as const;
export type TutorMisconceptionStatus = (typeof TUTOR_MISCONCEPTION_STATUSES)[number];

/** Evidence that a specific misconception is (or is not) live. */
export interface TutorMisconceptionEvidence {
  evidenceId: string;
  misconceptionId: string;
  misconceptionClass: TutorMisconceptionClass;
  skillId: string;
  planId: string;
  planVersion: number;
  segmentId?: string;
  /** Digest of the observation that produced the evidence. */
  observationDigest: string;
  confidence: number;
  status: TutorMisconceptionStatus;
  observedAt: string;
}

/** What one mastery-evidence row demonstrates. */
export const TUTOR_EVIDENCE_RESULTS = ["demonstrated", "partial", "not_yet"] as const;
export type TutorEvidenceResult = (typeof TUTOR_EVIDENCE_RESULTS)[number];

/**
 * TutorMasteryEvidence — one skill-node evidence row. The channel is
 * captured at write time and NEVER flips; only independent-channel rows
 * count toward mastery criteria.
 */
export interface TutorMasteryEvidence {
  evidenceId: string;
  skillId: string;
  planId: string;
  planVersion: number;
  segmentId: string;
  phase: TutorPlanPhase;
  evidenceChannel: TutorEvidenceChannel;
  representation: TutorRepresentationKind;
  responseMethod: TutorResponseMethod;
  result: TutorEvidenceResult;
  /** Scored value in [0,1] when a deterministic scorer produced one. */
  score?: number;
  /** Rubric reference for constructed-response evidence. */
  rubricRef?: string;
  /** The signal source — never one of the insufficient signals alone. */
  signalSources: string[];
  observedAt: string;
  /** PF04/PF05 evidence linkage (absent on pre-PF04 records = unverified). */
  linkage?: TutorEvidenceLinkage;
}

/**
 * PF04: how an evidence row is bound to its real origin. Only `verified`
 * links count toward skill-specific criteria; `unverified` rows keep the
 * raw evidence visible without manufacturing credit.
 */
export interface TutorEvidenceLinkage {
  linkStatus: "verified" | "unverified";
  /** Why a link is unverified (e.g. "legacy_receipt_without_segment"). */
  unverifiedReasons: string[];
  /** Reviewed activity the scorer actually scored, when known. */
  activityRef?: string;
  /** Content pack/version the scored activity came from, when known. */
  contentPackRef?: { packId: string; version: string };
  /** The segment's role — prerequisite evidence never counts as target. */
  objectiveRole?: "target" | "prerequisite_bridge" | "prerequisite_probe";
  /** Where the representation label came from (only metadata counts). */
  representationSource?: "activity_metadata" | "phase_ladder";
  /** Whether support use was server-recorded; absence of telemetry ≠ none. */
  supportRecord: "server_recorded" | "unrecorded";
  /** Answer exposure by support (guided pass) — never independent. */
  answerExposed: boolean;
  /** Canonical receipt key (kind:id) — consumed at most once. */
  receiptKey?: string;
}

/**
 * TutorTransferEvidence — evidence the learner carried the skill into a
 * materially new context. Counts toward mastery only when independent,
 * demonstrated, and genuinely novel (see `transferSatisfiesMastery`).
 */
export interface TutorTransferEvidence {
  evidenceId: string;
  skillId: string;
  planId: string;
  planVersion: number;
  segmentId: string;
  /** The context family the skill was TAUGHT in. */
  sourceContextFamily: string;
  /** The materially new context family of the transfer item. */
  novelContextFamily: string;
  evidenceChannel: TutorEvidenceChannel;
  result: TutorEvidenceResult;
  responseMethod: TutorResponseMethod;
  observedAt: string;
  /** PF04 linkage (absent on pre-PF04 records = unverified). */
  linkage?: TutorEvidenceLinkage;
  /**
   * PF05: novelty established from reviewed context metadata AND exposure
   * history — a changed context string alone never sets this.
   */
  novelty?: {
    verified: boolean;
    /** e.g. "context_family_unexposed", "activity_previously_exposed". */
    basis: string;
  };
}

/* --------------------------- Mastery summary -------------------------- */

/** PF05: the honest status of one criterion. */
export const TUTOR_CRITERION_STATUSES = [
  "met",
  "unmet",
  "pending",
  "unavailable",
  "not_applicable",
] as const;
export type TutorCriterionStatus = (typeof TUTOR_CRITERION_STATUSES)[number];

export interface TutorCriterionResult {
  status: TutorCriterionStatus;
  required: number;
  observed: number;
  /** Machine reason, e.g. "scheduled_review_not_yet_due". */
  reason: string;
}

/**
 * PF05: per-skill, per-criterion mastery summary. A REPORT, never a
 * mastery write. `criteriaMet` is true only when every objective skill has
 * every criterion `met` or `not_applicable` — a scheduled review is
 * `pending`, unavailable evidence is unknown (never a pass or a fail).
 */
export interface TutorMasterySummaryV2 {
  summaryVersion: "tutor-mastery-summary/2";
  criteriaMet: boolean;
  /** What the evidence supports saying to adults (never a success toast). */
  progress:
    | "no_evidence"
    | "not_yet"
    | "supported_progress"
    | "independent_demonstration"
    | "transfer_demonstrated"
    | "retained";
  skills: Array<{
    skillId: string;
    criteria: {
      independentSuccesses: TutorCriterionResult;
      representations: TutorCriterionResult;
      transfer: TutorCriterionResult;
      explanation: TutorCriterionResult;
      retrieval: TutorCriterionResult;
    };
    /** Distinct verified observations, kept apart by kind. */
    performance: { immediateIndependent: number; supported: number; transfer: number; retained: number };
  }>;
  /** Evidence present but not counted (wrong skill, unverified link, bridge). */
  excludedEvidence: Array<{ evidenceId: string; reason: string }>;
  /** Qualified, non-causal modality observations (sparse = provisional). */
  modalityObservations: Array<{
    representation: TutorRepresentationKind;
    responseMethod: TutorResponseMethod;
    correct: number;
    total: number;
    qualifier: "provisional_sparse" | "observed_confounded";
  }>;
  /** Legacy aggregate fields (derived from the per-skill criteria). */
  independentSuccesses: number;
  representationsDemonstrated: number;
  transferDemonstrated: boolean;
}

/**
 * Whether a transfer row satisfies the mastery-side transfer requirement.
 *
 * PF05: two different context STRINGS never establish novelty on their
 * own — the row must carry `novelty.verified` (reviewed context metadata
 * plus exposure history) and a verified link to its origin. Rows written
 * before that evidence existed stay as recorded but do not satisfy it.
 */
export function transferSatisfiesMastery(evidence: TutorTransferEvidence): boolean {
  return (
    evidence.evidenceChannel === "independent" &&
    evidence.result === "demonstrated" &&
    evidence.novelContextFamily.length > 0 &&
    evidence.novelContextFamily !== evidence.sourceContextFamily &&
    evidence.novelty?.verified === true &&
    evidence.linkage?.linkStatus === "verified" &&
    evidence.linkage.answerExposed !== true &&
    evidence.linkage.supportRecord === "server_recorded"
  );
}

/* --------------------------- Outcome record --------------------------- */

/**
 * Modality observations across the arc. PF05: correctness on different
 * tasks is an OBSERVATION, not a causal effect — `effect` is retained for
 * compatibility and is "neutral" unless the sample is large enough to
 * describe at all; `qualifier` says how little it can support.
 */
export interface TutorModalityEffectiveness {
  representation: TutorRepresentationKind;
  responseMethod: TutorResponseMethod;
  effect: "helped" | "neutral" | "hindered";
  correct?: number;
  total?: number;
  qualifier?: "provisional_sparse" | "observed_confounded";
}

/**
 * TutorOutcomeRecordV1 — the post-session outcome bundle the
 * `TutorOutcomeUpdater` writes through the approved event/service
 * contract. It aggregates evidence; it NEVER writes mastery directly, and
 * every adult recommendation is human-approval-gated by shape.
 */
/** D-10: an adult observation recorded on a non-criterion segment — supported context only, never independent mastery proof. */
export interface TutorSupportedContextObservation {
  observationId: string;
  skillId: string;
  planId: string;
  planVersion: number;
  segmentId: string;
  phase: TutorPlanPhase;
  evidenceChannel: "supported";
  result: TutorEvidenceResult;
  signalSources: string[];
  observedAt: string;
  objectiveRole?: "target" | "prerequisite_bridge" | "prerequisite_probe";
}

export interface TutorOutcomeRecordV1 {
  outcomeRecordId: string;
  tenantId: string;
  learnerId: string;
  sessionId: string;
  tutorKey: TutorKey;
  planId: string;
  planVersion: number;
  masteryEvidence: TutorMasteryEvidence[];
  misconceptionEvidence: TutorMisconceptionEvidence[];
  transferEvidence: TutorTransferEvidence[];
  supportedContextObservations?: TutorSupportedContextObservation[];
  modalityEffectiveness: TutorModalityEffectiveness[];
  /** Supports actually used (feeds scaffoldHistory next session). */
  supportsUsed: string[];
  /** The retention schedule as anchored at completion. */
  retentionSchedule: TutorRetentionSchedule;
  /** Adult-visible proposals — approval is structurally required. */
  adultRecommendations: Array<{
    proposalId: string;
    kind: "support_change" | "representation_change" | "goal_progress" | "review_flag";
    summary: string;
    requiresHumanApproval: true;
  }>;
  computedAt: string;
  /**
   * PF06: `provisional` = written at session close without per-segment
   * evidence (enrichable later by verified evidence); `final` = the
   * explicit outcome boundary. Absent on records written before PF06.
   */
  completeness?: "provisional" | "final";
}

/* ------------------------------ Validators ---------------------------- */

const PHASE_SET: ReadonlySet<string> = new Set(TUTOR_PLAN_PHASES);
const STAGE_SET: ReadonlySet<string> = new Set(TUTOR_PLAN_STAGES);
const REPRESENTATION_SET: ReadonlySet<string> = new Set(TUTOR_REPRESENTATION_KINDS);
const RESPONSE_METHOD_SET: ReadonlySet<string> = new Set(TUTOR_RESPONSE_METHODS);
const ADAPTATION_SET: ReadonlySet<string> = new Set(TUTOR_PLAN_ADAPTATION_KINDS);
const REVISION_REASON_SET: ReadonlySet<string> = new Set(TUTOR_PLAN_REVISION_REASONS);
const SENSORY_SET: ReadonlySet<string> = new Set(TUTOR_SENSORY_NEEDS);
const INSUFFICIENT_SET: ReadonlySet<string> = new Set(TUTOR_MASTERY_INSUFFICIENT_SIGNALS);

/**
 * Clinical-language guard for learner-facing rationale. Adults see
 * provenance; learners must never see a clinical label in "Why this?".
 */
const CLINICAL_TERM_RE =
  /\b(autis|adhd|add\b|asperger|diagnos|disorder|disabilit|impair|deficit|iep\b|504\b|dyslex|dyscalc|dysgraph|apraxia|aphasia|clinical|therapy|therapeutic|patholog|syndrome|comorbid|intervention plan)\w*/i;

/** True when learner-facing text is free of clinical labels. */
export function isLearnerSafeExplanation(text: string): boolean {
  return !CLINICAL_TERM_RE.test(text);
}

/**
 * Keys that must never appear in a TutorAdaptiveStateV2 payload — raw
 * clinical/identity material stays behind the profile boundary.
 */
const FORBIDDEN_STATE_KEY_RE =
  /(diagnos|icd|dsm|medical|clinical|assessment_raw|raw_iep|iep_doc|care_plan_doc|address|street|zip|postal|caregiver|guardian_name|parent_name|family_member|religion|politic|sexualit|ssn|birth)/i;

function scanForbiddenKeys(
  value: unknown,
  path: string,
  issues: TutorAgentContractIssue[],
  depth: number,
): void {
  if (depth > 6 || value === null || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_STATE_KEY_RE.test(key)) {
      issues.push({
        code: "forbidden_adaptive_state_field",
        detail: `"${childPath}" carries material that must never reach the model plane`,
        path: childPath,
      });
    }
    scanForbiddenKeys(child, childPath, issues, depth + 1);
  }
}

/**
 * Issue-list validation for TutorAdaptiveStateV2. Fail-closed on
 * forbidden fields, consent violations, unknown vocabulary members, and
 * out-of-range mastery values.
 */
export function validateTutorAdaptiveStateV2(
  state: TutorAdaptiveStateV2,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (state.stateVersion !== 2) {
    issues.push({
      code: "unsupported_state_version",
      detail: `stateVersion must be 2, got ${String(state.stateVersion)}`,
      path: "stateVersion",
    });
  }
  if (typeof state.policyId !== "string" || state.policyId.length === 0) {
    issues.push({ code: "missing_required_field", detail: "policyId is required", path: "policyId" });
  }
  scanForbiddenKeys(state, "", issues, 0);
  for (const [skillId, mastery] of Object.entries(state.skillMastery)) {
    if (!Number.isFinite(mastery) || mastery < 0 || mastery > 1) {
      issues.push({
        code: "invalid_mastery_value",
        detail: `skillMastery["${skillId}"] must be in [0,1], got ${mastery}`,
        path: `skillMastery.${skillId}`,
      });
    }
  }
  if (state.responseMethods.length === 0) {
    issues.push({
      code: "no_response_method",
      detail: "a learner must have at least one response method",
      path: "responseMethods",
    });
  }
  for (const method of state.responseMethods) {
    if (!RESPONSE_METHOD_SET.has(method)) {
      issues.push({
        code: "unknown_response_method",
        detail: `"${method}" is outside the closed response-method vocabulary`,
        path: "responseMethods",
      });
    }
  }
  for (const need of state.sensoryNeeds) {
    if (!SENSORY_SET.has(need)) {
      issues.push({
        code: "unknown_sensory_need",
        detail: `"${need}" is outside the closed sensory-need vocabulary`,
        path: "sensoryNeeds",
      });
    }
  }
  if (state.consent.aiPersonalization !== true) {
    if (state.interests.length > 0) {
      issues.push({
        code: "consent_violation",
        detail: "interests require ai_personalization consent",
        path: "interests",
      });
    }
    if (
      state.scaffoldHistory.effective.length > 0 ||
      state.scaffoldHistory.ineffective.length > 0
    ) {
      issues.push({
        code: "consent_violation",
        detail: "scaffoldHistory requires ai_personalization consent",
        path: "scaffoldHistory",
      });
    }
    if (state.goalRefs.length > 0) {
      issues.push({
        code: "consent_violation",
        detail: "goalRefs require ai_personalization consent",
        path: "goalRefs",
      });
    }
  }
  for (const goal of state.goalRefs) {
    if (!isLearnerSafeExplanation(goal.label)) {
      issues.push({
        code: "clinical_language_in_goal_label",
        detail: `goal "${goal.goalId}" label carries clinical language`,
        path: "goalRefs",
      });
    }
  }
  return issues;
}

/** True when a provenance-tracked field is past its staleAfter horizon. */
export function isAdaptiveFieldStale(
  provenance: TutorAdaptiveFieldProvenance | undefined,
  nowIso: string,
): boolean {
  if (!provenance?.staleAfter) return false;
  return provenance.staleAfter < nowIso;
}

/**
 * Issue-list validation for TutorLearningPlanV2. A valid plan closes the
 * full instructional loop; anything less fails closed.
 */
export function validateTutorLearningPlanV2(
  plan: TutorLearningPlanV2,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (!TUTOR_SUBJECTS[plan.tutorKey]) {
    issues.push({
      code: "unknown_tutor_key",
      detail: `"${plan.tutorKey}" is not a canonical tutor`,
      path: "tutorKey",
    });
    return issues;
  }
  for (const [field, value] of [
    ["planId", plan.planId],
    ["tenantId", plan.tenantId],
    ["learnerId", plan.learnerId],
    ["createdAt", plan.createdAt],
  ] as const) {
    if (typeof value !== "string" || value.length === 0) {
      issues.push({ code: "missing_required_field", detail: `${field} is required`, path: field });
    }
  }
  if (!Number.isInteger(plan.planVersion) || plan.planVersion < 1) {
    issues.push({
      code: "invalid_plan_version",
      detail: "planVersion must be a positive integer",
      path: "planVersion",
    });
  }
  if (plan.contractVersion !== TUTOR_PLAN_CONTRACT_VERSION) {
    issues.push({
      code: "contract_version_mismatch",
      detail: `contractVersion "${plan.contractVersion}" ≠ "${TUTOR_PLAN_CONTRACT_VERSION}"`,
      path: "contractVersion",
    });
  }
  if (!TUTOR_SUBJECTS[plan.tutorKey].includes(plan.objective.subjectId)) {
    issues.push({
      code: "subject_scope_drift",
      detail: `objective subject "${plan.objective.subjectId}" is outside ${plan.tutorKey}'s canonical scope`,
      path: "objective.subjectId",
    });
  }
  if (plan.objective.skillIds.length === 0) {
    issues.push({
      code: "objective_without_skills",
      detail: "the objective must reference at least one skill-graph node",
      path: "objective.skillIds",
    });
  }
  // Provenance is the audit trail — every pin is required.
  const prov = plan.provenance;
  for (const [field, value] of [
    ["skillGraphRefs", prov.skillGraphRefs.length > 0 ? "ok" : ""],
    ["curriculumPolicyId", prov.curriculumPolicyId],
    ["pedagogyPackVersion", prov.pedagogyPackVersion],
    ["plannerVersion", prov.plannerVersion],
    ["adaptiveStateDigest", prov.adaptiveStateDigest],
    ["tutorProfileVersion", prov.tutorProfileVersion],
  ] as const) {
    if (typeof value !== "string" || value.length === 0) {
      issues.push({
        code: "missing_provenance",
        detail: `provenance.${field} is required`,
        path: `provenance.${field}`,
      });
    }
  }
  if (prov.contentPackRefs.length === 0) {
    issues.push({
      code: "missing_provenance",
      detail: "provenance.contentPackRefs must pin at least one reviewed pack",
      path: "provenance.contentPackRefs",
    });
  }
  prov.contentPackRefs.forEach((ref, i) => {
    const draft = ref.draftSupplement;
    if (draft === undefined) return;
    const at = `provenance.contentPackRefs.${i}.draftSupplement`;
    if (draft === null || typeof draft !== "object") {
      issues.push({ code: "invalid_draft_provenance", detail: "draftSupplement must be an object", path: at });
      return;
    }
    if (draft.status !== TUTOR_PLAN_DRAFT_SUPPLEMENT_STATUS) {
      issues.push({
        code: "invalid_draft_provenance",
        detail: `draftSupplement.status must be "${TUTOR_PLAN_DRAFT_SUPPLEMENT_STATUS}"`,
        path: at,
      });
    }
    if (typeof draft.digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(draft.digest)) {
      issues.push({
        code: "invalid_draft_provenance",
        detail: "draftSupplement.digest must be sha256:<64 lowercase hex>",
        path: at,
      });
    }
    if (
      !Array.isArray(draft.activityIds) ||
      draft.activityIds.length === 0 ||
      !draft.activityIds.every((id) => typeof id === "string" && id.length > 0)
    ) {
      issues.push({
        code: "invalid_draft_provenance",
        detail: "draftSupplement.activityIds must list the supplement's activity ids",
        path: at,
      });
    }
  });
  // Segments: unique ids, valid vocabulary, honest stage mapping.
  const segmentIds = new Set<string>();
  const phasesPresent = new Set<TutorPlanPhase>();
  for (const segment of plan.segments) {
    const at = `segments.${segment.segmentId}`;
    if (segmentIds.has(segment.segmentId)) {
      issues.push({
        code: "duplicate_segment_id",
        detail: `segment id "${segment.segmentId}" appears more than once`,
        path: at,
      });
    }
    segmentIds.add(segment.segmentId);
    if (!PHASE_SET.has(segment.phase)) {
      issues.push({
        code: "unknown_phase",
        detail: `"${segment.phase}" is outside the closed phase vocabulary`,
        path: at,
      });
      continue;
    }
    phasesPresent.add(segment.phase);
    if (!STAGE_SET.has(segment.stage) || TUTOR_PLAN_PHASE_STAGE[segment.phase] !== segment.stage) {
      issues.push({
        code: "phase_stage_mismatch",
        detail: `segment "${segment.segmentId}" (${segment.phase}) must ride stage "${TUTOR_PLAN_PHASE_STAGE[segment.phase]}"`,
        path: at,
      });
    }
    if (!REPRESENTATION_SET.has(segment.representation)) {
      issues.push({
        code: "unknown_representation",
        detail: `"${segment.representation}" is outside the representation vocabulary`,
        path: at,
      });
    }
    if (segment.responseMethodOptions.length === 0) {
      issues.push({
        code: "no_response_method",
        detail: `segment "${segment.segmentId}" offers no response method`,
        path: at,
      });
    }
    for (const method of segment.responseMethodOptions) {
      if (!RESPONSE_METHOD_SET.has(method)) {
        issues.push({
          code: "unknown_response_method",
          detail: `"${method}" is outside the closed response-method vocabulary`,
          path: at,
        });
      }
    }
    if (segment.activityRefs.length === 0) {
      issues.push({
        code: "segment_without_content",
        detail: `segment "${segment.segmentId}" references no reviewed activity`,
        path: at,
      });
    }
    if (
      (segment.phase === "independent_practice" ||
        segment.phase === "transfer" ||
        segment.phase === "application") &&
      segment.evidenceChannel !== "independent"
    ) {
      issues.push({
        code: "evidence_channel_mismatch",
        detail: `${segment.phase} segment "${segment.segmentId}" must produce independent-channel evidence`,
        path: at,
      });
    }
    if (segment.phase === "transfer" && !segment.novelContextDescriptor) {
      issues.push({
        code: "transfer_without_novel_context",
        detail: `transfer segment "${segment.segmentId}" must describe its novel context`,
        path: at,
      });
    }
    // PF03: a segment teaches the objective unless it is EXPLICITLY a
    // prerequisite bridge/probe — an unrelated skill cannot fill a phase.
    const role = segment.objectiveRole;
    const onObjective = plan.objective.skillIds.includes(segment.skillId);
    if (!onObjective && role !== "prerequisite_bridge" && role !== "prerequisite_probe") {
      issues.push({
        code: "segment_objective_mismatch",
        detail: `segment "${segment.segmentId}" teaches "${segment.skillId}", which is not an objective skill and is not marked as a prerequisite bridge/probe`,
        path: at,
      });
    }
    if (role === "target" && !onObjective) {
      issues.push({
        code: "segment_objective_mismatch",
        detail: `target segment "${segment.segmentId}" skill "${segment.skillId}" is outside the objective`,
        path: at,
      });
    }
    if (role === "prerequisite_bridge") {
      if (onObjective) {
        issues.push({
          code: "bridge_on_objective_skill",
          detail: `bridge segment "${segment.segmentId}" must teach its own prerequisite skill, not the objective`,
          path: at,
        });
      }
      if (segment.evidenceChannel !== "supported") {
        issues.push({
          code: "evidence_channel_mismatch",
          detail: `bridge segment "${segment.segmentId}" cannot produce independent target evidence`,
          path: at,
        });
      }
    }
    if (role === "prerequisite_probe" && segment.phase !== "prerequisite_check") {
      issues.push({
        code: "probe_outside_ready",
        detail: `probe segment "${segment.segmentId}" must be a prerequisite_check`,
        path: at,
      });
    }
  }
  // Bridges return to a real segment of this plan.
  for (const segment of plan.segments) {
    if (
      segment.objectiveRole === "prerequisite_bridge" &&
      (!segment.returnToSegmentId || !segmentIds.has(segment.returnToSegmentId))
    ) {
      issues.push({
        code: "bridge_without_return",
        detail: `bridge segment "${segment.segmentId}" must name the plan segment it returns to`,
        path: `segments.${segment.segmentId}`,
      });
    }
  }
  // The complete loop is non-negotiable.
  for (const phase of TUTOR_PLAN_REQUIRED_PHASES) {
    if (!phasesPresent.has(phase)) {
      issues.push({
        code: "incomplete_instructional_loop",
        detail: `plan schedules no "${phase}" segment — the loop is not closed`,
        path: "segments",
      });
    }
  }
  // Probes and hypotheses must point INTO the plan.
  for (const probe of plan.prerequisiteProbes) {
    if (probe.onGapSegmentId && !segmentIds.has(probe.onGapSegmentId)) {
      issues.push({
        code: "dangling_segment_ref",
        detail: `probe "${probe.probeId}" gap segment "${probe.onGapSegmentId}" is not in the plan`,
        path: `prerequisiteProbes.${probe.probeId}`,
      });
    }
  }
  for (const hypothesis of plan.misconceptionHypotheses) {
    if (!hypothesis.misconceptionId.startsWith(`${plan.tutorKey}.`)) {
      issues.push({
        code: "misconception_outside_taxonomy",
        detail: `hypothesis "${hypothesis.misconceptionId}" must come from ${plan.tutorKey}'s taxonomy`,
        path: "misconceptionHypotheses",
      });
    }
    if (hypothesis.checkSegmentId && !segmentIds.has(hypothesis.checkSegmentId)) {
      issues.push({
        code: "dangling_segment_ref",
        detail: `hypothesis "${hypothesis.misconceptionId}" check segment is not in the plan`,
        path: "misconceptionHypotheses",
      });
    }
  }
  // Adaptations: known kinds, learner-safe reasons, real segment targets.
  for (const adaptation of plan.plannedAdaptations) {
    if (!ADAPTATION_SET.has(adaptation.kind)) {
      issues.push({
        code: "unknown_adaptation_kind",
        detail: `"${adaptation.kind}" is outside the adaptation vocabulary`,
        path: `plannedAdaptations.${adaptation.adaptationId}`,
      });
    }
    if (!isLearnerSafeExplanation(adaptation.reason)) {
      issues.push({
        code: "clinical_language_in_rationale",
        detail: `adaptation "${adaptation.adaptationId}" reason carries clinical language`,
        path: `plannedAdaptations.${adaptation.adaptationId}`,
      });
    }
    if (adaptation.sourceField.length === 0) {
      issues.push({
        code: "adaptation_without_source",
        detail: `adaptation "${adaptation.adaptationId}" must cite its adaptive-state source field`,
        path: `plannedAdaptations.${adaptation.adaptationId}`,
      });
    }
    for (const segmentId of adaptation.segmentIds) {
      if (!segmentIds.has(segmentId)) {
        issues.push({
          code: "dangling_segment_ref",
          detail: `adaptation "${adaptation.adaptationId}" targets unknown segment "${segmentId}"`,
          path: `plannedAdaptations.${adaptation.adaptationId}`,
        });
      }
    }
  }
  // Mastery criteria: transfer + independent evidence are structural.
  const criteria = plan.masteryCriteria;
  if (criteria.transferRequired !== true) {
    issues.push({
      code: "mastery_without_transfer",
      detail: "masteryCriteria.transferRequired must be true",
      path: "masteryCriteria.transferRequired",
    });
  }
  if (!Number.isInteger(criteria.independentSuccessesRequired) || criteria.independentSuccessesRequired < 1) {
    issues.push({
      code: "mastery_without_independent_evidence",
      detail: "independentSuccessesRequired must be ≥ 1",
      path: "masteryCriteria.independentSuccessesRequired",
    });
  }
  if (!Number.isInteger(criteria.representationsRequired) || criteria.representationsRequired < 1) {
    issues.push({
      code: "mastery_without_representations",
      detail: "representationsRequired must be ≥ 1",
      path: "masteryCriteria.representationsRequired",
    });
  }
  if (plan.transferCriteria.requiresNovelContext !== true) {
    issues.push({
      code: "transfer_without_novel_context",
      detail: "transferCriteria.requiresNovelContext must be true",
      path: "transferCriteria.requiresNovelContext",
    });
  }
  if (!Number.isInteger(plan.transferCriteria.minTransferItems) || plan.transferCriteria.minTransferItems < 1) {
    issues.push({
      code: "transfer_without_items",
      detail: "transferCriteria.minTransferItems must be ≥ 1",
      path: "transferCriteria.minTransferItems",
    });
  }
  // Retention: at least one strictly-increasing interval.
  const intervals = plan.retentionSchedule.intervals;
  if (intervals.length === 0) {
    issues.push({
      code: "missing_retention_schedule",
      detail: "retentionSchedule must carry at least one interval",
      path: "retentionSchedule.intervals",
    });
  }
  let prevDays = 0;
  for (const [i, interval] of intervals.entries()) {
    if (!Number.isFinite(interval.afterDays) || interval.afterDays <= prevDays) {
      issues.push({
        code: "invalid_retention_interval",
        detail: `intervals[${i}].afterDays must be strictly increasing and positive`,
        path: `retentionSchedule.intervals.${i}`,
      });
    }
    prevDays = interval.afterDays;
  }
  // Fallback and learner-safe rationale.
  if (plan.fallback.kind !== "deterministic_lesson" || !plan.fallback.contentPackRef.packId) {
    issues.push({
      code: "missing_fallback",
      detail: "a plan must name its deterministic fallback content pack",
      path: "fallback",
    });
  }
  if (!isLearnerSafeExplanation(plan.whyThis.learnerExplanation)) {
    issues.push({
      code: "clinical_language_in_rationale",
      detail: "whyThis.learnerExplanation carries clinical language",
      path: "whyThis.learnerExplanation",
    });
  }
  if (plan.whyThis.learnerExplanation.length === 0 || plan.whyThis.adultExplanation.length === 0) {
    issues.push({
      code: "missing_rationale",
      detail: "both learner and adult explanations are required",
      path: "whyThis",
    });
  }
  return issues;
}

/**
 * Issue-list validation for a plan revision against its request. The
 * server stays authoritative: dispositions and versions must line up, and
 * new segments re-validate under the same segment rules as a fresh plan.
 */
export function validateTutorPlanRevision(
  revision: TutorPlanRevision,
  request: TutorReplanRequest,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (revision.requestId !== request.requestId) {
    issues.push({
      code: "revision_request_mismatch",
      detail: "revision.requestId must echo the request",
      path: "requestId",
    });
  }
  if (revision.planId !== request.planId) {
    issues.push({
      code: "revision_request_mismatch",
      detail: "revision.planId must echo the request",
      path: "planId",
    });
  }
  if (!REVISION_REASON_SET.has(request.reason)) {
    issues.push({
      code: "unknown_revision_reason",
      detail: `"${request.reason}" is outside the revision-reason vocabulary`,
      path: "reason",
    });
  }
  if (revision.disposition === "refused") {
    if (!revision.refusalReason) {
      issues.push({
        code: "refusal_without_reason",
        detail: "a refused revision must carry refusalReason",
        path: "refusalReason",
      });
    }
    if (revision.newPlanVersion !== request.basePlanVersion) {
      issues.push({
        code: "invalid_plan_version",
        detail: "a refused revision must echo the base plan version",
        path: "newPlanVersion",
      });
    }
    if (revision.newSegments && revision.newSegments.length > 0) {
      issues.push({
        code: "refusal_with_segments",
        detail: "a refused revision must not carry new segments",
        path: "newSegments",
      });
    }
  } else {
    if (!revision.newSegments || revision.newSegments.length === 0) {
      issues.push({
        code: "revision_without_segments",
        detail: `disposition "${revision.disposition}" requires new segments`,
        path: "newSegments",
      });
    }
    if (revision.newPlanVersion !== request.basePlanVersion + 1) {
      issues.push({
        code: "invalid_plan_version",
        detail: "an applied revision must bump the plan version by exactly one",
        path: "newPlanVersion",
      });
    }
    for (const segment of revision.newSegments ?? []) {
      if (!PHASE_SET.has(segment.phase)) {
        issues.push({
          code: "unknown_phase",
          detail: `replacement segment "${segment.segmentId}" phase is invalid`,
          path: "newSegments",
        });
      }
      if (segment.activityRefs.length === 0) {
        issues.push({
          code: "segment_without_content",
          detail: `replacement segment "${segment.segmentId}" references no reviewed activity`,
          path: "newSegments",
        });
      }
    }
  }
  if (!revision.cursorSegmentId) {
    issues.push({
      code: "revision_without_cursor",
      detail: "a revision must pin the segment the learner resumes on",
      path: "cursorSegmentId",
    });
  }
  return issues;
}

/**
 * Issue-list validation for an outcome record. Channels never mix,
 * signal sources must go beyond the insufficient list, and adult
 * recommendations are structurally human-gated.
 */
export function validateTutorOutcomeRecordV1(
  record: TutorOutcomeRecordV1,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  if (!TUTOR_SUBJECTS[record.tutorKey]) {
    issues.push({
      code: "unknown_tutor_key",
      detail: `"${record.tutorKey}" is not a canonical tutor`,
      path: "tutorKey",
    });
  }
  for (const evidence of record.masteryEvidence) {
    const at = `masteryEvidence.${evidence.evidenceId}`;
    if (!PHASE_SET.has(evidence.phase)) {
      issues.push({
        code: "unknown_phase",
        detail: `evidence "${evidence.evidenceId}" phase is invalid`,
        path: at,
      });
    }
    if (evidence.signalSources.length === 0) {
      issues.push({
        code: "evidence_without_signal",
        detail: `evidence "${evidence.evidenceId}" cites no signal source`,
        path: at,
      });
    } else if (evidence.signalSources.every((s) => INSUFFICIENT_SET.has(s))) {
      issues.push({
        code: "insufficient_mastery_signal",
        detail: `evidence "${evidence.evidenceId}" rests only on signals that never prove mastery (${evidence.signalSources.join(", ")})`,
        path: at,
      });
    }
    // F13: a deterministic-scorer claim must cite the server receipt it
    // resolved from — a bare label is a fabricated provenance claim.
    if (
      evidence.signalSources.includes("deterministic_scorer") &&
      !evidence.signalSources.some((s) => s.startsWith("receipt:"))
    ) {
      issues.push({
        code: "scorer_label_without_receipt",
        detail: `evidence "${evidence.evidenceId}" cites deterministic_scorer without a receipt: source`,
        path: at,
      });
    }
    if (evidence.score !== undefined && (!Number.isFinite(evidence.score) || evidence.score < 0 || evidence.score > 1)) {
      issues.push({
        code: "invalid_score",
        detail: `evidence "${evidence.evidenceId}" score must be in [0,1]`,
        path: at,
      });
    }
  }
  for (const evidence of record.misconceptionEvidence) {
    if (!Number.isFinite(evidence.confidence) || evidence.confidence < 0 || evidence.confidence > 1) {
      issues.push({
        code: "invalid_confidence",
        detail: `misconception evidence "${evidence.evidenceId}" confidence must be in [0,1]`,
        path: `misconceptionEvidence.${evidence.evidenceId}`,
      });
    }
    if (!evidence.misconceptionId.startsWith(`${record.tutorKey}.`)) {
      issues.push({
        code: "misconception_outside_taxonomy",
        detail: `misconception "${evidence.misconceptionId}" must come from ${record.tutorKey}'s taxonomy`,
        path: `misconceptionEvidence.${evidence.evidenceId}`,
      });
    }
  }
  for (const recommendation of record.adultRecommendations) {
    if (recommendation.requiresHumanApproval !== true) {
      issues.push({
        code: "recommendation_not_human_gated",
        detail: `recommendation "${recommendation.proposalId}" must require human approval`,
        path: `adultRecommendations.${recommendation.proposalId}`,
      });
    }
  }
  for (const obs of record.supportedContextObservations ?? []) {
    const at = `supportedContextObservations.${obs.observationId}`;
    if (!PHASE_SET.has(obs.phase)) {
      issues.push({
        code: "unknown_phase",
        detail: `supported context observation "${obs.observationId}" phase is invalid`,
        path: at,
      });
    }
    if (obs.evidenceChannel !== "supported") {
      issues.push({
        code: "supported_context_must_be_supported",
        detail: `supported context observation "${obs.observationId}" cannot enter independent channel`,
        path: at,
      });
    }
    if (obs.signalSources.length === 0) {
      issues.push({
        code: "evidence_without_signal",
        detail: `supported context observation "${obs.observationId}" cites no signal source`,
        path: at,
      });
    }
  }
  return issues;
}
