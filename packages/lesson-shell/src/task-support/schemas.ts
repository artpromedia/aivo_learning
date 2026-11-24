/**
 * task-support@v1 wire and storage schemas.
 *
 * Three groups, kept apart on purpose:
 *
 *   1. CLIENT payloads (`*PayloadSchema`): what `step.domainTask.payload`
 *      carries for NOVA-WP@v1 / LANG-SENT@v1 / LANG-TENSE@v1. Strict: an
 *      unknown key fails, so an answer key smuggled into a payload is an
 *      authoring error, not a silent leak. Stimulus, approved presentations
 *      and support DESCRIPTORS only (a support's content is served on
 *      request by the server, which classifies and records it).
 *   2. CLIENT responses (`*ResponseSchema`): `answer.domainResponse.value`.
 *      Strict: a client cannot send its own independence, correctness,
 *      assistance class or demand.
 *   3. SERVER-HELD keys (`*KeySchema`): `domain_items.answer_key`. Accepted
 *      forms, rubrics, feedback copy, support content and the educator
 *      examples the authoring validator runs. Never serialized to a client.
 */
import { z } from "zod";
import { learnerWorkBindingSchema, learnerWorkSchema, type LearnerWork, type LearnerWorkLink } from "../learner-work.js";
import { studioDraftSchema } from "../studio-response.js";
import {
  ASPECTS,
  ASSISTANCE_KINDS,
  COMPOSITION_METHODS,
  CONSTRUCT_ROLES,
  DIMENSION_REASON_CODES,
  DIMENSION_STATUSES,
  EVIDENCE_DIMENSIONS,
  LANGUAGE_DEMANDS,
  LANGUAGE_DIMENSIONS,
  SENTENCE_PROGRESSION,
  SUPPORT_CATEGORIES,
  TASK_DEMANDS,
  TASK_SUPPORT_CONTRACT_VERSION,
  TENSE_TEACHING_PHASES,
  TIME_REFERENCES,
  UNRESOLVED_REASONS,
  WORD_PROBLEM_REPRESENTATIONS,
  WORD_PROBLEM_STAGES,
  WORD_PROBLEM_STRUCTURES,
  WORD_PROBLEM_UNKNOWNS,
} from "./vocabulary.js";

const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_.-]+$/);
const shortText = z.string().min(1).max(400);
const languageTag = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);

/* ------------------------------ Shared parts ---------------------------- */

/** A phrase-level piece of the ORIGINAL text, addressable by id. Never re-worded. */
export const sourceSegmentSchema = z.object({ id, text: shortText }).strict();
export type SourceSegment = z.infer<typeof sourceSegmentSchema>;

export const labelledOptionSchema = z.object({ id, text: shortText }).strict();
export type LabelledOption = z.infer<typeof labelledOptionSchema>;

/** A support control the client may render; its content and class are server-held. */
export const supportDescriptorSchema = z
  .object({ id, category: z.enum(SUPPORT_CATEGORIES), label: shortText })
  .strict();
export type SupportDescriptor = z.infer<typeof supportDescriptorSchema>;

/** Instruction / target / response language for the task (UI locale is never part of it). */
export const taskLanguageSchema = z
  .object({
    instruction: languageTag,
    /** Null when language is an access layer (math, science…), not a target. */
    target: languageTag.nullable(),
    response: languageTag,
  })
  .strict();
export type TaskLanguage = z.infer<typeof taskLanguageSchema>;

/** Identity every task-support payload carries. */
const payloadHeader = {
  contractVersion: z.literal(TASK_SUPPORT_CONTRACT_VERSION),
  /** Canonical subject ids this item serves (each must teach the family in its policy row). */
  subjects: z.array(z.string().min(1).max(40)).min(1).max(4),
  /** The demand this item claims to elicit; evidence can only be weaker. */
  demand: z.enum(TASK_DEMANDS),
  gradeBand: z.string().min(1).max(8),
  language: taskLanguageSchema,
  languageDemands: z.array(z.enum(LANGUAGE_DEMANDS)).max(LANGUAGE_DEMANDS.length).default([]),
  supports: z.array(supportDescriptorSchema).max(12).default([]),
  /** Composition methods this item can evidence its construct through. */
  responseMethods: z.array(z.enum(COMPOSITION_METHODS)).min(1),
  /** Whether read-aloud of the stimulus is permitted (it is access, not help, when it is). */
  readAloud: z.enum(["permitted", "not_permitted"]),
  /** Presentation is age-neutral (usable by an older learner on foundational work). */
  ageNeutral: z.boolean().default(true),
};

