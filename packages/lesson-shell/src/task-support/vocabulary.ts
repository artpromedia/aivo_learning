/**
 * task-support@v1: the shared vocabulary for task-understanding and
 * expression support (word problems, sentence construction, tense/time)
 * and the per-dimension evidence it produces.
 *
 * The rules this vocabulary encodes:
 *
 *   - Accommodation, input method and instructional help are different
 *     facts. AAC, keyboard, switch access or permitted read-aloud never
 *     lower independence. Supplying the linguistic answer does change the
 *     evidence claim, and the server derives that effect from its own
 *     assistance ledger, never from the client.
 *   - The claim is bound to what the task actually elicits (`TaskDemand`).
 *     A displayed model reconstructed in order is reconstruction, never
 *     independent generation; a connector-only answer is connector
 *     selection, never full-sentence production.
 *   - Dimensions are scored separately. A correct final number never
 *     fabricates relationship evidence; grammar never overwrites concept
 *     evidence unless the rubric targets it.
 *   - When evaluation is not qualified the dimension is `uncertain` or
 *     `not_assessed`, never `not_demonstrated`.
 *
 * Zero runtime dependencies (no zod) so platform-neutral clients can import
 * the vocabulary; the schemas live beside it in `./schemas`.
 */

export const TASK_SUPPORT_CONTRACT_VERSION = "task-support@v1" as const;
export type TaskSupportContractVersion = typeof TASK_SUPPORT_CONTRACT_VERSION;

/** Version stamped on every dimension receipt the server scorers produce. */
export const TASK_SUPPORT_SCORER_VERSION = "task-support-scorer@v1" as const;

/** The domain-task schemas this contract adds (see `../domain-tasks.ts`). */
export const TASK_SUPPORT_SCHEMAS = ["NOVA-WP@v1", "LANG-SENT@v1", "LANG-TENSE@v1"] as const;
export type TaskSupportSchema = (typeof TASK_SUPPORT_SCHEMAS)[number];

export function isTaskSupportSchema(schema: unknown): schema is TaskSupportSchema {
  return typeof schema === "string" && (TASK_SUPPORT_SCHEMAS as readonly string[]).includes(schema);
}

export const TASK_FAMILIES = ["word_problem", "sentence", "tense"] as const;
export type TaskFamily = (typeof TASK_FAMILIES)[number];

export const FAMILY_FOR_SCHEMA: Readonly<Record<TaskSupportSchema, TaskFamily>> = {
  "NOVA-WP@v1": "word_problem",
  "LANG-SENT@v1": "sentence",
  "LANG-TENSE@v1": "tense",
};

/* ------------------------------ Task demand ----------------------------- */

/**
 * What a task actually elicits. Coverage and evidence keep every row
 * distinct:
 *   - access_support: an access layer only (read-aloud, AAC, switch); not a
 *     claim about any construct.
 *   - recognition: select the right form or meaning from given options.
 *   - reconstruction: rebuild a supplied model (ordered words, copied model).
 *   - cued_formulation: produce with a frame, connector, word bank or other
 *     partial cue (sentence combining with a given connector lives here).
 *   - independent_generation: produce with no answer supplied.
 *   - transfer: independent generation in a context not seen as a model or
 *     worked example.
 *   - unscored_expression: communication, feelings or reflection; never
 *     right or wrong.
 */
export const TASK_DEMANDS = [
  "access_support",
  "recognition",
  "reconstruction",
  "cued_formulation",
  "independent_generation",
  "transfer",
  "unscored_expression",
] as const;
export type TaskDemand = (typeof TASK_DEMANDS)[number];

/** The claim ladder (weakest → strongest). access/unscored rows are outside it. */
export const DEMAND_LADDER = [
  "recognition",
  "reconstruction",
  "cued_formulation",
  "independent_generation",
  "transfer",
] as const satisfies readonly TaskDemand[];
export type LadderDemand = (typeof DEMAND_LADDER)[number];

export function demandRank(demand: TaskDemand): number {
  return (DEMAND_LADDER as readonly string[]).indexOf(demand);
}

/** The weaker of two demands on the ladder (non-ladder demands win as-is). */
export function weakerDemand(a: TaskDemand, b: TaskDemand): TaskDemand {
  const ra = demandRank(a);
  const rb = demandRank(b);
  if (ra < 0) return a;
  if (rb < 0) return b;
  return ra <= rb ? a : b;
}

/* --------------------------- Construct roles ---------------------------- */

/**
 * - target: the construct the task is taught/assessed for.
 * - bridge: a prerequisite the plan works on the way to the target; never
 *   credits the target.
 * - companion: a secondary construct the rubric explicitly also measures
 *   (e.g. agreement in a math explanation). Companion results never change
 *   the target verdict.
 */
export const CONSTRUCT_ROLES = ["target", "bridge", "companion"] as const;
export type ConstructRole = (typeof CONSTRUCT_ROLES)[number];

/* ------------------------------- Dimensions ----------------------------- */

export const WORD_PROBLEM_DIMENSIONS = [
  "question",
  "quantities",
  "relationship",
  "strategy",
  "calculation",
  "interpretation",
] as const;
export type WordProblemDimension = (typeof WORD_PROBLEM_DIMENSIONS)[number];

