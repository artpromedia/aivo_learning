/**
 * LJ wave WS5, step 0: the Homework Helper contracts tutor-svc serves and the
 * web BFF / mobile app consume. Types, closed vocabularies and JSON schemas
 * only: no imports, no I/O, so a client can import this file (package export
 * `@aivo/tutor-svc/homework-contracts`) or copy the shapes.
 *
 *   homework-capabilities/1   GET /api/tutors/homework/capabilities
 *     Whether photos can be read now (LJ-D4), that typed entry always works,
 *     and the learner's solution-reveal policy (LJ-D3).
 *
 *   homework-step-plan/1      per confirmed question, on session start, state
 *     and every helper reply (`stepPlan`). UNDERSTAND, PLAN, SOLVE, CHECK;
 *     each step has a learner-facing prompt (never a result) and a status.
 *     A step is `done` only when the learner made their own attempt on it.
 *
 *   homework-helper-reply/1   `helper` on every helper reply, and on the 503
 *     "try again" body. `consumesHint` is false for "why?" and "show me
 *     another way", which never move the hint ladder. On a 503 the reviewed
 *     `cue` is the next step the client can still show.
 *
 *   homework-reveal-policy/1  the adult setting that turns the worked
 *     solution reveal on for one learner. Off unless a parent or teacher
 *     turned it on. Storage is a migration owned by the database lane
 *     (`HOMEWORK_REVEAL_POLICY_TABLE`, columns in `HomeworkRevealPolicyRow`);
 *     until it exists every learner reads as off.
 *
 *   work-turn-in/1 (provisional) the WS7 turn-in payload, defined here until
 *     the lesson-shell contract lands: a strokes reference, the learner-
 *     confirmed answer (LJ-D6), an optional recognition with its confidence
 *     that is never scored, and a `supported` flag.
 */

// ── capabilities (LJ-D4, LJ-D3) ──────────────────────────────────────────────

export const HOMEWORK_CAPABILITIES_CONTRACT = "homework-capabilities/1" as const;

export const HOMEWORK_OCR_AVAILABILITY = ["available", "unavailable"] as const;
export type HomeworkOcrAvailability = (typeof HOMEWORK_OCR_AVAILABILITY)[number];

/**
 * Why photo reading is unavailable. `model_not_served`: `aivo-vision` is not
 * in the served model list (the production default until it is qualified).
 * `capability_check_failed`: ai-svc could not be asked; read as unavailable.
 */
export const HOMEWORK_OCR_UNAVAILABLE_REASONS = [
  "model_not_served",
  "gateway_unconfigured",
  "gateway_auth_unavailable",
  "not_in_rollout",
  "kill_switch",
  "capability_check_failed",
] as const;
export type HomeworkOcrUnavailableReason = (typeof HOMEWORK_OCR_UNAVAILABLE_REASONS)[number];

export const HOMEWORK_REVEAL_POLICY_CONTRACT = "homework-reveal-policy/1" as const;

/** How far a solution must have been checked before it is shown (the operator setting in effect). */
export const HOMEWORK_REVEAL_VERIFICATION_LEVELS = ["ground_truth", "cross_checked", "none"] as const;
export type HomeworkRevealVerificationLevel = (typeof HOMEWORK_REVEAL_VERIFICATION_LEVELS)[number];

export const HOMEWORK_REVEAL_POLICY_SETTERS = ["parent", "teacher"] as const;
export type HomeworkRevealPolicySetter = (typeof HOMEWORK_REVEAL_POLICY_SETTERS)[number];

/** The learner's reveal policy as any reader is told it. Never writable with a learner token. */
export interface HomeworkRevealPolicyView {
  contract: typeof HOMEWORK_REVEAL_POLICY_CONTRACT;
  /** False unless a parent or teacher turned the reveal on for this learner. */
  enabled: boolean;
  /** `default` when no adult has set it (or the policy store is not there yet). */
  source: "default" | "adult";
  setByRole: HomeworkRevealPolicySetter | null;
  updatedAt: string | null;
  /** Always true: even when on, a reveal needs the learner's own attempt with work shown. */
  requiresVerifiedAttempt: true;
  /** The operator requirement on the solution itself (`AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION`). */
  solutionVerification: HomeworkRevealVerificationLevel;
}

