/**
 * One attempt → one task-support evidence receipt.
 *
 * Validates the client response against the strict schema, runs the family
 * scorer with the SERVER-HELD key, applies the server's assistance ledger
 * per dimension and decides the attempt-level result:
 *
 *   word problems  correct when no target dimension is not demonstrated
 *                  and the primary dimension (calculation, or
 *                  interpretation for a "not enough information" item) is;
 *   language       correct when every target dimension the rubric
 *                  measures is demonstrated.
 *
 * Anything a qualified rubric could not decide is `needs_review`; an
 * unconfirmed recognition is `needs_clarification`; an item that has not
 * passed review is `not_scored` (practice only). None of those is wrong.
 */
import { deriveDimensionEvidence, evidencedDemandOf } from "./assistance.js";
import {
  type AssistanceRecord,
  type DimensionResult,
  type LanguageTaskKey,
  type SentencePayload,
  type TaskEvidenceReceipt,
  type TaskEvidenceResult,
  type TensePayload,
  type WordProblemKey,
  type WordProblemPayload,
  TASK_SUPPORT_KEY_SCHEMAS,
  TASK_SUPPORT_PAYLOAD_SCHEMAS,
  TASK_SUPPORT_RESPONSE_SCHEMAS,
} from "./schemas.js";
import { scoreLanguageTask, type RawDimensionVerdict } from "./sentence.js";
import {
  type CompositionMethod,
  type EvidenceDimension,
  EVIDENCE_DIMENSIONS,
  FAMILY_FOR_SCHEMA,
  TASK_SUPPORT_CONTRACT_VERSION,
  TASK_SUPPORT_SCORER_VERSION,
  type TaskDemand,
  type TaskSupportSchema,
  type WordProblemStage,
} from "./vocabulary.js";
import { nextWordProblemStage, scoreWordProblem } from "./word-problem.js";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";

/** Default learner-facing component feedback (reviewed items override per code). */
export const DEFAULT_COMPONENT_FEEDBACK: Readonly<Record<string, string>> = {
  "question.not_identified": "Let's find what the question is asking first.",
  "facts.missing_quantity": "Look again for the numbers we need.",
  "facts.used_irrelevant": "One of those facts doesn't help answer this question.",
  "facts.unit": "Check the units that go with each number.",
  "facts.not_in_problem": "Use only the facts the problem gives us.",
  "facts.relevant_marked_irrelevant": "One fact you set aside is one we need.",
  "facts.missing_quantity_unresolved": "Is anything missing that we would need?",
  "facts.nothing_missing": "We have everything we need for this one.",
  "relationship.not_matching": "Let's show how the amounts are related before we pick an operation.",
  "relationship.incomplete": "Good start. What happens next in the story?",
  "relationship.bar_model": "Let's check which bar is bigger and what part we don't know.",
  "strategy.not_fitting": "Think about which way of solving fits this story.",
  "solve.value": "Check your calculation one more time.",
  "solve.missing_quantity": "Is there enough information to find a number?",
  "solve.ambiguous_referent": "Who does that word point to? We need to know before we solve.",
  "solve.incompatible_units": "These amounts use different units. Can we compare them as they are?",
  "solve.enough_info": "We do have the facts we need for this one.",
  "check.unit": "Your number is right. Which unit goes with it?",
  "check.not_in_context": "What does your answer mean in the story?",
  "reconstruction.order": "Try the words in a different order so the sentence makes sense.",
  "choice.not_target_form": "Listen to the time words again and choose.",
  "connective.relationship": "Which joining word shows how these two ideas connect?",
  "punctuation.capital_or_end": "Check the start and the end of your sentence.",
};

export const COMPONENT_STRENGTH_FEEDBACK: Readonly<Partial<Record<EvidenceDimension, string>>> = {
  question: "You showed what we need to find.",
  quantities: "You picked out the facts that matter.",
  relationship: "You showed how the amounts are related.",
  strategy: "You chose a way of solving that fits.",
  calculation: "Your calculation is right.",
  interpretation: "You checked what your answer means in the story.",
  meaning: "Your sentence says what you meant.",
  completeness: "Your sentence is complete.",
  verb_form: "You used the right verb form.",
  time_meaning: "Your sentence shows when it happened.",
  connective: "Your joining word fits the two ideas.",
  agreement: "Your words agree with each other.",
};

export type TaskAttemptOutcome =
  | { kind: "invalid_response"; issues: string[] }
  | { kind: "method_not_permitted"; method: CompositionMethod; permitted: CompositionMethod[] }
  | { kind: "evaluated"; receipt: TaskEvidenceReceipt; feedback: string | null };