export const LANGUAGE_DIMENSIONS = [
  "meaning",
  "completeness",
  "agreement",
  "morphology",
  "connective",
  "punctuation",
  "spelling",
  "time_meaning",
  "verb_form",
  "consistency",
] as const;
export type LanguageDimension = (typeof LANGUAGE_DIMENSIONS)[number];

/** Dimensions whose evidence rests on the exact inflected form the learner produced. */
export const FORM_SENSITIVE_DIMENSIONS = [
  "agreement",
  "morphology",
  "verb_form",
  "spelling",
  "punctuation",
] as const satisfies readonly LanguageDimension[];

export const EVIDENCE_DIMENSIONS = [...WORD_PROBLEM_DIMENSIONS, ...LANGUAGE_DIMENSIONS] as const;
export type EvidenceDimension = (typeof EVIDENCE_DIMENSIONS)[number];

export function isEvidenceDimension(value: unknown): value is EvidenceDimension {
  return typeof value === "string" && (EVIDENCE_DIMENSIONS as readonly string[]).includes(value);
}

/**
 * - demonstrated / not_demonstrated: a qualified scorer reached a verdict.
 * - uncertain: the response was received but no qualified verdict exists
 *   (outside the rubric, recognition may have normalised the form, scorer
 *   unavailable). Routed to review or clarification, never marked wrong.
 * - not_assessed: the task did not elicit this dimension (e.g. a
 *   solve-only answer says nothing about the relationship model).
 */
export const DIMENSION_STATUSES = ["demonstrated", "not_demonstrated", "uncertain", "not_assessed"] as const;
export type DimensionStatus = (typeof DIMENSION_STATUSES)[number];

/* ------------------------------ Assistance ------------------------------ */

/**
 * What help was actually served, classified by the SERVER from the
 * authored support definition (the client never sends a classification):
 *   - accommodation: access only (read-aloud, repeat, symbol labels, a
 *     reviewed meaning-preserving presentation). Independence preserved.
 *   - strategy_prompt: a general strategy ("What is the question asking?",
 *     "Draw it first"). Affected dimensions become supported.
 *   - linguistic_cue: a cue that supplies part of the language target
 *     (the connector, "use the past of *go*"). Affected dimensions become
 *     supported and their claim is capped at cued formulation.
 *   - partial_model: part of the structure is given (a frame, a labelled
 *     bar, the first step). Supported; capped at cued formulation.
 *   - complete_model: the whole model sentence or worked solution was shown.
 *     Guided; capped at reconstruction; the item is exposed.
 *   - answer_reveal: the answer itself. Guided; never counts toward mastery.
 */
export const ASSISTANCE_KINDS = [
  "accommodation",
  "strategy_prompt",
  "linguistic_cue",
  "partial_model",
  "complete_model",
  "answer_reveal",
] as const;
export type AssistanceKind = (typeof ASSISTANCE_KINDS)[number];

