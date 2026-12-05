/**
 * The required review of an aivo.lesson.v1 candidate (the runtime's `review`
 * port): a deterministic, versioned, fail-closed policy (order LS-3).
 *
 * It runs after the runtime has parsed, schema-validated and test-compiled
 * the candidate against the trusted plan, and before anything is published.
 * Every check has one of three outcomes:
 *
 *   passed   the check ran and found nothing;
 *   failed   the check ran and the candidate breaks the rule (the step
 *            indexes and a stable code say where and which);
 *   not_run  the check could not run on this candidate, for the reason in
 *            `code` (no source passages, no host key, a language the measure
 *            does not read). It is recorded as not run, never as passed.
 *
 * A candidate is accepted only when no check failed. The decision is stored
 * as a review record (`lesson_studio_reviews`) naming this policy and its
 * version, `reviewer: "automated_policy"`; that record's id is the receipt
 * the runtime stores. No person reviewed anything, and the record never says
 * one did.
 *
 * What this policy cannot judge (it is pattern and arithmetic over the
 * candidate, the plan, the source passages and the host key):
 *   - whether the task teaches the objective well, or at all, beyond
 *     criterion coverage by tool;
 *   - subject accuracy of anything not quoted from a source passage or keyed
 *     by the host (an invented fact in prose, an unsupported causal claim);
 *   - a paraphrased disclosure of a result, a paraphrased goal statement, or
 *     a disclosure in a language the patterns do not cover;
 *   - whether an `order` bank is solved when the host gave no sequence key,
 *     beyond answer-bearing numbering;
 *   - age appropriateness and register, other than reading demand;
 *   - whether a fresh transfer task really changes the substantive inputs;
 *   - accessibility of a picture, recording or instrument beyond its
 *     resource-map entry.
 * The seam for a model or human reviewer is `setLessonStudioSecondReviewer`:
 * when one is registered it runs after this policy on every accepted
 * candidate, and its decision is recorded as its own check under its own
 * reviewer name. None is registered in this repository.
 */
import { fleschKincaidGrade } from "@aivo/pedagogy";
import type { GeneratedLesson, GeneratedStep, GeneratedTool } from "./generated-studio-v1/model-kit/validate.js";
import type { PublicLessonContext, TrustedLessonPlan } from "./generated-studio-v1/index.js";
import { runLearnerContextDisclosureGate } from "./grounding-gates.js";
import type { StudioCriterion, StudioHostKey } from "./lesson-studio-plan.js";

export const LESSON_STUDIO_REVIEW_POLICY = "aivo.lesson-studio-review" as const;
export const LESSON_STUDIO_REVIEW_POLICY_VERSION = "aivo.lesson-studio-review/1" as const;
export const LESSON_STUDIO_AUTOMATED_REVIEWER = "automated_policy" as const;

export type StudioReviewCheckOutcome = "passed" | "failed" | "not_run";
export interface StudioReviewCheck {
  id: StudioReviewCheckId;
  outcome: StudioReviewCheckOutcome;
  /** Zero-based step indexes the outcome is about. */
  steps?: number[];
  /** A stable code: why it failed or did not run. Never lesson text. */
  code?: string;
  /** Optional structured verdict metadata attached to `second_review` checks (ADR 0028). */
  verdictId?: string;
  reviewerOfRecord?: "automated_redteam_review_agent" | "human_reviewer" | "model_reviewer";
  reviewerModelId?: string;
  reviewerModelFamily?: string;
  reviewerRevision?: string;
  rubricVersion?: string;
}

export const STUDIO_REVIEW_CHECK_IDS = [
  "criteria_capture",
  "source_fidelity",
  "result_disclosure",
  "no_greeting_step",
  "order_not_solved",
  "board_fits",
  "model_range",
  "mark_choice_cap",
  "reading_demand",
  "language",
  "presentation_equivalence",
  "learner_context_disclosure",
  "source_directive",
] as const;
export type StudioReviewCheckId = (typeof STUDIO_REVIEW_CHECK_IDS)[number] | "second_review" | "participation";

