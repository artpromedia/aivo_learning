/**
 * K-T3: typed numeric answers in every locale, through the shared normaliser.
 * English is pinned to the exact results the parser gave before K-T3.
 */
import { describe, expect, it } from "vitest";
import { canonicalForm, numericAnswerCorrect, parseLocaleNumber, readRelationship, scoreAnswer, scoreTaskSupportAttempt } from "../src/index.js";
import type { Step } from "../src/types.js";

/* Word-problem fixture: copied from task-support-scoring.test.ts (keys stay canonical ASCII). */
const wpPayload = {
  contractVersion: "task-support@v1",
  subjects: ["math"],
  family: "word_problem",
  demand: "independent_generation",
  gradeBand: "K-2",
  language: { instruction: "en", target: null, response: "en" },
  languageDemands: ["comparative"],
  supports: [
    { id: "sp-read", category: "read_aloud", label: "Read it" },
    { id: "sp-vocab", category: "vocabulary", label: "More than?" },
  ],
  responseMethods: ["choice", "text", "tokens"],
  readAloud: "permitted",
  problem: {
    text: "Mina has 12 cards. Mina has 5 more cards than Jo. How many cards does Jo have?",
    segments: [
      { id: "s1", text: "Mina has 12 cards." },
      { id: "s2", text: "Mina has 5 more cards than Jo." },
      { id: "s3", text: "How many cards does Jo have?" },
    ],
  },
  presentations: [{ id: "original", kind: "original", text: "Mina has 12 cards. Mina has 5 more cards than Jo. How many cards does Jo have?" }],
  stages: ["understand", "facts", "represent", "strategy", "solve", "check"],
  questionChoices: [{ id: "q1", text: "Jo's cards" }, { id: "q2", text: "Mina's cards" }],
  checkChoices: [{ id: "c1", text: "Jo has 7, fewer than Mina" }, { id: "c2", text: "Jo has 17" }],
  representations: ["equation", "bar_model", "number_line"],
  units: ["cards"],
  allowNotEnoughInfo: true,
};
const wpKey = {
  contractVersion: "task-support@v1",
  family: "word_problem",
  alignment: ["1.OA.A.1"],
  structure: "add_compare",
  unknown: "smaller",
  roles: {},
  question: { choiceIds: ["q1"], segmentIds: ["s3"] },
  quantities: [{ segmentId: "s1", value: 12, unit: "cards" }, { segmentId: "s2", value: 5, unit: "cards" }],
  irrelevantSegmentIds: [],
  unresolved: null,
  relationship: { acceptedForms: [["12 - 5 = ?"], ["? + 5 = 12"], ["5 + ? = 12"]] },
  bar: { kind: "compare", larger: 12, smaller: null, difference: 5 },
  misconceptions: [{ form: ["12 + 5 = ?"], code: "relationship.keyword_more_means_add" }],
  answer: { value: 7, unit: "cards", tolerance: 0 },
  check: { acceptedChoiceIds: ["c1"] },
  supports: [
    { id: "sp-read", category: "read_aloud", assistanceKind: "accommodation", affects: "all", content: "Mina has 12 cards…" },
    { id: "sp-vocab", category: "vocabulary", assistanceKind: "linguistic_cue", affects: ["relationship"], content: "Mina's pile is bigger by 5." },
  ],
  feedback: {},
  workedSolution: "12 − 5 = 7. Jo has 7 cards.",
  examples: [
    { label: "valid", response: { method: "text", represent: { kind: "equation", equations: ["12 - 5 = ?"] }, solve: { value: 7 } }, expect: { relationship: "demonstrated" } },
    { label: "trap", response: { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } }, expect: { relationship: "not_demonstrated" } },
  ],
};

/**
 * parseLocaleNumber(input, "en") on main at 3bd31c1f (FE-T1 merged), captured
 * by running main's own locale-number.ts over these inputs — not the branch.
 * FE-T1 extended normalizeDigits, so "３" and "३" read as 3 on main; every
 * other row is unchanged from the pre-FE-T1 table. K-T3 must equal main here.
 */
