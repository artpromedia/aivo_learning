/**
 * NOVA-WP@v1 scorer: model the situation, not the keywords.
 *
 * Each stage the learner actually worked is scored on its own dimension:
 * question (what is asked), quantities (relevant facts, distractors,
 * missing data), relationship (equation / bar model), strategy,
 * calculation and interpretation (units, context, "not enough
 * information"). A stage the learner skipped is `not_assessed`; nothing is
 * inferred from the final number. Representations without a deterministic
 * rubric (number line, table, objects) are `uncertain`, never wrong.
 *
 * Pure: the caller passes the server-held key; the client never can.
 */
import type { BarModel, WordProblemKey, WordProblemPayload, WordProblemResponse } from "./schemas.js";
import { canonicalForm, readRelationship, sameForm } from "./equation.js";
import { evaluateSentence, type RawDimensionVerdict } from "./sentence.js";
import {
  type ConstructRole,
  type DimensionReasonCode,
  type DimensionStatus,
  STAGE_DIMENSION,
  type WordProblemDimension,
  type WordProblemStage,
  WORD_PROBLEM_STAGES,
} from "./vocabulary.js";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";

export interface WordProblemScore {
  verdicts: RawDimensionVerdict[];
  /** Every scored dimension had a deterministic rubric. */
  qualified: boolean;
  /** The primary verdict dimension for this item (calculation, or interpretation when unresolved). */
  primary: WordProblemDimension;
}

const DEFAULT_ROLE: ConstructRole = "target";