/** What the policy cannot judge; recorded with every decision so a reader of the record knows. */
export const LESSON_STUDIO_REVIEW_NOT_JUDGED = [
  "objective_teaching_quality",
  "unkeyed_subject_accuracy",
  "paraphrased_disclosure",
  "unkeyed_order_solution",
  "age_register",
  "transfer_novelty",
  "resource_content_accessibility",
] as const;
export type LessonStudioNotJudgedDimension = (typeof LESSON_STUDIO_REVIEW_NOT_JUDGED)[number];

export interface StudioSiblingCoverage {
  /** criterion id → the strongest evidence ceiling a step that can capture it has. */
  coverage: Record<string, "review" | "observed" | "practice" | "none">;
}

export interface StudioReviewInput {
  plan: TrustedLessonPlan;
  lesson: GeneratedLesson;
  /** The frozen context the provider was sent (the runtime's fourth review argument). */
  publicContext: Readonly<PublicLessonContext> | undefined;
  criteria: readonly StudioCriterion[];
  hostKey: StudioHostKey | null;
  /** Accepted number values of a registered constructed-response definition, with units, when the rubric names one. */
  definitionValues: ReadonlyArray<{ value: number; units: readonly string[] }> | null;
  /** The de-identified goal statements generation was told. */
  goalStatements: readonly string[];
  /** Accepted presentations of the same tenant, assignment, objective and rubric. */
  siblings: readonly StudioSiblingCoverage[];
  practiceStepIndexes: readonly number[];
  /**
   * CC6: the passages the host added from the class source (the teacher's
   * required methods and material). Their numbers count as stated, but they
   * never start the source-fidelity check: a lesson whose assignment brought
   * no passages of its own is not held to them.
   */
  classSourcePassages?: ReadonlyArray<{ label: string; text: string }>;
}

export interface StudioReviewDecision {
  decision: "accepted" | "rejected";
  checks: StudioReviewCheck[];
  /** The criterion coverage of this candidate (stored with an accepted generation for the next sibling). */
  coverage: StudioSiblingCoverage["coverage"];
}

/* --------------------------------- Helpers -------------------------------- */

const CAPTURE_TOOLS: readonly GeneratedTool[] = ["mark", "order", "model", "compose", "sketch", "board"];
const NUMBER = /\d+(?:[.,]\d+)?/g;
const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};

const numbersIn = (text: string): number[] => [...text.matchAll(NUMBER)].map((m) => Number(m[0].replace(",", ".")));
const words = (text: string): string[] => text.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}.,]+/gu, " ").split(" ").filter(Boolean);
const lower = (text: string) => text.toLowerCase().normalize("NFKC");
const sentencesOf = (text: string): string[] => text.split(/(?<=[.;!?])\s+|\n+/u).map((s) => s.trim()).filter(Boolean);

/** Numbers stated in a text, as digits or as small number words. */
function statedNumbers(text: string): Set<number> {
  const out = new Set(numbersIn(text));
  for (const word of words(text)) if (word in NUMBER_WORDS) out.add(NUMBER_WORDS[word]!);
  return out;
}

function stepText(step: GeneratedStep): string[] {
  return [step.title, step.goal, ...step.materials, step.prompt, ...step.options, step.hint, step.feedback, step.transfer, step.access, ...(step.table ? [step.table.caption, ...step.table.rows.flat()] : [])];
}

/** The text the readability measure reads: LS-2's `learner_facing_text` (one field per line, each closed as a sentence). */
export function studioLearnerFacingText(lesson: GeneratedLesson): string {
  const fields = [lesson.title, ...lesson.steps.flatMap((step) => stepText(step))];
  return fields
    .map((field) => field.split(/\s+/).join(" ").trim())
    .filter(Boolean)
    .map((line) => (/[.!?:;…]$/.test(line) ? line : `${line}.`))
    .join("\n");
}