export interface HomeworkCapabilities {
  contract: typeof HOMEWORK_CAPABILITIES_CONTRACT;
  /** `available` only while the owned reading model serves this tenant. Clients hide camera and gallery otherwise. */
  ocr: HomeworkOcrAvailability;
  ocrReason: HomeworkOcrUnavailableReason | null;
  /** Typed homework always works and goes through the same tutor (upload with `textInput`). */
  typedEntry: true;
  revealPolicy: HomeworkRevealPolicyView;
  uploadSubjects: string[];
  typedSubjects: string[];
  /** Photos: one page per upload. */
  multiPage: false;
  maxPages: 1;
  /** PDFs are read without a model when they have a text layer; scanned PDFs are refused. */
  pdf: { textLayer: true; scanned: false; maxPages: number };
}

/**
 * The reveal-policy row the database lane is asked to create (one per
 * learner). tutor-svc reads it with this exact column list; a missing table
 * or row reads as `enabled: false`.
 */
export const HOMEWORK_REVEAL_POLICY_TABLE = "homework_reveal_policies" as const;
export interface HomeworkRevealPolicyRow {
  learner_id: string;
  tenant_id: string;
  enabled: boolean;
  set_by_user_id: string;
  set_by_role: HomeworkRevealPolicySetter;
  updated_at: string | Date;
}

// ── step plan (HW-05) ────────────────────────────────────────────────────────

export const HOMEWORK_STEP_PLAN_CONTRACT = "homework-step-plan/1" as const;
export const HOMEWORK_STEP_PHASES = ["understand", "plan", "solve", "check"] as const;
export type HomeworkStepPhase = (typeof HOMEWORK_STEP_PHASES)[number];
/** `current`: the step the learner is on. `done`: the learner made their own attempt on it. */
export const HOMEWORK_STEP_STATUSES = ["todo", "current", "done"] as const;
export type HomeworkStepStatus = (typeof HOMEWORK_STEP_STATUSES)[number];

export interface HomeworkPlanStep {
  phase: HomeworkStepPhase;
  /** What the learner is asked to do on this step. Fixed reviewed lines: never a result or an answer. */
  learnerPrompt: string;
  status: HomeworkStepStatus;
}

export interface HomeworkStepPlan {
  contract: typeof HOMEWORK_STEP_PLAN_CONTRACT;
  itemNumber: string;
  /** C18 question identity the plan is for; a corrected question starts a fresh plan. */
  questionId: string | null;
  questionRevision: number | null;
  /** How the steps were written: `deterministic` (reviewed lines per subject kind). */
  source: "deterministic";
  steps: HomeworkPlanStep[];
  /** The first step not done, or the one the learner picked; null when every step is done. */
  currentPhase: HomeworkStepPhase | null;
}

// ── helper reply metadata (HW-05, HW-02) ─────────────────────────────────────

export const HOMEWORK_HELPER_REPLY_CONTRACT = "homework-helper-reply/1" as const;
/**
 * What the learner asked for on a turn. `why` and `another_way` are
 * explanation requests: they are answered at the current rung and never
 * consume a hint. Clients send it as `intent` on the message body; a message
 * without one is classified from its text.
 */
export const HOMEWORK_HELPER_INTENTS = ["work", "hint", "why", "another_way"] as const;
export type HomeworkHelperIntent = (typeof HOMEWORK_HELPER_INTENTS)[number];
export const HOMEWORK_HINT_RUNGS = ["reread", "prompt", "scaffold", "review_chat"] as const;
export type HomeworkHintRung = (typeof HOMEWORK_HINT_RUNGS)[number];

export interface HomeworkHelperReplyMeta {
  contract: typeof HOMEWORK_HELPER_REPLY_CONTRACT;
  rung: HomeworkHintRung;
  /** True when this reply counts toward the hint ladder (and toward reveal eligibility). */
  consumesHint: boolean;
  intent: HomeworkHelperIntent;
  /** The plan step this turn was on, when the question has a plan. */
  stepPhase: HomeworkStepPhase | null;
  /** On a 503 only: the reviewed next step the client can show while the helper is paused. */
  cue?: string;
}

// ── adaptation state (HW-02) ─────────────────────────────────────────────────

/** Whether the stored problems were adapted to the learner's level, and why not. */
export const HOMEWORK_ADAPTATION_REASONS = ["adapter_unavailable", "adapter_error", "adapter_empty", "no_problems"] as const;
export type HomeworkAdaptationReason = (typeof HOMEWORK_ADAPTATION_REASONS)[number];
export interface HomeworkAdaptationState {
  state: "adapted" | "unadapted";
  reason: HomeworkAdaptationReason | null;
}

// ── work turn-in (WS7 shape, provisional) ────────────────────────────────────