const ENGLISH_PIN: Array<[string, ReturnType<typeof parseLocaleNumber>]> = [
  ["0.5", {"ok": true, "value": 0.5}],
  ["1,234", {"ok": true, "value": 1234}],
  ["12,34", {"ok": true, "value": 1234}],
  ["1,2,3", {"ok": true, "value": 123}],
  ["1.234,5", {"ok": true, "value": 1.2345}],
  ["1 234", {"ok": false, "reason": "invalid"}],
  ["1 234,5", {"ok": false, "reason": "invalid"}],
  ["٣", {"ok": true, "value": 3}],
  ["١٫٥", {"ok": true, "value": 1.5}],
  ["۳", {"ok": true, "value": 3}],
  ["３", {"ok": true, "value": 3}],
  ["३", {"ok": true, "value": 3}],
  ["-2.25", {"ok": true, "value": -2.25}],
  ["−3", {"ok": true, "value": -3}],
  ["﹣4", {"ok": true, "value": -4}],
  [".5", {"ok": true, "value": 0.5}],
  ["5.", {"ok": true, "value": 5}],
  ["+7", {"ok": true, "value": 7}],
  ["1e3", {"ok": false, "reason": "invalid"}],
  ["abc", {"ok": false, "reason": "invalid"}],
  ["", {"ok": false, "reason": "empty"}],
  ["  ", {"ok": false, "reason": "empty"}],
  ["0,5", {"ok": true, "value": 5}],
  ["1.5", {"ok": true, "value": 1.5}],
  ["10,000.25", {"ok": true, "value": 10000.25}],
  ["٬١٢٣", {"ok": true, "value": 123}],
  ["3/4", {"ok": false, "reason": "invalid"}],
  ["१२३", {"ok": true, "value": 123}],
  ["৪৫", {"ok": true, "value": 45}],
  ["১২.৫", {"ok": true, "value": 12.5}],
  ["１２．５", {"ok": true, "value": 12.5}],
  ["１，２３４", {"ok": true, "value": 1234}],
  ["－３", {"ok": true, "value": -3}],
  ["१.५", {"ok": true, "value": 1.5}],
  ["٢٫٥", {"ok": true, "value": 2.5}],
  ["١٬٢٣٤", {"ok": true, "value": 1234}],
  ["1\u202f234", {"ok": false, "reason": "invalid"}],
  ["1\u00a0234", {"ok": false, "reason": "invalid"}],
];

describe("parseLocaleNumber: English is unchanged (pin)", () => {
  it("gives main's result for every input, for en, en-US, unknown tags and no locale", () => {
    for (const [input, expected] of ENGLISH_PIN) {
      expect(parseLocaleNumber(input, "en"), input).toEqual(expected);
      expect(parseLocaleNumber(input, "en-US"), input).toEqual(expected);
      expect(parseLocaleNumber(input, "xx"), input).toEqual(expected);
      expect(parseLocaleNumber(input), input).toEqual(expected);
    }
  });
});

describe("parseLocaleNumber: other locales", () => {
  it("reads French space grouping (the old parse rejected it)", () => {
    expect(parseLocaleNumber("1 234,5", "fr")).toEqual({ ok: true, value: 1234.5 });
    expect(parseLocaleNumber("1\u202f234,5", "fr")).toEqual({ ok: true, value: 1234.5 });
  });

  it("never turns a lone German grouping mark into a different number", () => {
    // The old parse read "1.5" in de as 15.
    expect(parseLocaleNumber("1.5", "de")).toEqual({ ok: false, reason: "ambiguous" });
    expect(parseLocaleNumber("1.234,5", "de")).toEqual({ ok: true, value: 1234.5 });
  });

  it("reads full-width (ja, zh) and Devanagari (hi) digits", () => {
    expect(parseLocaleNumber("１２．５", "ja")).toEqual({ ok: true, value: 12.5 });
    expect(parseLocaleNumber("１２．５", "zh")).toEqual({ ok: true, value: 12.5 });
    expect(parseLocaleNumber("१२.५", "hi")).toEqual({ ok: true, value: 12.5 });
    expect(parseLocaleNumber("१,२३,४५६", "hi")).toEqual({ ok: true, value: 123456 });
  });

  it("accepts every digit script main accepts since FE-T1, in every locale (no regression)", () => {
    for (const locale of ["de", "fr", "es", "pt", "ja", "zh", "ko", "ar", "hi"]) {
      for (const digits of ["١٢", "۱۲", "१२", "১২", "１２"]) {
        expect(parseLocaleNumber(digits, locale), `${locale} ${digits}`).toEqual({ ok: true, value: 12 });
      }
    }
  });

  it("checks typed answers in each locale", () => {
    expect(numericAnswerCorrect("0,5", { accepted: [0.5], locale: "pt" })).toBe(true);
    expect(numericAnswerCorrect("٠٫٥", { accepted: [0.5], locale: "ar" })).toBe(true);
    expect(numericAnswerCorrect("０．５", { accepted: [0.5], locale: "ja" })).toBe(true);
    expect(numericAnswerCorrect("०.५", { accepted: [0.5], locale: "hi" })).toBe(true);
    expect(numericAnswerCorrect("1.5", { accepted: [1.5, 15], locale: "de" })).toBe(false);
  });
});

