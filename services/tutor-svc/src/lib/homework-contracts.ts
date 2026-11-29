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
 *   homework-help-availability/1  `helperChat` on capabilities and on the
 *     parent list, and `unavailable` on the 503 `homework_chat_unavailable`
 *     body: whether typed Homework Helper chat can be served for this
 *     learner, the closed reason when it cannot, and the one thing the
 *     person can do next (try again, ask a grown-up, or keep working).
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

// ── helper chat availability (E2E-02, decision D2) ──────────────────────────

export const HOMEWORK_HELP_AVAILABILITY_CONTRACT = "homework-help-availability/1" as const;

export const HOMEWORK_HELPER_CHAT_STATES = ["available", "unavailable"] as const;
export type HomeworkHelperChatAvailability = (typeof HOMEWORK_HELPER_CHAT_STATES)[number];

/**
 * Why typed Homework Helper chat cannot be served. The first eight are
 * ai-svc's own reasons (`services/ai-svc/src/ai_svc/services/homework_text.py`,
 * `REASONS`), passed through unchanged:
 *   owned_model_unavailable    no owned model served and no hosted backup is enabled
 *   hosted_window_closed       production is outside the hosted window
 *   tenant_not_listed          the tenant is on neither hosted list
 *   guardian_consent_required  a grown-up has not allowed third-party AI for this learner
 *   backup_unavailable         the backup was permitted and could not answer
 *   output_rejected            a model answered and the reply was not servable
 *   ai_paused                  the global AI kill switch is engaged
 *   internal_error             an unexpected failure inside ai-svc
 * The rest are decided in tutor-svc:
 *   tenant_budget_exhausted    ai-svc answered 429: the tenant's AI budget is spent
 *   safety_check_unavailable   the reply could not be safety-checked, so it was held
 *   capability_check_failed    ai-svc could not be asked (capabilities only)
 *   unknown                    ai-svc failed without a typed reason
 */
export const HOMEWORK_HELPER_CHAT_UNAVAILABLE_REASONS = [
  "owned_model_unavailable",
  "hosted_window_closed",
  "tenant_not_listed",
  "guardian_consent_required",
  "backup_unavailable",
  "output_rejected",
  "ai_paused",
  "internal_error",
  "tenant_budget_exhausted",
  "safety_check_unavailable",
  "capability_check_failed",
  "unknown",
] as const;
export type HomeworkHelperChatUnavailableReason = (typeof HOMEWORK_HELPER_CHAT_UNAVAILABLE_REASONS)[number];

/**
 * The one thing the person can do. `try_again`: the same question may be
 * answered if sent again. `ask_grown_up`: a parent or guardian has to allow
 * third-party AI in Privacy settings; sending again will not help.
 * `keep_working`: chat is off for now; the step plan, the learner's own work
 * and typed entry still work, and sending again will not help.
 */
export const HOMEWORK_HELPER_NEXT_STEPS = ["try_again", "ask_grown_up", "keep_working"] as const;
export type HomeworkHelperNextStep = (typeof HOMEWORK_HELPER_NEXT_STEPS)[number];

const NEXT_STEP_BY_REASON: Record<HomeworkHelperChatUnavailableReason, HomeworkHelperNextStep> = {
  owned_model_unavailable: "keep_working",
  hosted_window_closed: "keep_working",
  tenant_not_listed: "keep_working",
  guardian_consent_required: "ask_grown_up",
  backup_unavailable: "try_again",
  output_rejected: "try_again",
  ai_paused: "keep_working",
  internal_error: "try_again",
  tenant_budget_exhausted: "keep_working",
  safety_check_unavailable: "try_again",
  capability_check_failed: "try_again",
  unknown: "try_again",
};

export function homeworkHelperNextStep(reason: HomeworkHelperChatUnavailableReason): HomeworkHelperNextStep {
  return NEXT_STEP_BY_REASON[reason];
}

export function isHomeworkHelperChatUnavailableReason(value: unknown): value is HomeworkHelperChatUnavailableReason {
  return (HOMEWORK_HELPER_CHAT_UNAVAILABLE_REASONS as readonly unknown[]).includes(value);
}

/** `unavailable` on the 503 `homework_chat_unavailable` body. */
export interface HomeworkHelpUnavailable {
  contract: typeof HOMEWORK_HELP_AVAILABILITY_CONTRACT;
  reason: HomeworkHelperChatUnavailableReason;
  nextStep: HomeworkHelperNextStep;
  /** True only when sending the same question again can succeed (`nextStep === "try_again"`). */
  retryable: boolean;
}

export function homeworkHelpUnavailable(reason: HomeworkHelperChatUnavailableReason): HomeworkHelpUnavailable {
  const nextStep = homeworkHelperNextStep(reason);
  return { contract: HOMEWORK_HELP_AVAILABILITY_CONTRACT, reason, nextStep, retryable: nextStep === "try_again" };
}

/** `helperChat` on capabilities and on each child of the parent list. */
export interface HomeworkHelperChatState {
  contract: typeof HOMEWORK_HELP_AVAILABILITY_CONTRACT;
  state: HomeworkHelperChatAvailability;
  /** Null when available. */
  reason: HomeworkHelperChatUnavailableReason | null;
  /** Null when available. */
  nextStep: HomeworkHelperNextStep | null;
  /** Which kind of model would answer: AIVO's own, or the consented hosted backup. Null when unavailable. */
  servedBy: "owned" | "hosted_backup" | null;
}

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
  /** Whether typed helper chat can be served for this learner now, and why not (E2E-02). */
  helperChat: HomeworkHelperChatState;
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
