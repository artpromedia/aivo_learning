/**
 * Kindergarten (K) lesson model — the pure rules every K screen shares.
 *
 * Types mirror the K backend contracts requested in
 * docs/frontend/k-screens/k-screens-design.md (K2–K6). Nothing here holds an
 * answer key: correctness always arrives from the server as a `KStepResult`.
 * Mirrored for native in apps/mobile/src/components/kindergarten/kModel.ts —
 * keep the two in step.
 */

export type KPhase =
  | "instruction"
  | "guided_practice"
  | "formative_check"
  | "reteach"
  | "independent_practice"
  | "transfer"
  | "summative";

export type KInteraction = "multiple_choice" | "tap" | "voice" | "narration" | "draw" | "drag_drop";

export type KFunctioningLevel = "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";

export interface KChoice {
  id: string;
  label: string;
  /** Read-aloud is suppressed for this specific printed word/letter card. */
  readAloudSuppressed?: boolean;
}

const PHONEME_SLASH_RE = /(?:^|[\s(\x27"—-])\/[a-zA-Z]{1,4}(?:_[a-zA-Z])?\/(?=[\s.,!?;:)\x27"—-]|$)/;

/** Phoneme slash notation (`/s/ … /n/`) must never be sent to a device voice. */
export function containsPhonemeNotation(text: string): boolean {
  return PHONEME_SLASH_RE.test(text);
}

export interface KAsset {
  id: string;
  alt: string;
  /** Sealed inline SVG from the pack (checksum-verified by the publish floor). */
  svg?: string;
}

/** A served K step (contract K2). Never carries a `correct` flag. */
export interface KStep {
  stepId: string;
  taskId: string;
  taskVersion: number;
  phase: KPhase;
  interaction: KInteraction;
  functioningLevel: KFunctioningLevel;
  prompt: string;
  supports: string[];
  assets: KAsset[];
  choices: KChoice[];
  /** Objects the learner touches once each (touch-to-count overlay). */
  countTargets?: KChoice[];
  /** Sort / drag targets for drag_drop items. */
  bins?: KChoice[];
  /** Read-aloud is refused for this construct (e.g. letter_sounds). */
  readAloudSuppressed?: boolean;
  /** Structured phoneme sequence for oral-blending / phoneme tasks. */
  targetPhonemes?: string[];
}

export interface KTouch {
  targetId: string;
  at: number;
}

export interface KStepResult {
  result: "correct" | "incorrect" | "support" | "recorded" | "skipped";
  nextStepId: string | null;
  receipt?: import("@aivo/lesson-shell/client").KStepWorkReceipt;
}

/** Response-mode state from baseline-access-states/1. */
export type KVoiceState = "available" | "requires_permission" | "unavailable" | "pending_review";

export type KDeliveryState = "pending" | "retrying" | "delivered";

/** The six-stage roadmap, in lesson order. */
export const K_STAGES = ["learn", "together", "check", "yourTurn", "newPlace", "showMe"] as const;
export type KStage = (typeof K_STAGES)[number];

const STAGE_FOR_PHASE: Record<KPhase, number> = {
  instruction: 0,
  guided_practice: 1,
  formative_check: 2,
  reteach: 2,
  independent_practice: 3,
  transfer: 4,
  summative: 5,
};

export function stageIndexForPhase(phase: KPhase): number {
  return STAGE_FOR_PHASE[phase];
}

/** Summatives never reveal right/wrong to the learner; an adult checks them. */
export function revealsCorrectness(phase: KPhase): boolean {
  return phase !== "summative";
}

/**
 * Learner feedback for a scored step. Never a "wrong" state: a miss is
 * "let's try together" and the server's nextStepId routes to reteach.
 */
export type KFeedback = "celebrate" | "tryTogether" | "keepGoing" | "teacherWillCheck";

export function feedbackFor(phase: KPhase, result: KStepResult["result"]): KFeedback {
  if (!revealsCorrectness(phase)) return "teacherWillCheck";
  if (result === "correct") return "celebrate";
  if (result === "support") return "keepGoing";
  return "tryTogether";
}

/** How a voice item is answered on this device right now. */
export type KVoicePath = "voice" | "askMicrophone" | "tap";

export function voicePathFor(state: KVoiceState | null | undefined): KVoicePath {
  if (state === "available") return "voice";
  if (state === "requires_permission") return "askMicrophone";
  return "tap";
}

export interface KWorkState {
  selectedChoiceId: string | null;
  touches: KTouch[];
  /** binId by item id for drag_drop. */
  placements: Record<string, string>;
  strokes: number;
}

export const EMPTY_WORK: KWorkState = { selectedChoiceId: null, touches: [], placements: {}, strokes: 0 };

/** Done / Check stays disabled until the learner has actually done something. */
export function canSubmit(step: KStep, work: KWorkState): boolean {
  switch (step.interaction) {
    case "narration":
      return true;
    case "draw":
      return work.strokes > 0;
    case "drag_drop":
      return Object.keys(work.placements).length > 0;
    default:
      return work.selectedChoiceId !== null && step.choices.some((c) => c.id === work.selectedChoiceId);
  }
}

/** Record a touch once per object, in order; a repeat touch is kept in the trace for the rubric. */
export function addTouch(work: KWorkState, targetId: string, at: number): KWorkState {
  return { ...work, touches: [...work.touches, { targetId, at }] };
}

export function distinctTouched(work: KWorkState): number {
  return new Set(work.touches.map((t) => t.targetId)).size;
}

/** Submission body for contract K2. Only identity, the learner's own work and the trace. */
export function submissionFor(step: KStep, work: KWorkState) {
  return {
    stepId: step.stepId,
    taskId: step.taskId,
    taskVersion: step.taskVersion,
    choiceId: work.selectedChoiceId,
    placements: step.interaction === "drag_drop" ? work.placements : undefined,
    touchTrace: work.touches.length ? work.touches : undefined,
  };
}

export interface KOutcome {
  stepId: string;
  phase: KPhase;
  result: KStepResult["result"];
  /** True when the learner used a hint, a partner or co-learning on this step. */
  supported: boolean;
}

/** Only unaided correct steps on independent/transfer/summative steps count as "on your own"; guided, instruction, and reteach steps never do. */
export function independentCorrectCount(outcomes: KOutcome[]): number {
  return outcomes.filter(
    (o) => o.result === "correct" && !o.supported && o.phase !== "guided_practice" && o.phase !== "instruction" && o.phase !== "reteach",
  ).length;
}

/** The completion screen never says "saved" before every hop is delivered. */
export function completionSaveKey(state: KDeliveryState | null | undefined): "saved" | "saving" | "retrying" {
  if (state === "delivered") return "saved";
  if (state === "retrying") return "retrying";
  return "saving";
}

/** K6 facilitator ladder — the same four states as prek-observation/1. */
export const K_LADDER = ["independent", "prompted", "partner_assisted", "not_observed"] as const;
export type KLadderLevel = (typeof K_LADDER)[number];

/** K4 skill status. Never θ, a percentile or a grade equivalent. */
export type KSkillStatus = "not_started" | "emerging" | "developing" | "secure";

export interface KSkillProgress {
  skillId: string;
  title: string;
  status: KSkillStatus;
  independentCount: number;
  supportedCount: number;
  teacherChecked: boolean;
}

export interface KRubricCriterion {
  id: string;
  description: string;
  /** The pack's level scores (the K lesson rubrics use 0 | 1 | 2); the top score is the criterion's top level. */
  levels: { score: number; label: string; descriptor: string }[];
}

/** A rubric decision is complete only when every criterion has a score. */
export function rubricComplete(criteria: KRubricCriterion[], scores: Record<string, number>): boolean {
  return criteria.length > 0 && criteria.every((c) => c.levels.some((l) => l.score === scores[c.id]));
}

/** The success / failure envelope every K callback returns (mirrors `Result<T>`). */
export type KResult<T> =
  | { ok: true; data: T }
  | { ok: false; status?: number; error?: string; decidedBy?: string; discovery?: "hold" | "unavailable" };

/** PreK observation status as published by prek-observation/1 (shown, never converted to K). */
export type KPrekStatus = "not_measured" | "emerging" | "observed_independent";

export interface KSubjectProgress {
  subject: string;
  title: string;
  skills: KSkillProgress[];
}

export interface KTryAtHomeTask {
  taskId: string;
  title: string;
  body: string;
}

export interface KRubricReviewItem {
  responseId: string;
  learnerName: string;
  title: string;
  answer: string;
  touches?: number;
  objects?: number;
  criteria: KRubricCriterion[];
}

export function isTaskChanged(r: { ok: false; status?: number; error?: string }): boolean {
  return r.status === 409 && r.error === "SURFACE_TASK_CHANGED";
}