describe("scoreAnswer with the lesson's numeral locale", () => {
  const scene = { answer: { kind: "range", target: 3.5, tolerance: 0 } } as NonNullable<Step["scene"]>;
  const step = { id: "r1", kind: "manipulate", stage: "show", prompt: "p", hints: ["h"], masteryDelta: 8, scene } as Step;
  const score = (value: string, numeralLocale?: { answerLocale?: string; inputLocale?: string }) =>
    scoreAnswer({ step, shell: { scoringMode: "graded" }, answer: { sceneResponse: { value } }, priorAttempts: 0, hintsUsed: 0, numeralLocale });

  it("keeps English exactly: a comma is a notation question, never a verdict", () => {
    const before = score("3,5");
    expect(before).toMatchObject({ result: "accepted", masteryDelta: 0, advance: false });
    expect(score("3,5", { answerLocale: "en" })).toEqual(before);
    expect(score("3.5", { answerLocale: "en" })).toEqual(score("3.5"));
  });

  it("grades the decimal comma in a German lesson and records the locale", () => {
    const out = score("3,5", { answerLocale: "de", inputLocale: "de" });
    expect(out).toMatchObject({ result: "correct", advance: true });
    expect(out.responseInterpretation).toMatchObject({ status: "valid", value: 3.5, locale: "de" });
  });

  it("asks to check an ambiguous number instead of marking it wrong", () => {
    expect(score("3.5", { answerLocale: "de" })).toMatchObject({ result: "accepted", masteryDelta: 0, advance: false });
  });

  it("folds Arabic-Indic digits in an Arabic lesson", () => {
    expect(score("٣٫٥", { answerLocale: "ar" })).toMatchObject({ result: "correct" });
  });
});

describe("task-support equations in the answer locale", () => {
  it("reads the learner's decimal comma and native digits; English is unchanged", () => {
    expect(readRelationship("2,5 + 1 = ?", { answerLocale: "de" }).canonical).toBe(readRelationship("2.5 + 1 = ?").canonical);
    expect(readRelationship("١٢ - ٥ = ?", { answerLocale: "ar" }).canonical).toBe(readRelationship("12 - 5 = ?").canonical);
    expect(readRelationship("１２ － ５ ＝ ？", { answerLocale: "ja" }).canonical).toBe(readRelationship("12 - 5 = ?").canonical);
    expect(canonicalForm(["2,5 + 1 = ?"])).toBeNull();
    expect(canonicalForm(["2,5 + 1 = ?"], { answerLocale: "en" })).toBeNull();
    // An ambiguous number is unreadable (uncertain), never a different value.
    expect(canonicalForm(["1.5 + 1 = ?"], { answerLocale: "de" })).toBeNull();
  });

  it("scores an Arabic or German learner's word-problem equation against the canonical key", () => {
    const run = (equation: string, numeralLocale?: { answerLocale: string }) => {
      const out = scoreTaskSupportAttempt({ schema: "NOVA-WP@v1", itemKey: "k", itemVersion: 1, payload: wpPayload, key: wpKey, approved: true,
        response: { method: "text", represent: { kind: "equation", equations: [equation] }, solve: { value: 7 } }, assistance: [], numeralLocale });
      if (out.kind !== "evaluated") throw new Error(JSON.stringify(out));
      return out.receipt.dimensions.find((d) => d.dimension === "relationship")!.status;
    };
    expect(run("١٢ - ٥ = ?")).toBe("uncertain");
    expect(run("١٢ - ٥ = ?", { answerLocale: "ar" })).toBe("demonstrated");
    expect(run("12 - 5 = ?", { answerLocale: "de" })).toBe("demonstrated");
  });
});