export interface TaskAttemptInput {
  schema: TaskSupportSchema;
  itemKey: string;
  itemVersion: number;
  /** The item row's learner payload and SERVER-HELD key (`domain_items.payload` / `answer_key`). */
  payload: unknown;
  key: unknown;
  /** Item is approved through review (only then are verdicts scored claims). */
  approved: boolean;
  response: unknown;
  /** The server's assistance ledger for this step (all sources merged). */
  assistance: readonly AssistanceRecord[];
  /**
   * K-T3: the answer locale (the served lesson's instruction language) and
   * the learner's response language. Absent or English: unchanged.
   */
  numeralLocale?: NumeralLocaleContext;
}

function dimensionOrder(d: EvidenceDimension): number {
  return (EVIDENCE_DIMENSIONS as readonly string[]).indexOf(d);
}

export function scoreTaskSupportAttempt(input: TaskAttemptInput): TaskAttemptOutcome {
  const family = FAMILY_FOR_SCHEMA[input.schema];
  const payloadParsed = TASK_SUPPORT_PAYLOAD_SCHEMAS[input.schema].safeParse(input.payload);
  const keyParsed = TASK_SUPPORT_KEY_SCHEMAS[input.schema].safeParse(input.key);
  const responseParsed = TASK_SUPPORT_RESPONSE_SCHEMAS[input.schema].safeParse(input.response);
  if (!responseParsed.success) {
    return { kind: "invalid_response", issues: responseParsed.error.issues.map((i) => `${i.path.join(".") || "value"}: ${i.message}`) };
  }
  const response = responseParsed.data;
  const method = response.method as CompositionMethod;

  const unavailable = (): TaskAttemptOutcome => ({
    kind: "evaluated",
    feedback: null,
    receipt: scorerUnavailableReceipt({ ...input, method, declaredDemand: payloadParsed.success ? payloadParsed.data.demand : null }),
  });
  // A stored item whose payload/key no longer parses is a content fault,
  // not a learner error: the work is kept and the learner can retry later.
  if (!payloadParsed.success || !keyParsed.success) return unavailable();
  const payload = payloadParsed.data;

  if (!payload.responseMethods.includes(method)) {
    return { kind: "method_not_permitted", method, permitted: [...payload.responseMethods] as CompositionMethod[] };
  }

  let verdicts: RawDimensionVerdict[];
  let qualified: boolean;
  let responseDemand: TaskDemand = payload.demand;
  let rubricVersion: string | null = null;
  let primary: EvidenceDimension | null = null;
  let clarification: TaskEvidenceReceipt["clarification"] = null;

  if (family === "word_problem") {
    const wp = response as import("./schemas.js").WordProblemResponse;
    const wpPayload = payload as WordProblemPayload;
    if (!wp.solve || (wp.solve.value == null && wp.solve.notEnoughInfo !== true)) {
      return { kind: "invalid_response", issues: ["solve: an answer (or 'not enough information') is required to submit"] };
    }
    if (!wpPayload.presentations.some((p) => p.id === wp.presentationId)) {
      clarification = { reason: "presentation_not_approved" };
    }
    const scored = scoreWordProblem(wpPayload, keyParsed.data as WordProblemKey, wp, input.numeralLocale);
    verdicts = scored.verdicts;
    qualified = scored.qualified;
    primary = scored.primary;
    rubricVersion = (keyParsed.data as WordProblemKey).explanation?.version ?? null;
  } else {
    const key = keyParsed.data as LanguageTaskKey;
    const outcome = scoreLanguageTask(payload as SentencePayload | TensePayload, key, response as import("./schemas.js").LanguageTaskResponse);
    rubricVersion = key.rubric.version;
    if (outcome.kind === "malformed") {
      if (outcome.reason === "response_method_not_permitted") {
        return { kind: "method_not_permitted", method, permitted: [...payload.responseMethods] as CompositionMethod[] };
      }
      return { kind: "invalid_response", issues: [outcome.reason] };
    }
    if (outcome.kind === "needs_clarification") {
      verdicts = [];
      qualified = false;
      clarification = { reason: outcome.reason };
    } else {
      verdicts = outcome.verdicts;
      qualified = outcome.qualified;
      responseDemand = outcome.demand;
    }
  }

  const dimensions: DimensionResult[] = verdicts
    .map((v) =>
      deriveDimensionEvidence({
        dimension: v.dimension,
        role: v.role,
        status: v.status,
        demand: responseDemand,
        assistance: input.assistance,
        reasonCodes: input.approved ? v.reasonCodes : [...v.reasonCodes, "item_not_approved"],
        feedbackCode: v.feedbackCode,
      }),
    )
    .map((d) => (input.approved ? d : { ...d, countsTowardMastery: false }))
    .sort((a, b) => dimensionOrder(a.dimension) - dimensionOrder(b.dimension));

  const targets = dimensions.filter((d) => d.role === "target");
  let result: TaskEvidenceResult;
  if (clarification?.reason === "recognition_unconfirmed") result = "needs_clarification";
  else if (clarification?.reason === "presentation_not_approved") result = "needs_review";
  else if (targets.some((d) => d.status === "not_demonstrated")) result = "incorrect";
  else if (family === "word_problem") {
    const p = dimensions.find((d) => d.dimension === primary);
    result = p?.status === "demonstrated" ? "correct" : "needs_review";
  } else if (targets.length > 0 && targets.every((d) => d.status === "demonstrated")) result = "correct";
  else if (targets.some((d) => d.status === "uncertain")) result = "needs_review";
  else result = "not_scored";
  if (!input.approved && (result === "correct" || result === "incorrect")) result = "not_scored";

  const nextStage: WordProblemStage | null =
    family === "word_problem" && result === "incorrect" ? nextWordProblemStage((payload as WordProblemPayload).stages, verdicts) : null;

  const scoredTargets = targets.filter((d) => d.status !== "not_assessed");
  const sufficiency: TaskEvidenceReceipt["sufficiency"] =
    result === "correct" || result === "incorrect"
      ? qualified && scoredTargets.every((d) => d.status !== "uncertain")
        ? "sufficient"
        : "provisional"
      : scoredTargets.length > 0
        ? "insufficient"
        : "not_assessed";

  const key = keyParsed.data as WordProblemKey | LanguageTaskKey;
  const firstMiss = targets.find((d) => d.status === "not_demonstrated" && d.feedbackCode);
  const firstStrength = dimensions.find((d) => d.status === "demonstrated" && d.role === "target" && COMPONENT_STRENGTH_FEEDBACK[d.dimension]);
  const lineFor = (code: string) => key.feedback[code] ?? DEFAULT_COMPONENT_FEEDBACK[code] ?? null;
  // A companion target (e.g. agreement in a math explanation) is practised
  // beside the subject verdict: its one focused suggestion rides along on a
  // correct answer, it never turns the answer wrong.
  const companionMiss = dimensions.find((d) => d.role === "companion" && d.status === "not_demonstrated" && d.feedbackCode);
  const feedback =
    result === "incorrect" && firstMiss?.feedbackCode
      ? lineFor(firstMiss.feedbackCode)
      : result === "correct"
        ? [firstStrength ? COMPONENT_STRENGTH_FEEDBACK[firstStrength.dimension] : null, companionMiss?.feedbackCode ? lineFor(companionMiss.feedbackCode) : null]
            .filter((x): x is string => Boolean(x))
            .join(" ") || null
        : null;

  return {
    kind: "evaluated",
    feedback,
    receipt: {
      contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
      schema: input.schema,
      family,
      itemKey: input.itemKey,
      itemVersion: input.itemVersion,
      scorer: { version: TASK_SUPPORT_SCORER_VERSION, qualified: qualified && input.approved, rubricVersion },
      declaredDemand: payload.demand,
      evidencedDemand: evidencedDemandOf(responseDemand, dimensions),
      result,
      sufficiency,
      method,
      dimensions,
      assistance: input.assistance.map((a) => ({ supportId: a.supportId, kind: a.kind, source: a.source })),
      nextStage,
      clarification,
    },
  };
}

