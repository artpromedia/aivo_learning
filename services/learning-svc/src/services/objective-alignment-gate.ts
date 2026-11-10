/**
 * SG13 — objective-alignment gate: does the CONTENT of a generated lesson
 * belong to the concept the request asked for?
 *
 * Every other identity check in the chain compares ids: the exact-target
 * gate passes when the model echoes the pinned skill code, and the receipt
 * stamps the objective id the request carried. The syllabus audit showed
 * that this is satisfiable by a lesson about something else entirely — a
 * whole-number word-problem objective (4.OA.A.3) answered with "which part
 * is bigger: one half or one third?" while the ids were echoed verbatim.
 *
 * This gate reads the words. It is a DETERMINISTIC, LEXICAL concept-family
 * check and deliberately a narrow one:
 *
 *   fail    — the request names a recognised concept family, the lesson's
 *             scored steps are dominated by a DIFFERENT recognised family,
 *             and nothing in the lesson belongs to the requested one. Hard:
 *             the generation is rejected, echoed ids notwithstanding.
 *   pass    — the lesson shows the requested concept family. This means
 *             "lexically consistent", NOT "pedagogically equivalent": it
 *             does not prove the lesson teaches the whole objective or the
 *             teacher's method. It is not a model qualification.
 *   not-run — the check could not decide (no recognised family in the
 *             request, a non-English lesson, no recognisable concept in the
 *             content). The lesson is UNVERIFIED for semantic alignment —
 *             never reported as aligned.
 *
 * The lexicon is small and math-only on purpose: a family is added only when
 * its markers are unambiguous. Everything outside it is honestly unverified.
 */
import type { Lesson } from "@aivo/lesson-shell";
import type { ValidatorVerdict } from "./grounding-gates.js";

export const OBJECTIVE_ALIGNMENT_GATE_KEY = "objective-alignment";

export type SemanticAlignment = "consistent" | "mismatch" | "unverified";

interface ConceptFamily {
  key: string;
  /**
   * Vocabulary that names the concept outright. Only these can convict a
   * lesson of being about a DIFFERENT concept.
   */
  strong: readonly RegExp[];
  /**
   * Notation that is consistent with the concept but also turns up inside
   * others (a decimal in a rate problem, a sum inside a fraction lesson).
   * It can show the requested concept is present; it never convicts.
   */
  weak: readonly RegExp[];
}

const FAMILIES: readonly ConceptFamily[] = [
  {
    key: "fractions",
    strong: [
      /\bfractions?\b/i,
      /\bnumerators?\b/i,
      /\bdenominators?\b/i,
      /\bmixed numbers?\b/i,
      /\b(?:one|two|three|four|five|six|seven)[ -](?:half|halves|thirds?|fourths?|quarters?|fifths?|sixths?|eighths?|tenths?)\b/i,
      /\bhalves\b/i,
    ],
    weak: [/\bequal (?:parts|pieces|shares)\b/i, /(?<![\d.\/])\d+\s*\/\s*\d+(?![\d.\/])/],
  },
  {
    key: "decimals",
    strong: [/\bdecimals?\b/i, /\bhundredths?\b/i],
    weak: [/(?<![\d.])\d+\.\d+(?![\d.])/],
  },
  {
    key: "whole_number_operations",
    strong: [/\bwhole[- ]numbers?\b/i, /\bmulti-?digit\b/i, /\bplace value\b/i, /\bfour operations\b/i, /\bremainders?\b/i],
    weak: [
      // An integer arithmetic expression (12 + 9, 48 ÷ 6) — never a/b.
      /(?<![\d.\/])\d+\s*(?:\+|-|−|×|\*|÷)\s*\d+(?![.\/]\d)/,
      /\bhow many\b[^.?!]*\b(?:altogether|in all|in total|left|each)\b/i,
    ],
  },
  {
    key: "geometry",
    strong: [/\b(?:angles?|triangles?|polygons?|perimeters?|quadrilaterals?|symmetry)\b/i],
    weak: [],
  },
  {
    key: "ratios",
    strong: [/\b(?:ratios?|unit rates?|proportions?|percent(?:age)?s?)\b/i],
    weak: [],
  },
];

function familiesMatching(text: string, strength: "strong" | "any"): string[] {
  return FAMILIES.filter((f) =>
    (strength === "strong" ? f.strong : [...f.strong, ...f.weak]).some((p) => p.test(text)),
  ).map((f) => f.key);
}

/** Concept families NAMED in `text` (strong vocabulary only). */
export function conceptFamiliesIn(text: string): string[] {
  return familiesMatching(text, "strong");
}