function verdict(
  dimension: WordProblemDimension,
  role: ConstructRole,
  status: DimensionStatus,
  feedbackCode: string | null = null,
  reasonCodes: DimensionReasonCode[] = [],
): RawDimensionVerdict {
  return { dimension, role, status, feedbackCode, reasonCodes };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

function normUnit(u: string | null | undefined): string | null {
  if (!u) return null;
  const s = u.trim().toLowerCase();
  return s.endsWith("s") && s.length > 3 ? s.slice(0, -1) : s;
}

function barMatches(expected: BarModel, got: BarModel, answer: number | null): boolean {
  if (expected.kind !== got.kind) return false;
  const slot = (e: number | null, g: number | null) => (e === null ? g === null || (answer !== null && g === answer) : g === e);
  if (expected.kind === "part_whole" && got.kind === "part_whole") {
    if (!slot(expected.whole, got.whole) || expected.parts.length !== got.parts.length) return false;
    const want = expected.parts.map((p) => (p === null ? "?" : String(p))).sort();
    const have = got.parts.map((p) => (p === null || (answer !== null && p === answer && expected.parts.includes(null)) ? "?" : String(p))).sort();
    return want.join("|") === have.join("|");
  }
  if (expected.kind === "compare" && got.kind === "compare") {
    return slot(expected.larger, got.larger) && slot(expected.smaller, got.smaller) && slot(expected.difference, got.difference);
  }
  if (expected.kind === "equal_groups" && got.kind === "equal_groups") {
    return slot(expected.groups, got.groups) && slot(expected.perGroup, got.perGroup) && slot(expected.total, got.total);
  }
  return false;
}

/**
 * `locale` (K-T3): the answer locale and the learner's response language. Only
 * the learner's typed equations are read with it; the authored accepted forms
 * stay canonical.
 */
export function scoreWordProblem(
  payload: WordProblemPayload,
  key: WordProblemKey,
  response: WordProblemResponse,
  locale?: NumeralLocaleContext,
): WordProblemScore {
  const role = (d: WordProblemDimension): ConstructRole => key.roles[d] ?? DEFAULT_ROLE;
  const out: RawDimensionVerdict[] = [];
  let qualified = true;
  const answerValue = "value" in key.answer ? key.answer.value : null;

  // question: what is the problem asking?
  const u = response.understand;
  if (!u || (u.choiceId === undefined && !u.segmentIds?.length)) {
    out.push(verdict("question", role("question"), "not_assessed", null, ["not_elicited"]));
  } else if (u.choiceId !== undefined && key.question.choiceIds.length > 0) {
    const ok = key.question.choiceIds.includes(u.choiceId);
    out.push(verdict("question", role("question"), ok ? "demonstrated" : "not_demonstrated", ok ? null : "question.not_identified"));
  } else if (u.segmentIds?.length && key.question.segmentIds.length > 0) {
    const ok = sameSet(u.segmentIds, key.question.segmentIds);
    out.push(verdict("question", role("question"), ok ? "demonstrated" : "not_demonstrated", ok ? null : "question.not_identified"));
  } else {
    qualified = false;
    out.push(verdict("question", role("question"), "uncertain", null, ["outside_rubric"]));
  }

  // quantities: relevant facts, irrelevant information, missing data.
  const f = response.facts;
  if (!f || (!f.quantities?.length && !f.irrelevantSegmentIds?.length && f.missingInfo === undefined)) {
    out.push(verdict("quantities", role("quantities"), "not_assessed", null, ["not_elicited"]));
  } else {
    let code: string | null = null;
    const got = f.quantities ?? [];
    const irrelevant = new Set(key.irrelevantSegmentIds);
    if (got.some((q) => irrelevant.has(q.segmentId))) code = "facts.used_irrelevant";
    const sameQuantity = (a: { segmentId: string; value: number }, b: { segmentId: string; value: number }) =>
      a.segmentId === b.segmentId && Math.abs(a.value - b.value) <= 1e-9;
    for (const want of key.quantities) {
      const hit = got.find((q) => sameQuantity(q, want));
      if (!hit) code ??= "facts.missing_quantity";
      else if (want.unit && hit.unit && normUnit(hit.unit) !== normUnit(want.unit)) code ??= "facts.unit";
    }
    if (got.some((q) => !irrelevant.has(q.segmentId) && !key.quantities.some((w) => sameQuantity(q, w)))) code ??= "facts.not_in_problem";
    if ((f.irrelevantSegmentIds ?? []).some((s) => !irrelevant.has(s))) code ??= "facts.relevant_marked_irrelevant";
    if (key.unresolved && f.missingInfo !== true) code ??= `facts.${key.unresolved}`;
    if (!key.unresolved && f.missingInfo === true) code ??= "facts.nothing_missing";
    out.push(verdict("quantities", role("quantities"), code ? "not_demonstrated" : "demonstrated", code));
  }

  // relationship: equation(s) or bar model, structurally.
  const r = response.represent;
  if (!r || (!r.equations?.length && !r.bar)) {
    out.push(verdict("relationship", role("relationship"), r ? "uncertain" : "not_assessed", null, [r ? "outside_rubric" : "not_elicited"]));
    if (r) qualified = false;
  } else {
    let status: DimensionStatus = "not_demonstrated";
    let code: string | null = "relationship.not_matching";
    let decided = false;
    if (r.equations?.length) {
      const learner = canonicalForm(r.equations, locale);
      if (!learner) {
        status = "uncertain";
        code = null;
        qualified = false;
      } else {
        const accepted = key.relationship.acceptedForms.map((f2) => canonicalForm(f2)).filter((x): x is string[] => x !== null);
        if (accepted.some((a) => sameForm(a, learner))) {
          status = "demonstrated";
          code = null;
          decided = true;
        } else {
          const miscon = key.misconceptions.find((m) => {
            const c = canonicalForm(m.form);
            return c !== null && sameForm(c, learner);
          });
          if (miscon) code = miscon.code;
          else if (accepted.some((a) => learner.length < a.length && learner.every((x) => a.includes(x)))) code = "relationship.incomplete";
        }
      }
    }
    if (!decided && r.bar && key.bar) {
      if (barMatches(key.bar, r.bar, answerValue)) {
        status = "demonstrated";
        code = null;
      } else if (!r.equations?.length) {
        status = "not_demonstrated";
        code = "relationship.bar_model";
      }
    } else if (!decided && r.bar && !key.bar && !r.equations?.length) {
      status = "uncertain";
      code = null;
      qualified = false;
    }
    out.push(verdict("relationship", role("relationship"), status, code, status === "uncertain" ? ["outside_rubric"] : []));
  }

  // strategy
  if (!response.strategy) {
    out.push(verdict("strategy", role("strategy"), "not_assessed", null, ["not_elicited"]));
  } else if (!key.strategy) {
    qualified = false;
    out.push(verdict("strategy", role("strategy"), "uncertain", null, ["outside_rubric"]));
  } else {
    const ok = key.strategy.acceptedChoiceIds.includes(response.strategy.choiceId);
    out.push(verdict("strategy", role("strategy"), ok ? "demonstrated" : "not_demonstrated", ok ? null : "strategy.not_fitting"));
  }

  // calculation (and the "not enough information" rubric answer).
  const s = response.solve;
  const unresolved = "notEnoughInfo" in key.answer;
  let interpretationFromSolve: { status: DimensionStatus; code: string | null } | null = null;
  if (!s || (s.value == null && s.notEnoughInfo !== true)) {
    out.push(verdict("calculation", role("calculation"), "not_assessed", null, ["not_elicited"]));
  } else if (unresolved) {
    if (s.notEnoughInfo === true) {
      out.push(verdict("calculation", role("calculation"), "not_assessed", null, ["not_elicited"]));
      interpretationFromSolve = { status: "demonstrated", code: null };
    } else {
      // A number for a problem that cannot be solved: a quantity was invented.
      out.push(verdict("calculation", role("calculation"), "not_demonstrated", `solve.${key.unresolved ?? "missing_quantity"}`));
      interpretationFromSolve = { status: "not_demonstrated", code: `solve.${key.unresolved ?? "missing_quantity"}` };
    }
  } else if (s.notEnoughInfo === true) {
    out.push(verdict("calculation", role("calculation"), "not_demonstrated", "solve.enough_info"));
    interpretationFromSolve = { status: "not_demonstrated", code: "solve.enough_info" };
  } else if ("value" in key.answer) {
    const ok = Math.abs((s.value as number) - key.answer.value) <= key.answer.tolerance + 1e-9;
    out.push(verdict("calculation", role("calculation"), ok ? "demonstrated" : "not_demonstrated", ok ? null : "solve.value"));
    if (ok && key.answer.unit && s.unit && normUnit(s.unit) !== normUnit(key.answer.unit)) {
      interpretationFromSolve = { status: "not_demonstrated", code: "check.unit" };
    }
  }

  // interpretation: answer in context, units, reasonableness.
  const c = response.check;
  if (interpretationFromSolve && (!c?.choiceId || interpretationFromSolve.status === "not_demonstrated")) {
    out.push(verdict("interpretation", role("interpretation"), interpretationFromSolve.status, interpretationFromSolve.code));
  } else if (c?.choiceId !== undefined) {
    if (!key.check) {
      qualified = false;
      out.push(verdict("interpretation", role("interpretation"), "uncertain", null, ["outside_rubric"]));
    } else {
      const ok = key.check.acceptedChoiceIds.includes(c.choiceId);
      out.push(verdict("interpretation", role("interpretation"), ok ? "demonstrated" : "not_demonstrated", ok ? null : "check.not_in_context"));
    }
  } else if (c?.explanation) {
    // Free-text interpretation has no deterministic rubric here.
    qualified = false;
    out.push(verdict("interpretation", role("interpretation"), "uncertain", null, ["outside_rubric"]));
  } else {
    out.push(verdict("interpretation", role("interpretation"), "not_assessed", null, ["not_elicited"]));
  }

  // Optional explanation language: only when the rubric explicitly targets it.
  if (c?.explanation && key.explanation) {
    const lang = evaluateSentence({
      rubric: key.explanation,
      text: c.explanation.text,
      method: response.method === "dictation" || response.method === "handwriting" ? response.method : "text",
      confirmedRecognition: true,
    });
    out.push(...lang.verdicts);
  }

  void payload;
  return { verdicts: out, qualified, primary: unresolved ? "interpretation" : "calculation" };
}

/* ------------------------------ Transitions ----------------------------- */

/**
 * Stage transition table (server-owned). After an attempt the workspace
 * re-opens at the FIRST stage, in canonical order, whose dimension was not
 * demonstrated; when that stage depends on an earlier stage the learner
 * skipped, the probe enters the earliest skipped prerequisite instead.
 * `null` = nothing to revisit. Probes are bounded by the answer ladder
 * (two attempts, then solve-together).
 */
export const WORD_PROBLEM_TRANSITIONS: Readonly<
  Record<WordProblemStage, { prerequisites: readonly WordProblemStage[]; onNotDemonstrated: WordProblemStage }>
> = {
  understand: { prerequisites: [], onNotDemonstrated: "understand" },
  facts: { prerequisites: ["understand"], onNotDemonstrated: "facts" },
  represent: { prerequisites: ["understand", "facts"], onNotDemonstrated: "represent" },
  strategy: { prerequisites: ["represent"], onNotDemonstrated: "strategy" },
  solve: { prerequisites: ["represent"], onNotDemonstrated: "solve" },
  check: { prerequisites: ["solve"], onNotDemonstrated: "check" },
};

export function nextWordProblemStage(
  offered: readonly WordProblemStage[],
  verdicts: readonly Pick<RawDimensionVerdict, "dimension" | "status">[],
): WordProblemStage | null {
  const statusOf = (stage: WordProblemStage) => verdicts.find((v) => v.dimension === STAGE_DIMENSION[stage])?.status ?? "not_assessed";
  for (const stage of WORD_PROBLEM_STAGES) {
    if (!offered.includes(stage) || statusOf(stage) !== "not_demonstrated") continue;
    const skipped = WORD_PROBLEM_TRANSITIONS[stage].prerequisites.find((p) => offered.includes(p) && statusOf(p) === "not_assessed");
    return skipped ?? WORD_PROBLEM_TRANSITIONS[stage].onNotDemonstrated;
  }
  return null;
}

/** Where the workspace should open, from this learner's most recent evidence on the construct. */
export function entryStageFromHistory(
  offered: readonly WordProblemStage[],
  priorVerdicts: readonly Pick<RawDimensionVerdict, "dimension" | "status">[] | null,
): WordProblemStage | null {
  if (!priorVerdicts || priorVerdicts.length === 0) return null;
  return nextWordProblemStage(offered, priorVerdicts);
}