export const WORK_TURN_IN_CONTRACT = "work-turn-in/1" as const;
export const WORK_MODES = ["none", "scratch", "show_work", "answer_by_ink"] as const;
export type WorkMode = (typeof WORK_MODES)[number];
/** The modes whose pad work is turned in. */
export const TURN_IN_WORK_MODES = ["show_work", "answer_by_ink"] as const;
export const CONFIRMED_ANSWER_INPUT_MODES = ["typed", "number_pad", "choice", "spoken"] as const;
export type ConfirmedAnswerInputMode = (typeof CONFIRMED_ANSWER_INPUT_MODES)[number];

export interface WorkTurnIn {
  contract: typeof WORK_TURN_IN_CONTRACT;
  workMode: (typeof TURN_IN_WORK_MODES)[number];
  /** The saved ink this working is (homework: the learner-work/v1 `ink` ref the ink route returned). */
  strokesRef: { kind: "ink"; artifactId: string; artifactRevision: number };
  /** The learner-confirmed answer (LJ-D6). This, and only this, is judged. */
  confirmedAnswer: { text: string; inputMode: ConfirmedAnswerInputMode };
  /** An owned recognizer's reading, when one ran. Kept as evidence; never scored. */
  recognition?: { text: string; confidence: number } | null;
  /** The client's view of whether the learner had help; the server's own view wins when it saw help. */
  supported: boolean;
}

export const HOMEWORK_TURN_IN_CONTRACT = "homework-turn-in/1" as const;
export type HomeworkTurnInJudgement = "matches" | "does_not_match" | "not_checked";
export interface HomeworkTurnInResult {
  contract: typeof HOMEWORK_TURN_IN_CONTRACT;
  itemNumber: string;
  questionRevision: number;
  /** Judged on the confirmed answer only, and only against an answer the server can trust. */
  judged: HomeworkTurnInJudgement;
  basis: "server_key" | "deterministic_solver" | null;
  scoredOn: "confirmed_answer";
  supported: boolean;
  strokesRef: WorkTurnIn["strokesRef"];
}

// ── JSON schemas (request validation and documentation) ─────────────────────

export const homeworkStepPlanJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["contract", "itemNumber", "questionId", "questionRevision", "source", "steps", "currentPhase"],
  properties: {
    contract: { const: HOMEWORK_STEP_PLAN_CONTRACT },
    itemNumber: { type: "string" },
    questionId: { type: ["string", "null"] },
    questionRevision: { type: ["integer", "null"] },
    source: { const: "deterministic" },
    steps: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["phase", "learnerPrompt", "status"],
        properties: {
          phase: { enum: [...HOMEWORK_STEP_PHASES] },
          learnerPrompt: { type: "string", minLength: 1, maxLength: 220 },
          status: { enum: [...HOMEWORK_STEP_STATUSES] },
        },
      },
    },
    currentPhase: { enum: [...HOMEWORK_STEP_PHASES, null] },
  },
} as const;

export const homeworkHelperReplyJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["contract", "rung", "consumesHint", "intent", "stepPhase"],
  properties: {
    contract: { const: HOMEWORK_HELPER_REPLY_CONTRACT },
    rung: { enum: [...HOMEWORK_HINT_RUNGS] },
    consumesHint: { type: "boolean" },
    intent: { enum: [...HOMEWORK_HELPER_INTENTS] },
    stepPhase: { enum: [...HOMEWORK_STEP_PHASES, null] },
    cue: { type: "string" },
  },
} as const;

export const workTurnInJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["contract", "workMode", "strokesRef", "confirmedAnswer", "supported"],
  properties: {
    contract: { const: WORK_TURN_IN_CONTRACT },
    workMode: { enum: [...TURN_IN_WORK_MODES] },
    strokesRef: {
      type: "object",
      additionalProperties: false,
      required: ["kind", "artifactId", "artifactRevision"],
      properties: {
        kind: { const: "ink" },
        artifactId: { type: "string", minLength: 1, maxLength: 200 },
        artifactRevision: { type: "integer", minimum: 1, maximum: 1000000 },
      },
    },
    confirmedAnswer: {
      type: "object",
      additionalProperties: false,
      required: ["text", "inputMode"],
      properties: {
        text: { type: "string", minLength: 1, maxLength: 400 },
        inputMode: { enum: [...CONFIRMED_ANSWER_INPUT_MODES] },
      },
    },
    recognition: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["text", "confidence"],
          properties: { text: { type: "string", maxLength: 400 }, confidence: { type: "number", minimum: 0, maximum: 1 } },
        },
      ],
    },
    supported: { type: "boolean" },
  },
} as const;

export const homeworkRevealPolicyPutJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["enabled"],
  properties: { enabled: { type: "boolean" } },
} as const;