function stepText(step: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const key of ["prompt", "simplePrompt"] as const) {
    if (typeof step[key] === "string") parts.push(step[key] as string);
  }
  for (const key of ["choices", "items"] as const) {
    const list = step[key];
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const t = (entry as { t?: unknown } | null)?.t;
      if (typeof t === "string") parts.push(t);
    }
  }
  if (Array.isArray(step.hints)) parts.push(...(step.hints as unknown[]).filter((h): h is string => typeof h === "string"));
  // Separate with a full stop so one field's digits never fuse with the next.
  return parts.join(" . ");
}

function isScored(step: Record<string, unknown>): boolean {
  return Array.isArray(step.choices) || Array.isArray(step.items) || step.answer !== undefined;
}

export interface ObjectiveAlignmentInput {
  lesson: Pick<Lesson, "steps">;
  /**
   * The words the request asked the lesson to teach: the objective text
   * when the lesson teaches the class objective, the target/bridge skill's
   * title, the topic anchor. Ids and standard codes are NOT reference
   * text — they are exactly what this gate refuses to take as evidence.
   */
  referenceTexts: readonly (string | null | undefined)[];
  /** Language of the lesson text; the lexicon is English-only. */
  locale?: string | null;
  version: string;
}

export function runObjectiveAlignmentGate(input: ObjectiveAlignmentInput): ValidatorVerdict {
  const base = { validatorKey: OBJECTIVE_ALIGNMENT_GATE_KEY, version: input.version };
  const unverified = (why: string): ValidatorVerdict => ({
    ...base,
    verdict: "not-run",
    note: `unverified: ${why}; semantic alignment to the objective is not established (an echoed id is not evidence)`,
  });
  const locale = (input.locale ?? "en").toLowerCase();
  if (locale !== "en" && !locale.startsWith("en-")) {
    return unverified(`the concept lexicon is English-only and this lesson is "${locale}"`);
  }
  const reference = input.referenceTexts.filter((t): t is string => typeof t === "string" && t.trim().length > 0);
  if (reference.length === 0) return unverified("the request carried no objective or skill text to compare against");
  // The request must NAME a concept; notation alone is not a requested concept.
  const requested = familiesMatching(reference.join(" . "), "strong");
  if (requested.length === 0) return unverified("the requested objective names no concept family this check recognises");

  const steps = (input.lesson.steps as unknown as Array<Record<string, unknown>>) ?? [];
  const scored = steps.filter(isScored);
  // Presence of the requested concept: any marker, anywhere in the lesson.
  const all = new Set<string>();
  // A foreign concept: strong vocabulary only, counted over scored steps.
  const scoredCounts = new Map<string, number>();
  for (const step of steps) {
    const text = stepText(step);
    for (const k of familiesMatching(text, "any")) all.add(k);
    if (!isScored(step)) continue;
    for (const k of familiesMatching(text, "strong")) scoredCounts.set(k, (scoredCounts.get(k) ?? 0) + 1);
  }
  const shared = requested.filter((k) => all.has(k));
  if (shared.length > 0) {
    return {
      ...base,
      verdict: "pass",
      note: `lexically consistent: the lesson shows the requested concept family (${shared.join(", ")}); this is a concept-family check, not proof the whole objective or the teacher's method is taught`,
    };
  }
  // No trace of the requested concept. A DIFFERENT concept dominating the
  // scored steps is a wrong-concept lesson; anything weaker is undecided.
  const foreign = [...scoredCounts.entries()]
    .filter(([k]) => !requested.includes(k))
    .sort((a, b) => b[1] - a[1])[0];
  if (foreign && scored.length > 0 && foreign[1] * 2 >= scored.length) {
    return {
      ...base,
      verdict: "fail",
      note: `wrong concept: ${foreign[1]} of ${scored.length} scored steps are "${foreign[0]}" content and none shows the requested "${requested.join(", ")}"; matching ids do not make this the requested objective`,
    };
  }
  return unverified("the lesson text shows no recognisable concept family");
}

/** The receipt-level reading of the gate: only a `pass` is "consistent"; a
 *  missing or not-run verdict is "unverified" — never silently aligned. */
export function semanticAlignmentOf(verdicts: readonly ValidatorVerdict[]): SemanticAlignment {
  const v = verdicts.find((x) => x.validatorKey === OBJECTIVE_ALIGNMENT_GATE_KEY);
  if (!v || v.verdict === "not-run") return "unverified";
  return v.verdict === "pass" ? "consistent" : "mismatch";
}