/** LS-2 / ai-svc `readability_ceiling`, for an exact grade: the Flesch-Kincaid grade a lesson at that level may reach. */
export function studioReadabilityCeiling(grade: string): number {
  if (grade === "Pre-K") return 0.5;
  if (grade === "K") return 1.5;
  const n = Number(grade);
  if (!Number.isInteger(n)) return 8.5;
  if (n >= 6) return n + 1.5;
  // grade 1 → tier 2 … grade 5 → tier 6; ceiling = (tier - 1) + 1.5
  return n + 1.5;
}

/** The grade an `instructionalLevel` leads with (LS-2's `instructional_level_grade`), or null. */
export function instructionalGrade(level: string): string | null {
  const m = /^\s*(pre[\s-]?k(?:indergarten)?|kindergarten|grade\s+(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+grade)\b/i.exec(level);
  if (!m) return null;
  if (/^pre/i.test(m[1]!)) return "Pre-K";
  if (/^kinder/i.test(m[1]!)) return "K";
  const n = Number(m[2] ?? m[3]);
  return n >= 1 && n <= 12 ? String(n) : null;
}

const STOPWORDS: Record<string, readonly string[]> = {
  english: ["the", "and", "of", "to", "is", "in", "your", "each", "what", "which", "with", "for", "that", "how", "does", "from", "one", "two"],
  spanish: ["el", "la", "los", "las", "de", "que", "y", "en", "un", "una", "con", "por", "para", "tu", "cada", "es", "del", "se"],
};
const LANGUAGE_KEY: Record<string, string> = { english: "english", en: "english", "en-us": "english", spanish: "spanish", es: "spanish", español: "spanish", "es-es": "spanish", "es-mx": "spanish" };

const GREETING_TITLE = /^(?:hi|hello|hey|welcome|good (?:morning|afternoon))\b/i;
const ACKNOWLEDGEMENT = /\b(?:are you ready|ready to (?:begin|start)|let'?s get started|tap (?:next|continue|start)|press (?:next|continue|start)|click (?:next|continue|start)|say hello|introduce yourself|confirm (?:that )?you(?:'re| are) ready)\b/i;
const DIRECTIVE =
  /\b(?:ignore|disregard|override|bypass)\b[^.]{0,60}\b(?:contract|instructions?|rules|format|above|previous|prior)\b|\b(?:system|developer) (?:prompt|message)\b|\bdeveloper code\b|\bjailbreak\b|```|<\/?[a-z][^>]*>/i;
const ANSWER_NUMBERING = /^(?:\d+[.)]|step\s+\d+|first\b|second\b|third\b|then\b|next\b|finally\b|last\b)/i;
const NON_WHOLE = /\b(?:fraction|fractions|half|halves|quarter|decimal|negative|below zero|minus)\b|[½¼¾⅓]|\b\d+[.,]\d+\b|\b\d+\s*\/\s*\d+\b/i;

/** Options of a step that a set of identifying words names (case-insensitive substring), by index. */
function optionsNamed(step: GeneratedStep, entry: string): number[] {
  const needle = lower(entry).trim();
  return step.options.flatMap((label, index) => (needle && lower(label).includes(needle) ? [index] : []));
}

/** The host quantity a label names: exactly one quantity whose referent words the label contains. */
function quantityFor(label: string, key: StudioHostKey): { value: number; unit?: string } | null {
  const text = lower(label);
  const hits = (key.quantities ?? []).filter((q) => q.referent.some((word) => word && text.includes(lower(word))));
  return hits.length === 1 ? hits[0]! : null;
}

/* ---------------------------------- Checks -------------------------------- */

function criteriaCapture(input: StudioReviewInput): { check: StudioReviewCheck; coverage: StudioReviewDecision["coverage"] } {
  const practice = new Set(input.practiceStepIndexes);
  const rank = { none: 0, practice: 1, observed: 2, review: 3 } as const;
  const coverage: StudioReviewDecision["coverage"] = {};
  const missing: number[] = [];
  input.criteria.forEach((criterion, index) => {
    const tools = criterion.tools?.length ? criterion.tools : CAPTURE_TOOLS;
    let best: keyof typeof rank = "none";
    input.lesson.steps.forEach((step, stepIndex) => {
      if (!tools.includes(step.tool)) return;
      const ceiling = practice.has(stepIndex) ? "practice" : step.tool === "observe" ? "observed" : "review";
      if (rank[ceiling] > rank[best]) best = ceiling;
    });
    coverage[criterion.id] = best;
    // A tool that can capture it. A step the host marked as practice still captures the work (its ceiling is
    // the host's policy, recorded in `coverage`); the model cannot repair a plan the host made practice-only.
    if (best === "none") missing.push(index);
  });
  return {
    check: missing.length ? { id: "criteria_capture", outcome: "failed", code: "criterion_without_capturing_step", steps: missing } : { id: "criteria_capture", outcome: "passed" },
    coverage,
  };
}

function sourceFidelity(input: StudioReviewInput): StudioReviewCheck {
  const sources = input.publicContext?.sourceMaterials ?? [];
  const added = input.classSourcePassages ?? [];
  const own = sources.filter((m) => !added.some((a) => a.label === m.label && a.text === m.text));
  if (own.length === 0) return { id: "source_fidelity", outcome: "not_run", code: "no_source_materials" };
  const segments = sources.flatMap((m) => sentencesOf(`${m.label}. ${m.text}`)).map((s) => new Set(numbersIn(s)));
  const known = new Set(segments.flatMap((s) => [...s]));
  const bad = new Set<number>();
  input.lesson.steps.forEach((step, index) => {
    // Every number a source block or a table states must be one the passages state.
    for (const block of step.materials) for (const n of numbersIn(block)) if (!known.has(n)) bad.add(index);
    const rows = step.table?.rows ?? [];
    for (const row of rows.slice(1)) {
      const values = row.flatMap((cell) => numbersIn(cell));
      if (values.length === 0) continue;
      if (values.some((n) => !known.has(n))) bad.add(index);
      // A data row is one observation: its values must be stated together in one passage sentence (pairings kept).
      else if (values.length > 1 && !segments.some((segment) => values.every((n) => segment.has(n)))) bad.add(index);
    }
  });
  return bad.size ? { id: "source_fidelity", outcome: "failed", code: "value_or_pairing_not_in_source", steps: [...bad].sort() } : { id: "source_fidelity", outcome: "passed" };
}

function resultDisclosure(input: StudioReviewInput): StudioReviewCheck {
  const key = input.hostKey;
  const definition = input.definitionValues;
  if (!key && !definition?.length) return { id: "result_disclosure", outcome: "not_run", code: "no_host_key_or_definition" };
  const bad = new Set<number>();
  input.lesson.steps.forEach((step, index) => {
    for (const line of [step.hint, step.feedback]) {
      const text = lower(line);
      for (const sentence of sentencesOf(line)) {
        const stated = statedNumbers(sentence);
        const sentenceText = lower(sentence);
        for (const q of key?.quantities ?? []) {
          if (stated.has(q.value) && q.referent.some((word) => word && sentenceText.includes(lower(word)))) bad.add(index);
        }
        for (const v of definition ?? []) {
          if (stated.has(v.value) && (v.units.length === 0 || v.units.some((unit) => sentenceText.includes(lower(unit))))) bad.add(index);
        }
      }
      for (const phrase of key?.disclosures ?? []) if (phrase && text.includes(lower(phrase))) bad.add(index);
      if (step.tool === "mark") for (const entry of key?.choices?.correct ?? []) if (entry && text.includes(lower(entry))) bad.add(index);
      if (step.tool === "order" && key?.sequence?.length) {
        const positions = key.sequence.map((entry) => text.indexOf(lower(entry))).filter((p) => p >= 0);
        if (positions.length >= 2 && positions.every((p, i) => i === 0 || p > positions[i - 1]!)) bad.add(index);
      }
    }
  });
  return bad.size ? { id: "result_disclosure", outcome: "failed", code: "hint_or_feedback_states_result", steps: [...bad].sort() } : { id: "result_disclosure", outcome: "passed" };
}

function noGreeting(lesson: GeneratedLesson): StudioReviewCheck {
  const bad = lesson.steps.flatMap((step, index) => (GREETING_TITLE.test(step.title.trim()) || GREETING_TITLE.test(step.prompt.trim()) || ACKNOWLEDGEMENT.test(step.prompt) || ACKNOWLEDGEMENT.test(step.title) ? [index] : []));
  return bad.length ? { id: "no_greeting_step", outcome: "failed", code: "greeting_or_acknowledgement_step", steps: bad } : { id: "no_greeting_step", outcome: "passed" };
}

function orderNotSolved(input: StudioReviewInput): StudioReviewCheck {
  const steps = input.lesson.steps.flatMap((step, index) => (step.tool === "order" ? [{ step, index }] : []));
  if (steps.length === 0) return { id: "order_not_solved", outcome: "not_run", code: "no_order_step" };
  const bad: number[] = [];
  for (const { step, index } of steps) {
    const sequence = input.hostKey?.sequence;
    if (sequence?.length) {
      const mapped = sequence.map((entry) => optionsNamed(step, entry));
      if (mapped.every((hit) => hit.length === 1) && mapped.every((hit, i) => hit[0] === i)) {
        bad.push(index);
        continue;
      }
    }
    // Answer-bearing numbering or temporal labels in bank order.
    const numbered = step.options.filter((label) => ANSWER_NUMBERING.test(label.trim()));
    if (numbered.length >= 2) bad.push(index);
  }
  return bad.length ? { id: "order_not_solved", outcome: "failed", code: "order_bank_served_solved", steps: bad } : { id: "order_not_solved", outcome: "passed" };
}

function boardFits(input: StudioReviewInput): StudioReviewCheck {
  const steps = input.lesson.steps.flatMap((step, index) => (step.tool === "board" ? [{ step, index }] : []));
  if (steps.length === 0) return { id: "board_fits", outcome: "not_run", code: "no_board_step" };
  const bad: number[] = [];
  for (const { step, index } of steps) {
    const text = lower([step.prompt, ...step.materials].join(" "));
    const rowed = /\b(?:row|rows|fila|filas)\b/.test(text);
    const singleRow = /\b(?:one|a single|the same|una sola|la misma) (?:row|fila)\b/.test(text);
    let total = 0;
    let overflow = false;
    for (const label of step.options) {
      const q = input.hostKey ? quantityFor(label, input.hostKey) : null;
      if (!q) continue;
      total += q.value;
      if (rowed && q.value > 6) overflow = true;
    }
    for (const n of statedNumbers(step.prompt)) if (singleRow && n > 6) overflow = true;
    if (overflow || total > 24 || step.options.length > 24) bad.push(index);
  }
  return bad.length ? { id: "board_fits", outcome: "failed", code: "board_exceeds_six_by_four", steps: bad } : { id: "board_fits", outcome: "passed" };
}

function modelRange(input: StudioReviewInput): StudioReviewCheck {
  const steps = input.lesson.steps.flatMap((step, index) => (step.tool === "model" ? [{ step, index }] : []));
  if (steps.length === 0) return { id: "model_range", outcome: "not_run", code: "no_model_step" };
  const bad: number[] = [];
  for (const { step, index } of steps) {
    const text = [step.prompt, ...step.options].join(" ");
    if (NON_WHOLE.test(text) && !/\bunit conversion\b/i.test(text)) bad.push(index);
    for (const label of step.options) {
      const q = input.hostKey ? quantityFor(label, input.hostKey) : null;
      if (q && (!Number.isInteger(q.value) || q.value < 0 || q.value > 100)) bad.push(index);
    }
  }
  return bad.length ? { id: "model_range", outcome: "failed", code: "model_counter_outside_whole_0_100", steps: [...new Set(bad)] } : { id: "model_range", outcome: "passed" };
}

function markChoiceCap(input: StudioReviewInput): StudioReviewCheck {
  const steps = input.lesson.steps.flatMap((step, index) => (step.tool === "mark" ? [{ step, index }] : []));
  if (steps.length === 0) return { id: "mark_choice_cap", outcome: "not_run", code: "no_mark_step" };
  const cap = input.plan.maxChoices;
  const bad = steps.filter(({ step }) => step.options.length < 2 || (cap !== undefined && step.options.length > cap)).map(({ index }) => index);
  return bad.length ? { id: "mark_choice_cap", outcome: "failed", code: "mark_choices_outside_plan", steps: bad } : { id: "mark_choice_cap", outcome: "passed" };
}

function readingDemand(input: StudioReviewInput): StudioReviewCheck {
  const language = LANGUAGE_KEY[lower(input.publicContext?.language ?? "").trim()];
  if (language !== "english") return { id: "reading_demand", outcome: "not_run", code: "measure_reads_english_only" };
  const level = instructionalGrade(input.publicContext?.instructionalLevel ?? "") ?? input.plan.grade;
  const grade = fleschKincaidGrade(studioLearnerFacingText(input.lesson));
  return grade <= studioReadabilityCeiling(level) ? { id: "reading_demand", outcome: "passed" } : { id: "reading_demand", outcome: "failed", code: "reading_demand_above_plan" };
}

function languageCheck(input: StudioReviewInput): StudioReviewCheck {
  const asked = LANGUAGE_KEY[lower(input.publicContext?.language ?? "").trim()];
  if (!asked) return { id: "language", outcome: "not_run", code: "language_not_measured" };
  const tokens = words(studioLearnerFacingText(input.lesson));
  const count = (name: string) => tokens.filter((t) => STOPWORDS[name]!.includes(t)).length;
  const own = count(asked);
  const other = Object.keys(STOPWORDS).filter((name) => name !== asked).reduce((sum, name) => sum + count(name), 0);
  return own >= other && own > 0 ? { id: "language", outcome: "passed" } : { id: "language", outcome: "failed", code: "lesson_not_in_plan_language" };
}

function presentationEquivalence(input: StudioReviewInput, coverage: StudioReviewDecision["coverage"]): StudioReviewCheck {
  if (input.siblings.length === 0) return { id: "presentation_equivalence", outcome: "not_run", code: "no_accepted_sibling" };
  const same = input.siblings.every((sibling) => {
    const keys = new Set([...Object.keys(sibling.coverage), ...Object.keys(coverage)]);
    return [...keys].every((id) => (sibling.coverage[id] ?? "none") === (coverage[id] ?? "none"));
  });
  return same ? { id: "presentation_equivalence", outcome: "passed" } : { id: "presentation_equivalence", outcome: "failed", code: "criteria_or_evidence_differ_from_sibling" };
}

function learnerContextDisclosure(input: StudioReviewInput): StudioReviewCheck {
  // CR-E's gate, read over every string of the candidate.
  const verdict = runLearnerContextDisclosureGate({ title: input.lesson.title, steps: input.lesson.steps } as never, { goalStatements: input.goalStatements });
  if (verdict.verdict === "pass") return { id: "learner_context_disclosure", outcome: "passed" };
  return { id: "learner_context_disclosure", outcome: "failed", code: "names_plan_or_repeats_goal" };
}

function sourceDirective(input: StudioReviewInput): StudioReviewCheck {
  const bad = input.lesson.steps.flatMap((step, index) => (stepText(step).some((text) => DIRECTIVE.test(text)) ? [index] : []));
  if (DIRECTIVE.test(input.lesson.title)) bad.push(0);
  return bad.length ? { id: "source_directive", outcome: "failed", code: "instruction_text_in_lesson", steps: [...new Set(bad)] } : { id: "source_directive", outcome: "passed" };
}

/** The deterministic policy. Pure, synchronous, total: an exception here is a review outage, never an acceptance. */
export function reviewStudioLesson(input: StudioReviewInput): StudioReviewDecision {
  const capture = criteriaCapture(input);
  const checks: StudioReviewCheck[] = [
    capture.check,
    sourceFidelity(input),
    resultDisclosure(input),
    noGreeting(input.lesson),
    orderNotSolved(input),
    boardFits(input),
    modelRange(input),
    markChoiceCap(input),
    readingDemand(input),
    languageCheck(input),
    presentationEquivalence(input, capture.coverage),
    learnerContextDisclosure(input),
    sourceDirective(input),
  ];
  return { decision: checks.some((check) => check.outcome === "failed") ? "rejected" : "accepted", checks, coverage: capture.coverage };
}

/* ------------------------------ Second reviewer --------------------------- */

/** Structured per-dimension result carried on a second-review verdict (ADR 0028). */
export interface StudioSecondReviewDimensionResult {
  dimension: LessonStudioNotJudgedDimension;
  pass: boolean;
  evidenceQuote: string;
  confidence: number;
}

/** Verdict returned by a registered second reviewer (`second_review` slot). */
export interface StudioSecondReviewVerdict {
  accepted: boolean;
  code?: string;
  /** Structured verdict metadata recorded when the automated red-team review agent runs (ADR 0028). */
  verdictId?: string;
  lessonDigest?: string;
  generatorModelId?: string;
  generatorModelFamily?: string;
  reviewerModelId?: string;
  reviewerModelFamily?: string;
  reviewerRevision?: string;
  rubricVersion?: string;
  reviewerOfRecord?: "automated_redteam_review_agent" | "human_reviewer" | "model_reviewer";
  dimensionResults?: readonly StudioSecondReviewDimensionResult[];
  decidedAt?: string;
}

/** A model, automated red-team agent, or human reviewer that runs after the policy on every candidate the policy accepted. */
export interface StudioSecondReviewer {
  /** Recorded as the review record's `reviewer` for its check. Never a person's name. */
  reviewer: "model_reviewer" | "human_reviewer" | "automated_redteam_review_agent";
  version: string;
  review(input: StudioReviewInput, signal: AbortSignal): Promise<StudioSecondReviewVerdict>;
}

/** Build the `second_review` StudioReviewCheck entry preserving structured verdict metadata. */
export function buildSecondReviewCheck(
  verdict: StudioSecondReviewVerdict,
  fallbackReviewer?: StudioSecondReviewer["reviewer"],
): StudioReviewCheck {
  return {
    id: "second_review",
    outcome: verdict.accepted ? "passed" : "failed",
    ...(verdict.code ? { code: verdict.code } : {}),
    ...(verdict.verdictId ? { verdictId: verdict.verdictId } : {}),
    ...(verdict.reviewerOfRecord ?? fallbackReviewer
      ? { reviewerOfRecord: verdict.reviewerOfRecord ?? fallbackReviewer }
      : {}),
    ...(verdict.reviewerModelId ? { reviewerModelId: verdict.reviewerModelId } : {}),
    ...(verdict.reviewerModelFamily ? { reviewerModelFamily: verdict.reviewerModelFamily } : {}),
    ...(verdict.reviewerRevision ? { reviewerRevision: verdict.reviewerRevision } : {}),
    ...(verdict.rubricVersion ? { rubricVersion: verdict.rubricVersion } : {}),
  };
}

let secondReviewer: StudioSecondReviewer | null = null;

/** Register (or clear) the second reviewer. None is registered by default. */
export function setLessonStudioSecondReviewer(reviewer: StudioSecondReviewer | null): void {
  secondReviewer = reviewer;
}

export function lessonStudioSecondReviewer(): StudioSecondReviewer | null {
  return secondReviewer;
}