/** Learner-facing control categories a client may render as buttons. */
export const SUPPORT_CATEGORIES = [
  "read_aloud",
  "repeat",
  "vocabulary",
  "what_is_it_asking",
  "plain_language",
  "show_a_model",
  "sentence_frame",
  "word_bank",
  "verb_hint",
  "first_step",
  "worked_solution",
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

/* ------------------------- Task language demands ------------------------ */

/** Language a task makes the learner process, independent of the subject construct. */
export const LANGUAGE_DEMANDS = [
  "vocabulary",
  "comparative",
  "spatial",
  "temporal",
  "reference",
  "negation",
  "condition",
  "causal",
  "quantity",
  "constraint",
  "sentence_structure",
  "multi_step",
] as const;
export type LanguageDemand = (typeof LANGUAGE_DEMANDS)[number];

/* ---------------------------- Response methods -------------------------- */

/**
 * How the response was composed. This is NOT the input device (tap,
 * switch, partner, eye-gaze stay on the answer's `inputMode` and never
 * change scoring). `tokens` covers chips and AAC symbols drawn from the
 * item's token bank; `dictation` and `handwriting` carry recognition
 * metadata because the recognised text may not be what the learner made.
 */
export const COMPOSITION_METHODS = ["choice", "tokens", "aac", "text", "dictation", "handwriting"] as const;
export type CompositionMethod = (typeof COMPOSITION_METHODS)[number];

/* ------------------------------ Word problems --------------------------- */

/** Workspace stages, in canonical order. A learner never has to visit all of them. */
export const WORD_PROBLEM_STAGES = ["understand", "facts", "represent", "strategy", "solve", "check"] as const;
export type WordProblemStage = (typeof WORD_PROBLEM_STAGES)[number];

/** The dimension each stage evidences. */
export const STAGE_DIMENSION: Readonly<Record<WordProblemStage, WordProblemDimension>> = {
  understand: "question",
  facts: "quantities",
  represent: "relationship",
  strategy: "strategy",
  solve: "calculation",
  check: "interpretation",
};

/** Learner-facing stage groups ("Understand / Show it / Solve / Check"). */
export const WORD_PROBLEM_STAGE_GROUPS = {
  understand: ["understand", "facts"],
  show_it: ["represent", "strategy"],
  solve: ["solve"],
  check: ["check"],
} as const satisfies Record<string, readonly WordProblemStage[]>;

export const WORD_PROBLEM_REPRESENTATIONS = ["equation", "bar_model", "number_line", "table", "objects"] as const;
export type WordProblemRepresentation = (typeof WORD_PROBLEM_REPRESENTATIONS)[number];

/**
 * Problem structures with reviewed-content support in this contract.
 * Anything outside this list is an explicit gap (`UNSUPPORTED_WORD_PROBLEM_STRUCTURES`).
 */
export const WORD_PROBLEM_STRUCTURES = [
  "add_change",
  "add_combine",
  "add_compare",
  "equal_groups",
  "mult_compare",
  "multi_step",
  "rate",
  "measurement",
] as const;
export type WordProblemStructure = (typeof WORD_PROBLEM_STRUCTURES)[number];

export const UNSUPPORTED_WORD_PROBLEM_STRUCTURES = [
  "fraction_operations",
  "ratio_proportion",
  "percent",
  "algebraic_systems",
] as const;

/** The unknown's position; varied unknown positions are an authoring requirement. */
export const WORD_PROBLEM_UNKNOWNS = [
  "result",
  "change",
  "start",
  "difference",
  "larger",
  "smaller",
  "whole",
  "part",
  "product",
  "group_size",
  "group_count",
  "none",
] as const;
export type WordProblemUnknown = (typeof WORD_PROBLEM_UNKNOWNS)[number];

/** Why a problem cannot be solved as written (the rubric's "not enough information"). */
export const UNRESOLVED_REASONS = ["missing_quantity", "ambiguous_referent", "incompatible_units"] as const;
export type UnresolvedReason = (typeof UNRESOLVED_REASONS)[number];

/* ------------------------------ Tense / time ---------------------------- */

export const TIME_REFERENCES = ["past", "present", "future", "general_truth"] as const;
export type TimeReference = (typeof TIME_REFERENCES)[number];

export const ASPECTS = ["simple", "progressive", "perfect", "imperfective", "perfective"] as const;
export type Aspect = (typeof ASPECTS)[number];

/** Where an item sits in the tense teaching cycle. */
export const TENSE_TEACHING_PHASES = ["meaning", "model", "contrast", "guided", "produce", "revise", "transfer"] as const;
export type TenseTeachingPhase = (typeof TENSE_TEACHING_PHASES)[number];

/** Sentence-construction progression (picture/idea → … → independent sentence). */
export const SENTENCE_PROGRESSION = [
  "idea",
  "parts",
  "clause",
  "expand",
  "combine",
  "revise",
  "generate",
] as const;
export type SentenceProgressionStep = (typeof SENTENCE_PROGRESSION)[number];

/* --------------------------- Capability states -------------------------- */

/**
 * Factual availability of a capability for one subject × family × grade
 * band × language × method combination:
 *   - usable: approved reviewed content, a qualified scorer, an approved
 *     method and the binding flag are all in place.
 *   - practice_only: content exists but is not approved; responses are
 *     recorded without scored claims.
 *   - awaiting_reviewed_content: no content at this scope.
 *   - unavailable_language / unavailable_method: outside the reviewed scope.
 *   - not_applicable: the support does not fit this subject's task.
 */
export const TASK_SUPPORT_CAPABILITY_STATES = [
  "usable",
  "practice_only",
  "awaiting_reviewed_content",
  "unavailable_language",
  "unavailable_method",
  "not_applicable",
] as const;
export type TaskSupportCapabilityState = (typeof TASK_SUPPORT_CAPABILITY_STATES)[number];

/* ------------------------------ Error codes ----------------------------- */

/** Closed semantic error codes the task-support routes answer with. */
export const TASK_SUPPORT_ERROR_CODES = [
  "invalid_task_response",
  "invalid_task_support_request",
  "invalid_task_draft",
  "content_unavailable",
  "domain_schema_mismatch",
  "task_binding_required",
  "stale_task_binding",
  "stale_cursor",
  "plan_version_conflict",
  "draft_conflict",
  "draft_too_large",
  "support_unknown",
  "support_not_permitted",
  "response_method_not_permitted",
  "presentation_not_approved",
  "not_a_task_support_step",
  "lesson_completed",
] as const;
export type TaskSupportErrorCode = (typeof TASK_SUPPORT_ERROR_CODES)[number];

/** Closed reason codes a dimension result can carry. */
export const DIMENSION_REASON_CODES = [
  "assistance_strategy_prompt",
  "assistance_linguistic_cue",
  "assistance_partial_model",
  "assistance_complete_model",
  "assistance_answer_reveal",
  "answer_exposed",
  "model_copied",
  "not_elicited",
  "outside_rubric",
  "recognition_may_normalize_form",
  "recognition_unconfirmed",
  "scorer_unavailable",
  "not_targeted",
  "bridge_role",
  "companion_role",
  "item_not_approved",
] as const;
export type DimensionReasonCode = (typeof DIMENSION_REASON_CODES)[number];