/* ------------------------------- NOVA-WP@v1 ----------------------------- */

export const presentationSchema = z
  .object({
    id,
    /** `original` is always present and is the text the problem was authored in. */
    kind: z.enum(["original", "segmented", "plain_language", "read_aloud_script"]),
    text: z.string().min(1).max(1200),
  })
  .strict();
export type Presentation = z.infer<typeof presentationSchema>;

export const wordProblemPayloadSchema = z
  .object({
    ...payloadHeader,
    family: z.literal("word_problem"),
    problem: z.object({ text: z.string().min(1).max(1200), segments: z.array(sourceSegmentSchema).min(1).max(24) }).strict(),
    /** Reviewed, meaning-preserving presentations (always includes `original`). */
    presentations: z.array(presentationSchema).min(1).max(6),
    /** Workspace stages offered, canonical order; the learner may skip any of them. */
    stages: z.array(z.enum(WORD_PROBLEM_STAGES)).min(1),
    questionChoices: z.array(labelledOptionSchema).max(6).optional(),
    strategyChoices: z.array(labelledOptionSchema).max(6).optional(),
    checkChoices: z.array(labelledOptionSchema).max(6).optional(),
    representations: z.array(z.enum(WORD_PROBLEM_REPRESENTATIONS)).min(1),
    units: z.array(z.string().min(1).max(32)).max(8).optional(),
    /** The rubric accepts "not enough information" as an answer for this item. */
    allowNotEnoughInfo: z.boolean(),
  })
  .strict();
export type WordProblemPayload = z.infer<typeof wordProblemPayloadSchema>;

const barModelSchema = z.union([
  z.object({ kind: z.literal("part_whole"), whole: z.number().finite().nullable(), parts: z.array(z.number().finite().nullable()).min(2).max(6) }).strict(),
  z.object({ kind: z.literal("compare"), larger: z.number().finite().nullable(), smaller: z.number().finite().nullable(), difference: z.number().finite().nullable() }).strict(),
  z.object({ kind: z.literal("equal_groups"), groups: z.number().finite().nullable(), perGroup: z.number().finite().nullable(), total: z.number().finite().nullable() }).strict(),
]);
export type BarModel = z.infer<typeof barModelSchema>;