/**
 * The receipt for an attempt the server could not evaluate (stored item or
 * key unreadable, scorer fault): the work is kept, nothing is claimed, and
 * the learner can retry later with a new attempt key.
 */
export function scorerUnavailableReceipt(input: {
  schema: TaskSupportSchema;
  itemKey: string;
  itemVersion: number;
  method: CompositionMethod;
  declaredDemand: TaskDemand | null;
  assistance: readonly AssistanceRecord[];
}): TaskEvidenceReceipt {
  const demand = input.declaredDemand ?? "unscored_expression";
  return {
    contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
    schema: input.schema,
    family: FAMILY_FOR_SCHEMA[input.schema],
    itemKey: input.itemKey,
    itemVersion: input.itemVersion,
    scorer: { version: TASK_SUPPORT_SCORER_VERSION, qualified: false, rubricVersion: null },
    declaredDemand: demand,
    evidencedDemand: demand,
    result: "needs_clarification",
    sufficiency: "not_assessed",
    method: input.method,
    dimensions: [],
    assistance: input.assistance.map((a) => ({ supportId: a.supportId, kind: a.kind, source: a.source })),
    nextStage: null,
    clarification: { reason: "scorer_unavailable" },
  };
}

/** The target rows of a receipt that may feed the existing mastery path. */
export function targetIndependence(receipt: TaskEvidenceReceipt): "independent" | "supported" | "guided" {
  const rank = { independent: 2, supported: 1, guided: 0 } as const;
  let worst: "independent" | "supported" | "guided" = "independent";
  for (const d of receipt.dimensions) {
    if (d.role !== "target" || d.status === "not_assessed") continue;
    if (rank[d.independence] < rank[worst]) worst = d.independence;
  }
  return worst;
}