export const wordProblemResponseSchema = z
  .object({
    method: z.enum(COMPOSITION_METHODS).default("choice"),
    presentationId: id.default("original"),
    understand: z.object({ choiceId: id.optional(), segmentIds: z.array(id).max(24).optional() }).strict().optional(),
    facts: z
      .object({
        quantities: z.array(z.object({ segmentId: id, value: z.number().finite(), unit: z.string().max(32).nullable().optional() }).strict()).max(12).optional(),
        irrelevantSegmentIds: z.array(id).max(24).optional(),
        missingInfo: z.boolean().optional(),
      })
      .strict()
      .optional(),
    represent: z
      .object({
        kind: z.enum(WORD_PROBLEM_REPRESENTATIONS),
        /** One equation per step for multi-step work ("3 x 4 = 12", "12 - 5 = ?"). */
        equations: z.array(z.string().min(1).max(80)).max(4).optional(),
        bar: barModelSchema.optional(),
      })
      .strict()
      .optional(),
    strategy: z.object({ choiceId: id }).strict().optional(),
    solve: z
      .object({
        value: z.number().finite().nullable().optional(),
        unit: z.string().max(32).nullable().optional(),
        notEnoughInfo: z.boolean().optional(),
      })
      .strict()
      .optional(),
    check: z
      .object({
        choiceId: id.optional(),
        /** Optional explanation; scored only when the item's rubric targets language. */
        explanation: z.object({ text: z.string().min(1).max(600) }).strict().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type WordProblemResponse = z.infer<typeof wordProblemResponseSchema>;

/* --------------------------- LANG-SENT / TENSE -------------------------- */

const tokenSchema = z.object({ id, text: z.string().min(1).max(40), symbol: z.string().max(64).optional() }).strict();
export type SentenceToken = z.infer<typeof tokenSchema>;

const frameSchema = z
  .object({
    parts: z
      .array(
        z.union([
          z.object({ kind: z.literal("text"), text: shortText }).strict(),
          z.object({ kind: z.literal("slot"), id, guide: z.enum(["who", "action", "detail", "when", "where", "connector", "verb"]).optional() }).strict(),
        ]),
      )
      .min(1)
      .max(12),
  })
  .strict();

const stimulusSchema = z
  .object({
    kind: z.enum(["picture", "idea", "event", "clauses", "draft", "scenario"]),
    text: z.string().max(600).optional(),
    imageRef: z.string().max(200).optional(),
    /** Required with an image: the accessible description (never the answer sentence). */
    alt: z.string().max(400).optional(),
  })
  .strict();

const languageTaskPayloadBase = {
  ...payloadHeader,
  prompt: shortText,
  stimulus: stimulusSchema,
  /**
   * An instructional model DELIBERATELY shown. Its presence caps the claim
   * (validator: reconstruction when it is an accepted answer, cued
   * formulation otherwise). A hidden assessment answer never lives here.
   */
  model: z.object({ text: shortText, shownAs: z.literal("instructional_model") }).strict().optional(),
  /** Chip/AAC bank; every chip has its own instance id, repeats allowed. */
  tokens: z.array(tokenSchema).max(40).optional(),
  frame: frameSchema.optional(),
  clauses: z.array(labelledOptionSchema).max(4).optional(),
  connectives: z.array(labelledOptionSchema).max(6).optional(),
  choices: z.array(labelledOptionSchema).max(6).optional(),
  /** Clause-part guides offered (only when the item's pattern supports them). */
  guides: z.array(z.enum(["who", "action", "detail", "when", "where"])).max(5).optional(),
};

export const sentencePayloadSchema = z
  .object({
    ...languageTaskPayloadBase,
    family: z.literal("sentence"),
    progression: z.enum(SENTENCE_PROGRESSION),
  })
  .strict();
export type SentencePayload = z.infer<typeof sentencePayloadSchema>;

export const tensePayloadSchema = z
  .object({
    ...languageTaskPayloadBase,
    family: z.literal("tense"),
    phase: z.enum(TENSE_TEACHING_PHASES),
    /** The taught target, in the target language's own reviewed terms. */
    target: z.object({ feature: id, label: shortText, reference: z.enum(TIME_REFERENCES), aspect: z.enum(ASPECTS).optional() }).strict(),
    time: z
      .object({
        cue: z.string().max(120).optional(),
        /** Optional representation; never a scoring rule. */
        timeline: z.array(z.object({ id, label: shortText, when: z.enum(TIME_REFERENCES) }).strict()).max(6).optional(),
      })
      .strict(),
  })
  .strict();
export type TensePayload = z.infer<typeof tensePayloadSchema>;

export const languageTaskResponseSchema = z
  .object({
    method: z.enum(COMPOSITION_METHODS),
    /** Chip/AAC instance ids in learner order (repeats of the same TEXT are distinct ids). */
    tokens: z.array(id).max(60).optional(),
    text: z.string().max(600).optional(),
    choiceId: id.optional(),
    connectiveId: id.optional(),
    /** Frame slot fills, keyed by slot id. */
    slots: z.record(id, z.string().max(120)).optional(),
    /** Dictation / handwriting: did the learner confirm the recognised text? */
    recognition: z.object({ confirmedByLearner: z.boolean() }).strict().optional(),
  })
  .strict();
export type LanguageTaskResponse = z.infer<typeof languageTaskResponseSchema>;

/* ------------------------------- Server keys ---------------------------- */

const measureSchema = z.object({ dimension: z.enum(LANGUAGE_DIMENSIONS), role: z.enum(CONSTRUCT_ROLES) }).strict();

/**
 * Sentence rubric. Patterns are a small closed grammar over normalised
 * tokens (see `./rubric.ts`): literals, `(a|b)` alternatives (`_` joins a
 * multi-word alternative), `?` optional, `{any:0-3}` bounded free detail.
 * Valid alternatives, clause orders and contractions are authored as
 * patterns; nothing outside them is credited and nothing outside them is
 * marked wrong — it is `uncertain` and routed to review.
 */
export const sentenceRubricSchema = z
  .object({
    version: z.string().min(1).max(64),
    language: languageTag,
    measures: z.array(measureSchema).min(1),
    accepted: z.array(z.string().min(1).max(300)).default([]),
    errors: z
      .array(
        z
          .object({
            pattern: z.string().min(1).max(300),
            dimension: z.enum(LANGUAGE_DIMENSIONS),
            code: id,
            /** Dimensions this error leaves intact (e.g. "I goed…" keeps meaning). */
            preserves: z.array(z.enum(LANGUAGE_DIMENSIONS)).default([]),
          })
          .strict(),
      )
      .default([]),
    /** Reconstruction items: accepted token-TEXT orders. */
    reconstruction: z.object({ sequences: z.array(z.array(z.string().min(1)).min(1)).min(1) }).strict().optional(),
    /** Combining items: connector option ids that make a valid relationship. */
    connective: z.object({ acceptedIds: z.array(id).min(1) }).strict().optional(),
    /** Recognition items: keyed choice ids. */
    choice: z.object({ acceptedIds: z.array(id).min(1) }).strict().optional(),
    punctuation: z.object({ capital: z.boolean(), terminal: z.boolean() }).strict().optional(),
  })
  .strict();
export type SentenceRubric = z.infer<typeof sentenceRubricSchema>;

export const serverSupportSchema = z
  .object({
    id,
    category: z.enum(SUPPORT_CATEGORIES),
    assistanceKind: z.enum(ASSISTANCE_KINDS),
    /** Dimensions whose evidence this support touches; "all" for whole-task models. */
    affects: z.union([z.literal("all"), z.array(z.enum(EVIDENCE_DIMENSIONS)).min(1)]),
    content: z.string().min(1).max(800),
    /** For plain_language / read_aloud_script supports: the approved presentation served. */
    presentationId: id.optional(),
  })
  .strict();
export type ServerSupport = z.infer<typeof serverSupportSchema>;

/** An educator-authored example the validator runs through the real scorer. */
export const keyExampleSchema = z
  .object({
    label: z.string().min(1).max(120),
    response: z.unknown(),
    expect: z.record(z.enum(EVIDENCE_DIMENSIONS), z.enum(DIMENSION_STATUSES)),
  })
  .strict();
export type KeyExample = z.infer<typeof keyExampleSchema>;

const keyHeader = {
  contractVersion: z.literal(TASK_SUPPORT_CONTRACT_VERSION),
  /**
   * Objective alignment (standard / skill codes, adult-facing). An item is
   * bound into a lesson only when the lesson's own skill code matches, so it
   * never credits an objective it does not teach.
   */
  alignment: z.array(z.string().min(1).max(80)).default([]),
  supports: z.array(serverSupportSchema).max(12).default([]),
  /** Learner-facing component feedback, keyed by feedback code; served after submission only. */
  feedback: z.record(id, z.string().min(1).max(400)).default({}),
  examples: z.array(keyExampleSchema).min(2),
};

export const wordProblemKeySchema = z
  .object({
    ...keyHeader,
    family: z.literal("word_problem"),
    structure: z.enum(WORD_PROBLEM_STRUCTURES),
    unknown: z.enum(WORD_PROBLEM_UNKNOWNS),
    /** Roles of the measured dimensions (calculation is the usual target). */
    roles: z.record(z.enum(["question", "quantities", "relationship", "strategy", "calculation", "interpretation"]), z.enum(CONSTRUCT_ROLES)),
    question: z.object({ choiceIds: z.array(id).default([]), segmentIds: z.array(id).default([]) }).strict(),
    quantities: z.array(z.object({ segmentId: id, value: z.number().finite(), unit: z.string().max(32).nullable().default(null) }).strict()).default([]),
    irrelevantSegmentIds: z.array(id).default([]),
    unresolved: z.enum(UNRESOLVED_REASONS).nullable().default(null),
    /** Each alternative is the full list of step equations ("?" is the unknown). */
    relationship: z.object({ acceptedForms: z.array(z.array(z.string().min(1).max(80)).min(1)).default([]) }).strict(),
    bar: barModelSchema.optional(),
    /** Known wrong relationships → feedback code (keyword traps, reversed compare). */
    misconceptions: z.array(z.object({ form: z.array(z.string().min(1).max(80)).min(1), code: id }).strict()).default([]),
    strategy: z.object({ acceptedChoiceIds: z.array(id).min(1) }).strict().optional(),
    answer: z.union([
      z.object({ value: z.number().finite(), unit: z.string().max(32).nullable().default(null), tolerance: z.number().min(0).default(0) }).strict(),
      z.object({ notEnoughInfo: z.literal(true) }).strict(),
    ]),
    check: z.object({ acceptedChoiceIds: z.array(id).min(1) }).strict().optional(),
    /** Present only when the item explicitly targets the explanation's language. */
    explanation: sentenceRubricSchema.optional(),
    workedSolution: z.string().min(1).max(800),
    /** Reviewer attestations that each non-original presentation preserves meaning. */
    presentationReview: z.record(id, z.object({ meaningPreserved: z.literal(true), reviewedBy: z.string().nullable() }).strict()).default({}),
  })
  .strict();
export type WordProblemKey = z.infer<typeof wordProblemKeySchema>;

export const languageTaskKeySchema = z
  .object({
    ...keyHeader,
    family: z.enum(["sentence", "tense"]),
    rubric: sentenceRubricSchema,
    workedSolution: z.string().min(1).max(800),
  })
  .strict();
export type LanguageTaskKey = z.infer<typeof languageTaskKeySchema>;

/* ------------------------------ Wire records ---------------------------- */

/** The server's own record of one served support (assistance ledger entry). */
export const assistanceRecordSchema = z
  .object({
    requestId: z.string().min(1).max(128),
    supportId: id,
    category: z.enum(SUPPORT_CATEGORIES).nullable().default(null),
    kind: z.enum(ASSISTANCE_KINDS),
    affects: z.union([z.literal("all"), z.array(z.enum(EVIDENCE_DIMENSIONS))]),
    planVersion: z.number().int().min(0),
    at: z.string(),
    /** Ledger entries derived from older owners (hint ladder, adaptive exposure, co-learning). */
    source: z.enum(["task_support", "hint_ladder", "adaptive_exposure", "practice_classification"]).default("task_support"),
  })
  .strict();
export type AssistanceRecord = z.infer<typeof assistanceRecordSchema>;

export const dimensionResultSchema = z
  .object({
    dimension: z.enum(EVIDENCE_DIMENSIONS),
    role: z.enum(CONSTRUCT_ROLES),
    status: z.enum(DIMENSION_STATUSES),
    demand: z.enum(TASK_DEMANDS),
    independence: z.enum(["independent", "guided", "supported"]),
    countsTowardMastery: z.boolean(),
    reasonCodes: z.array(z.enum(DIMENSION_REASON_CODES)),
    feedbackCode: z.string().nullable(),
    accessConditions: z.array(z.string()),
  })
  .strict();
export type DimensionResult = z.infer<typeof dimensionResultSchema>;

/**
 * Attempt-level result: correct / incorrect are qualified verdicts on the
 * TARGET dimensions; needs_review = no qualified verdict (outside the rubric,
 * recognition uncertain); needs_clarification = not a knowledge attempt yet
 * (unconfirmed recognition, scorer unavailable); not_scored = practice only
 * (item not approved, or the target was not elicited).
 */
export const TASK_EVIDENCE_RESULTS = ["correct", "incorrect", "needs_clarification", "needs_review", "not_scored"] as const;
export type TaskEvidenceResult = (typeof TASK_EVIDENCE_RESULTS)[number];

/** Per-attempt evidence receipt (persisted on domain_item_responses, echoed on the verdict). */
export const taskEvidenceReceiptSchema = z
  .object({
    contractVersion: z.literal(TASK_SUPPORT_CONTRACT_VERSION),
    schema: z.string(),
    family: z.enum(["word_problem", "sentence", "tense"]),
    itemKey: z.string(),
    itemVersion: z.number().int(),
    scorer: z.object({ version: z.string(), qualified: z.boolean(), rubricVersion: z.string().nullable() }).strict(),
    declaredDemand: z.enum(TASK_DEMANDS),
    evidencedDemand: z.enum(TASK_DEMANDS),
    result: z.enum(TASK_EVIDENCE_RESULTS),
    sufficiency: z.enum(["sufficient", "provisional", "insufficient", "not_assessed"]),
    method: z.enum(COMPOSITION_METHODS),
    dimensions: z.array(dimensionResultSchema),
    assistance: z.array(z.object({ supportId: z.string(), kind: z.enum(ASSISTANCE_KINDS), source: z.string() }).strict()),
    nextStage: z.enum(WORD_PROBLEM_STAGES).nullable(),
    clarification: z.object({ reason: z.enum(["recognition_unconfirmed", "scorer_unavailable", "presentation_not_approved"]) }).strict().nullable(),
  })
  .strict();
export type TaskEvidenceReceipt = z.infer<typeof taskEvidenceReceiptSchema>;

/** What the answer request binds an attempt to (required for task-support schemas). */
export const taskBindingSchema = z
  .object({ itemKey: z.string().min(1).max(200), itemVersion: z.number().int().min(1), planVersion: z.number().int().min(0) })
  .strict();
export type TaskBinding = z.infer<typeof taskBindingSchema>;

/** POST /lesson-shell/:sessionId/task-support request. */
export const taskSupportRequestSchema = z
  .object({
    stepId: z.string().min(1),
    supportId: id,
    requestId: z.string().min(1).max(128),
    binding: taskBindingSchema,
  })
  .strict();
export type TaskSupportRequest = z.infer<typeof taskSupportRequestSchema>;

/**
 * PUT /lesson-shell/:sessionId/task-draft request. Drafts are never scored.
 *
 * learner-work/v1 extends it without changing what an existing client
 * sends: `binding` still takes the item binding (now also valid without an
 * item, for a step that has none), `draft` still takes the task-support
 * workspace state, and `work` optionally carries the learner's typed steps,
 * edits, placements, artifact references and confirmed source stimulus.
 */
export const TASK_DRAFT_MAX_BYTES = 16 * 1024;
export const taskDraftRequestSchema = z
  .object({
    stepId: z.string().min(1),
    binding: learnerWorkBindingSchema,
    /** Optimistic concurrency: the revision the client last saw (0 = none). */
    baseRevision: z.number().int().min(0),
    /** The current workspace stage the learner is on (word problems), else null. */
    stage: z.enum(WORD_PROBLEM_STAGES).nullable().default(null),
    draft: z.record(z.unknown()).default({}),
    /** learner-work/v1: the learner's work on this step. Absent = unchanged contract. */
    work: learnerWorkSchema.optional(),
    /**
     * aivo.studio-response.v1: a studio task's response saved as a draft
     * (`{ contract, taskId, version, response, inputMode? }`). The runtime
     * checks it against the step's served `studioTask`, maps it onto the
     * learner-work/v1 envelope and saves that as `work`. It takes the place
     * of `work`: a request carries one or the other.
     */
    studio: studioDraftSchema.optional(),
  })
  .strict();
export type TaskDraftRequest = z.infer<typeof taskDraftRequestSchema>;
/** What a client sends: defaults (`stage`, `draft`, the envelope's `disposition` and `stimulus`) may be left out. */
export type TaskDraftRequestInput = z.input<typeof taskDraftRequestSchema>;

/** Who confirmed an interpretation, stamped by the runtime at the save that confirmed it. */
export interface LearnerWorkConfirmation {
  by: "learner" | "adult";
  at: string;
  /** `sha256:<hex>` of the confirmed interpretation; a changed text is confirmed again. */
  digest: string;
}

export interface TaskDraftRecord {
  /** The banked item; null on a step that has none (learner-work/v1). */
  itemKey: string | null;
  itemVersion: number | null;
  planVersion: number;
  revision: number;
  stage: (typeof WORD_PROBLEM_STAGES)[number] | null;
  draft: Record<string, unknown>;
  savedAt: string;
  // ---- learner-work/v1. Every field below is absent on a record saved
  // before the contract existed; such a record restores and saves as before.
  /** The learner's work: structured values and artifact references, never media. */
  work?: LearnerWork;
  /** `sha256:<hex>` of the response (`canonicalLearnerWorkResponse`). */
  workDigest?: string;
  /** `sha256:<hex>` of the source stimulus, apart from the response; null when there is none. */
  stimulusDigest?: string | null;
  /** The runtime's digest of the served step: the item version of a step with no banked item. */
  stepDigest?: string;
  /** Confirmations by part id (and "stimulus"), stamped by the runtime. */
  confirmations?: Record<string, LearnerWorkConfirmation>;
  /** The latest submission of this step's work (a link, never content). */
  submission?: LearnerWorkLink & { at: string };
}

/** Durable per-step task-support ledger kept in shell state (`state.taskSupport`). */
export interface TaskSupportLedger {
  /** stepId → saved partial work. */
  drafts: Record<string, TaskDraftRecord>;
  /** stepId → supports the server served (classification is server-owned). */
  assistance: Record<string, AssistanceRecord[]>;
}

/** `step.domainTask.taskSupport`: client-visible binding facts set by the server. */
export const domainTaskSupportBindingSchema = z
  .object({
    contractVersion: z.literal(TASK_SUPPORT_CONTRACT_VERSION),
    capability: z.enum(["usable", "practice_only"]),
    /** Where the workspace should open (from this learner's prior dimension evidence); null = start. */
    entryStage: z.enum(WORD_PROBLEM_STAGES).nullable(),
    role: z.enum(CONSTRUCT_ROLES),
  })
  .strict();
export type DomainTaskSupportBinding = z.infer<typeof domainTaskSupportBindingSchema>;

export const TASK_SUPPORT_PAYLOAD_SCHEMAS = {
  "NOVA-WP@v1": wordProblemPayloadSchema,
  "LANG-SENT@v1": sentencePayloadSchema,
  "LANG-TENSE@v1": tensePayloadSchema,
} as const;

export const TASK_SUPPORT_RESPONSE_SCHEMAS = {
  "NOVA-WP@v1": wordProblemResponseSchema,
  "LANG-SENT@v1": languageTaskResponseSchema,
  "LANG-TENSE@v1": languageTaskResponseSchema,
} as const;

export const TASK_SUPPORT_KEY_SCHEMAS = {
  "NOVA-WP@v1": wordProblemKeySchema,
  "LANG-SENT@v1": languageTaskKeySchema,
  "LANG-TENSE@v1": languageTaskKeySchema,
} as const;

/**
 * Field names that only ever appear in SERVER-HELD keys. A deep scan of any
 * wire value for them (`taskSupportKeyPaths`) is the leak test every wire
 * exit runs; the strict payload schemas make the same smuggling an
 * authoring error.
 */
export const TASK_SUPPORT_SERVER_HELD_FIELDS = [
  "acceptedForms",
  "acceptedIds",
  "acceptedChoiceIds",
  "accepted",
  "errors",
  "misconceptions",
  "workedSolution",
  "rubric",
  "answer",
  "answerKey",
  "examples",
  "presentationReview",
  "irrelevantSegmentIds",
  "assistanceKind",
  "content",
] as const;

export function taskSupportKeyPaths(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => taskSupportKeyPaths(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const found: string[] = [];
  const record = value as Record<string, unknown>;
  const inTaskPayload = record.contractVersion === TASK_SUPPORT_CONTRACT_VERSION;
  for (const [k, v] of Object.entries(record)) {
    const at = path ? `${path}.${k}` : k;
    if (inTaskPayload && (TASK_SUPPORT_SERVER_HELD_FIELDS as readonly string[]).includes(k)) found.push(at);
    found.push(...taskSupportKeyPaths(v, at));
  }
  return found;
}
