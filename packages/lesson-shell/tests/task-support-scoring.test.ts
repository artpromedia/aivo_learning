/**
 * task-support@v1 — pure contract + scorer rules (Part F, unit layer).
 * Inline fixtures only: the reviewed content set (with its keys) lives
 * server-side in learning-svc and is validated there.
 */
import { describe, expect, it } from "vitest";
import { SUBJECT_IDS } from "@aivo/aivo-intelligence-contracts";
import { EVIDENCE_DEMANDS } from "@aivo/content-pack/authoring";
import {
  annotateLessonTaskUnderstanding,
  canonicalForm,
  checkMeaningPreservation,
  compilePattern,
  deriveDimensionEvidence,
  detectLanguageDemands,
  matchPattern,
  nextWordProblemStage,
  normalizeTokens,
  projectStepForClient,
  readRelationship,
  recommendSupports,
  resolveTaskSupportCapability,
  scoreTaskSupportAttempt,
  subjectPolicyIssues,
  SUBJECT_TASK_SUPPORT_POLICIES,
  TASK_DEMANDS,
  taskSupportKeyPaths,
  taskUnderstandingFor,
  validateTaskSupportItem,
  type AssistanceRecord,
  type Lesson,
  type Step,
} from "../src/index.js";

/* ------------------------------- fixtures ------------------------------- */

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

const tensePayload = {
  contractVersion: "task-support@v1",
  subjects: ["writing"],
  family: "tense",
  demand: "independent_generation",
  gradeBand: "K-2",
  language: { instruction: "en", target: "en", response: "en" },
  languageDemands: ["temporal"],
  supports: [{ id: "sp-model", category: "show_a_model", label: "Show me" }],
  responseMethods: ["text", "dictation", "handwriting", "tokens"],
  readAloud: "permitted",
  phase: "produce",
  target: { feature: "past_go", label: "Past", reference: "past" },
  time: { cue: "Yesterday" },
  prompt: "Write one sentence about where you went yesterday.",
  stimulus: { kind: "event", text: "A trip to the park." },
  // Shuffled on purpose: a bank whose GIVEN order is an accepted answer is a
  // falsely generative item (the validator refuses it — see below).
  tokens: [
    { id: "e", text: "park" },
    { id: "d", text: "the" },
    { id: "b", text: "went" },
    { id: "a", text: "I" },
    { id: "c", text: "to" },
    { id: "f", text: "the" },
  ],
};
const tenseKey = {
  contractVersion: "task-support@v1",
  family: "tense",
  alignment: ["L.2.1.D"],
  rubric: {
    version: "t@1",
    language: "en",
    measures: [
      { dimension: "verb_form", role: "target" },
      { dimension: "time_meaning", role: "target" },
    ],
    accepted: ["yesterday? (i|we) (went|walked) to the park (yesterday)? {any:0-3}"],
    errors: [{ pattern: "yesterday? (i|we) (goed|wented) to the park (yesterday)? {any:0-3}", dimension: "verb_form", code: "verb.go", preserves: ["time_meaning"] }],
  },
  supports: [{ id: "sp-model", category: "show_a_model", assistanceKind: "complete_model", affects: "all", content: "Yesterday I went to the park." }],
  feedback: {},
  workedSolution: "Yesterday I went to the park.",
  examples: [
    { label: "valid", response: { method: "text", text: "Yesterday I went to the park." }, expect: { verb_form: "demonstrated" } },
    { label: "goed", response: { method: "text", text: "I goed to the park." }, expect: { verb_form: "not_demonstrated" } },
  ],
};

const score = (schema: "NOVA-WP@v1" | "LANG-TENSE@v1" | "LANG-SENT@v1", payload: unknown, key: unknown, response: unknown, assistance: AssistanceRecord[] = [], approved = true) => {
  const out = scoreTaskSupportAttempt({ schema, itemKey: "k", itemVersion: 1, payload, key, approved, response, assistance });
  if (out.kind !== "evaluated") throw new Error(`not evaluated: ${JSON.stringify(out)}`);
  return out;
};
const dim = (out: ReturnType<typeof score>, d: string) => out.receipt.dimensions.find((x) => x.dimension === d)!;
const record = (kind: AssistanceRecord["kind"], affects: AssistanceRecord["affects"], category: AssistanceRecord["category"] = null): AssistanceRecord => ({
  requestId: `r-${kind}`, supportId: `s-${kind}`, category, kind, affects, planVersion: 0, at: "2026-10-22T00:00:00Z", source: "task_support",
});

/* ------------------------------- equations ------------------------------ */

describe("relationship reader (structural, never eval)", () => {
  it("treats the unknown and its solved value as the same relationship", () => {
    expect(readRelationship("12 - 5 = ?").canonical).toBe(readRelationship("12 - 5 = 7").canonical);
    expect(readRelationship("? = 12 − 5").canonical).toBe(readRelationship("12 - 5 = 7").canonical);
    expect(readRelationship("5 + ? = 12").canonical).toBe(readRelationship("? + 5 = 12").canonical);
  });
  it("T06: the same number by a different relationship is a different relationship", () => {
    expect(readRelationship("5 + 2 = 7").canonical).not.toBe(readRelationship("12 - 5 = 7").canonical);
  });
  it("reads an arithmetic slip as the relationship with a wrong result", () => {
    const slip = readRelationship("12 - 5 = 8");
    expect(slip.arithmeticHeld).toBe(false);
    expect(slip.canonical).toBe(readRelationship("12 - 5 = 7").canonical);
  });
  it("x between operands multiplies; commutative steps match", () => {
    expect(canonicalForm(["3 x 4 = 12", "12 - 5 = ?"])).toEqual(canonicalForm(["4 × 3 = 12", "12 − 5 = 7"]));
    expect(readRelationship("x + 4 = 9").unknownValue).toBe(5);
  });
  it("refuses anything outside the grammar", () => {
    expect(() => readRelationship("process.exit(1) = 1")).toThrow();
    expect(() => readRelationship("? + ? = 4")).toThrow();
    expect(canonicalForm(["12 - 5"])).toBeNull();
  });
});

/* -------------------------------- rubric -------------------------------- */

describe("sentence rubric patterns", () => {
  it("keeps accents and inflections; expands unambiguous contractions", () => {
    expect(normalizeTokens("Ayer yo hablé.", "es")).toEqual(["ayer", "yo", "hablé"]);
    expect(normalizeTokens("Ayer yo hable.", "es")).not.toEqual(normalizeTokens("Ayer yo hablé.", "es"));
    expect(normalizeTokens("I didn't go, I'm home!", "en")).toEqual(["i", "did", "not", "go", "i", "am", "home"]);
  });
  it("matches alternatives, optional elements and bounded detail only", () => {
    const p = compilePattern("(the|a) (big)? dog chased (the|a) cat {any:0-2}", "en");
    expect(matchPattern(p, normalizeTokens("The dog chased a cat.", "en"))).toBe(true);
    expect(matchPattern(p, normalizeTokens("The big dog chased the cat in the yard", "en"))).toBe(false);
    expect(matchPattern(p, normalizeTokens("A big dog chased the cat at home", "en"))).toBe(true);
    expect(() => compilePattern("(a|", "en")).toThrow();
    expect(() => compilePattern("{any:0-9}", "en")).toThrow();
  });
});

/* ------------------------------ assistance ------------------------------ */

describe("assistance → per-dimension evidence (server-derived)", () => {
  const base = { dimension: "relationship" as const, role: "target" as const, status: "demonstrated" as const, demand: "independent_generation" as const, reasonCodes: [], feedbackCode: null };
  it("T03/T16: accommodation keeps independence and records the access condition", () => {
    const d = deriveDimensionEvidence({ ...base, assistance: [record("accommodation", "all", "read_aloud")] });
    expect(d.independence).toBe("independent");
    expect(d.countsTowardMastery).toBe(true);
    expect(d.accessConditions).toEqual(["read_aloud"]);
  });
  it("a linguistic cue on this dimension → supported, capped at cued formulation", () => {
    const d = deriveDimensionEvidence({ ...base, assistance: [record("linguistic_cue", ["relationship"])] });
    expect(d.independence).toBe("supported");
    expect(d.demand).toBe("cued_formulation");
    expect(d.countsTowardMastery).toBe(false);
  });
  it("help on ANOTHER dimension leaves this one independent", () => {
    const d = deriveDimensionEvidence({ ...base, assistance: [record("linguistic_cue", ["question"])] });
    expect(d.independence).toBe("independent");
  });
  it("T18: a complete model (even if hidden later) → guided reconstruction", () => {
    const d = deriveDimensionEvidence({ ...base, assistance: [record("complete_model", "all")] });
    expect(d.independence).toBe("guided");
    expect(d.demand).toBe("reconstruction");
    expect(d.countsTowardMastery).toBe(false);
  });
  it("bridge and companion rows never count toward the target", () => {
    expect(deriveDimensionEvidence({ ...base, role: "companion", assistance: [] }).countsTowardMastery).toBe(false);
    expect(deriveDimensionEvidence({ ...base, role: "bridge", assistance: [] }).countsTowardMastery).toBe(false);
  });
});

/* ----------------------------- word problems ---------------------------- */

describe("NOVA-WP@v1 scorer", () => {
  it("T01: 'more' does not trigger addition; relationship scored apart from the number", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "text", represent: { kind: "equation", equations: ["12 + 5 = 17"] }, solve: { value: 17 } });
    expect(out.receipt.result).toBe("incorrect");
    expect(dim(out, "relationship").feedbackCode).toBe("relationship.keyword_more_means_add");
    expect(dim(out, "question").status).toBe("not_assessed");
  });
  it("T06: a correct final number by an invalid relationship is not relationship evidence", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "text", represent: { kind: "equation", equations: ["5 + 2 = 7"] }, solve: { value: 7 } });
    expect(dim(out, "calculation").status).toBe("demonstrated");
    expect(dim(out, "relationship").status).toBe("not_demonstrated");
    expect(out.receipt.result).toBe("incorrect");
  });
  it("a solve-only answer credits calculation and claims nothing else", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "choice", solve: { value: 7 } });
    expect(out.receipt.result).toBe("correct");
    for (const d of ["question", "quantities", "relationship", "strategy", "interpretation"]) expect(dim(out, d).status).toBe("not_assessed");
  });
  it("representations without a qualified rubric are uncertain, never wrong", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "tokens", represent: { kind: "number_line" }, solve: { value: 7 } });
    expect(dim(out, "relationship").status).toBe("uncertain");
    expect(out.receipt.result).toBe("correct");
    expect(out.receipt.sufficiency).toBe("provisional");
  });
  it("a valid bar model with the unknown left open is relationship evidence", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "tokens", represent: { kind: "bar_model", bar: { kind: "compare", larger: 12, smaller: null, difference: 5 } }, solve: { value: 7 } });
    expect(dim(out, "relationship").status).toBe("demonstrated");
  });
  it("T04: an invented quantity for an unresolvable problem is refused", () => {
    const payload = { ...wpPayload, problem: { text: "Leo has some stickers. He buys 6 more. How many now?", segments: [{ id: "s1", text: "Leo has some stickers." }, { id: "s2", text: "He buys 6 more." }, { id: "s3", text: "How many now?" }] }, presentations: [{ id: "original", kind: "original", text: "Leo has some stickers. He buys 6 more. How many now?" }] };
    const key = { ...wpKey, quantities: [{ segmentId: "s2", value: 6, unit: null }], unresolved: "missing_quantity", relationship: { acceptedForms: [] }, bar: undefined, misconceptions: [], answer: { notEnoughInfo: true }, check: undefined, question: { choiceIds: [], segmentIds: ["s3"] } };
    const invented = score("NOVA-WP@v1", payload, key, { method: "text", solve: { value: 8 } });
    expect(invented.receipt.result).toBe("incorrect");
    expect(dim(invented, "calculation").feedbackCode).toBe("solve.missing_quantity");
    const named = score("NOVA-WP@v1", payload, key, { method: "choice", solve: { notEnoughInfo: true } });
    expect(named.receipt.result).toBe("correct");
    expect(dim(named, "interpretation").status).toBe("demonstrated");
  });
  it("T05: a response against an unapproved presentation is routed to review", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "text", presentationId: "rewritten-by-client", solve: { value: 7 } });
    expect(out.receipt.result).toBe("needs_review");
    expect(out.receipt.clarification?.reason).toBe("presentation_not_approved");
  });
  it("stage transitions: revisit the failing stage, or probe the earliest skipped prerequisite", () => {
    const stages = wpPayload.stages as never;
    expect(nextWordProblemStage(stages, [{ dimension: "relationship", status: "not_demonstrated" }])).toBe("understand");
    expect(nextWordProblemStage(stages, [
      { dimension: "question", status: "demonstrated" },
      { dimension: "quantities", status: "demonstrated" },
      { dimension: "relationship", status: "not_demonstrated" },
    ])).toBe("represent");
    expect(nextWordProblemStage(stages, [{ dimension: "calculation", status: "demonstrated" }])).toBeNull();
  });
  it("a client cannot send its own classification", () => {
    const out = scoreTaskSupportAttempt({ schema: "NOVA-WP@v1", itemKey: "k", itemVersion: 1, payload: wpPayload, key: wpKey, approved: true, response: { method: "text", solve: { value: 7 }, independence: "independent" }, assistance: [] });
    expect(out.kind).toBe("invalid_response");
  });
  it("an unapproved item is practice only, never a scored claim", () => {
    const out = score("NOVA-WP@v1", wpPayload, wpKey, { method: "text", solve: { value: 7 } }, [], false);
    expect(out.receipt.result).toBe("not_scored");
    expect(out.receipt.dimensions.every((d) => !d.countsTowardMastery)).toBe(true);
  });
  it("T13: the explanation's agreement is a companion; the math stays correct", () => {
    const key = {
      ...wpKey,
      explanation: {
        version: "e@1", language: "en",
        measures: [{ dimension: "agreement", role: "companion" }, { dimension: "meaning", role: "companion" }],
        accepted: ["(jo|she) has (7|seven) cards {any:0-3}"],
        errors: [{ pattern: "(jo|she) have (7|seven) cards {any:0-3}", dimension: "agreement", code: "agreement.has", preserves: ["meaning"] }],
      },
    };
    const out = score("NOVA-WP@v1", wpPayload, key, { method: "text", represent: { kind: "equation", equations: ["12 - 5 = 7"] }, solve: { value: 7 }, check: { explanation: { text: "She have seven cards." } } });
    expect(out.receipt.result).toBe("correct");
    expect(dim(out, "relationship").status).toBe("demonstrated");
    expect(dim(out, "agreement").status).toBe("not_demonstrated");
    expect(dim(out, "agreement").role).toBe("companion");
    // Without a targeting rubric the same explanation is never grammar-scored.
    const plain = score("NOVA-WP@v1", wpPayload, wpKey, { method: "text", solve: { value: 7 }, check: { explanation: { text: "She have seven cards." } } });
    expect(plain.receipt.dimensions.some((d) => d.dimension === "agreement")).toBe(false);
  });
});

/* ------------------------- sentences and tense -------------------------- */

describe("LANG-TENSE@v1 / LANG-SENT@v1 scorer", () => {
  it("T10: 'I goed…' gets targeted irregular-form feedback; an unrelated 'went' sentence is never credited", () => {
    const goed = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "text", text: "I goed to the park." });
    expect(goed.receipt.result).toBe("incorrect");
    expect(dim(goed, "verb_form").feedbackCode).toBe("verb.go");
    expect(dim(goed, "time_meaning").status).toBe("demonstrated");
    const unrelated = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "text", text: "The moon went blue tomorrow." });
    expect(unrelated.receipt.result).toBe("needs_review");
    expect(dim(unrelated, "verb_form").status).toBe("uncertain");
  });
  it("T08: repeated chips are distinct instances; an instance can't be used twice", () => {
    const ok = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "tokens", tokens: ["a", "b", "c", "f", "e"] });
    expect(ok.receipt.result).toBe("correct");
    const reused = scoreTaskSupportAttempt({ schema: "LANG-TENSE@v1", itemKey: "k", itemVersion: 1, payload: tensePayload, key: tenseKey, approved: true, response: { method: "tokens", tokens: ["a", "b", "c", "d", "d"] }, assistance: [] });
    expect(reused.kind).toBe("invalid_response");
  });
  it("T19: a dictated transcript may have normalised the inflection — no form verdict", () => {
    const out = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "dictation", text: "Yesterday I went to the park." });
    expect(dim(out, "verb_form").status).toBe("uncertain");
    expect(dim(out, "verb_form").reasonCodes).toContain("recognition_may_normalize_form");
    expect(out.receipt.result).toBe("needs_review");
  });
  it("T19: unconfirmed handwriting needs clarification before anything is scored", () => {
    const out = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "handwriting", text: "Yesterday I went to the park.", recognition: { confirmedByLearner: false } });
    expect(out.receipt.result).toBe("needs_clarification");
    expect(out.receipt.dimensions).toEqual([]);
  });
  it("T18: the model support limits the claim server-side", () => {
    const out = score("LANG-TENSE@v1", tensePayload, tenseKey, { method: "text", text: "Yesterday I went to the park." }, [record("complete_model", "all")]);
    expect(out.receipt.result).toBe("correct");
    expect(out.receipt.evidencedDemand).toBe("reconstruction");
    expect(dim(out, "verb_form").independence).toBe("guided");
  });
  it("T07: rebuilding the displayed model is reconstruction, whatever the item claims", () => {
    const payload = { ...tensePayload, demand: "reconstruction", model: { text: "I went to the park.", shownAs: "instructional_model" } };
    const out = score("LANG-TENSE@v1", payload, tenseKey, { method: "tokens", tokens: ["a", "b", "c", "d", "e"] });
    expect(out.receipt.evidencedDemand).toBe("reconstruction");
    expect(dim(out, "verb_form").reasonCodes).toContain("model_copied");
  });
  it("T11: Spanish accents carry the form; the rubric's language, never a UI locale, decides", () => {
    const payload = { ...tensePayload, subjects: ["world-languages"], language: { instruction: "en", target: "es", response: "es" }, tokens: undefined, demand: "cued_formulation", prompt: "Completa.", stimulus: { kind: "scenario" }, frame: { parts: [{ kind: "text", text: "Ayer yo" }, { kind: "slot", id: "v" }, { kind: "text", text: "con mi abuela." }] }, responseMethods: ["text"] };
    const key = { ...tenseKey, rubric: { version: "es@1", language: "es", measures: [{ dimension: "verb_form", role: "target" }, { dimension: "time_meaning", role: "target" }], accepted: ["ayer yo (hablé|caminé) con mi abuela"], errors: [{ pattern: "ayer yo (hable|camine) con mi abuela", dimension: "verb_form", code: "acento", preserves: ["time_meaning"] }] } };
    expect(score("LANG-TENSE@v1", payload, key, { method: "text", slots: { v: "hablé" } }).receipt.result).toBe("correct");
    const unaccented = score("LANG-TENSE@v1", payload, key, { method: "text", slots: { v: "hable" } });
    expect(dim(unaccented, "verb_form").status).toBe("not_demonstrated");
    expect(score("LANG-TENSE@v1", payload, key, { method: "text", slots: { v: "spoke" } }).receipt.result).toBe("needs_review");
  });
  it("T12: a quoted present inside past narration is accepted when the rubric says so — no blanket rule", () => {
    const key = { ...tenseKey, rubric: { ...tenseKey.rubric, measures: [{ dimension: "consistency", role: "target" }], accepted: ["yesterday? (my|our) teacher said (that)? the sun is a star"], errors: [] } };
    const out = score("LANG-TENSE@v1", tensePayload, key, { method: "text", text: "Yesterday my teacher said, \"The sun is a star.\"" });
    expect(out.receipt.result).toBe("correct");
  });
  it("T17: a connector-only answer is connector evidence; the sentence is not elicited", () => {
    const payload = {
      contractVersion: "task-support@v1", subjects: ["writing"], family: "sentence", demand: "cued_formulation", gradeBand: "6-8",
      language: { instruction: "en", target: "en", response: "en" }, responseMethods: ["text", "choice"], readAloud: "permitted",
      progression: "combine", prompt: "Join them.", stimulus: { kind: "clauses" },
      clauses: [{ id: "c1", text: "We left." }, { id: "c2", text: "It rained." }],
      connectives: [{ id: "k1", text: "because" }, { id: "k2", text: "although" }],
    };
    const key = { ...tenseKey, family: "sentence", rubric: { version: "c@1", language: "en", measures: [{ dimension: "completeness", role: "target" }, { dimension: "connective", role: "target" }], accepted: ["we left because it rained"], errors: [], connective: { acceptedIds: ["k1"] } } };
    const out = score("LANG-SENT@v1", payload, key, { method: "choice", connectiveId: "k1" });
    expect(out.receipt.evidencedDemand).toBe("recognition");
    expect(dim(out, "connective").status).toBe("demonstrated");
    expect(dim(out, "completeness").status).toBe("not_assessed");
    expect(out.receipt.result).toBe("not_scored");
  });
  it("a method the item can't evidence through is refused, not scored", () => {
    const out = scoreTaskSupportAttempt({ schema: "LANG-TENSE@v1", itemKey: "k", itemVersion: 1, payload: tensePayload, key: tenseKey, approved: true, response: { method: "aac", tokens: ["a"] }, assistance: [] });
    expect(out.kind).toBe("method_not_permitted");
  });
});

/* -------------------------- meaning preservation ------------------------ */

describe("T05 meaning-preserving variants", () => {
  const original = "Mina has 12 cards. Mina has 5 more cards than Jo. How many cards does Jo have?";
  it("accepts a re-presentation that keeps every salient element", () => {
    expect(checkMeaningPreservation(original, "Mina has 12 cards. Jo has some cards. Mina has 5 more cards than Jo. How many cards does Jo have?", "en").preserved).toBe(true);
  });
  it.each([
    ["referent swap", "Mina has 12 cards. Jo has 5 more cards than Mina. How many cards does Jo have?", "comparison"],
    ["comparison flip", "Mina has 12 cards. Mina has 5 fewer cards than Jo. How many cards does Jo have?", "comparison"],
    ["number change", "Mina has 12 cards. Mina has 6 more cards than Jo. How many cards does Jo have?", "number"],
  ])("rejects a %s", (_label, variant, kind) => {
    const r = checkMeaningPreservation(original, variant, "en");
    expect(r.preserved).toBe(false);
    expect(r.issues.map((i) => i.kind)).toContain(kind);
  });
  it("rejects dropped negation, changed unit and reversed time order", () => {
    expect(checkMeaningPreservation("Do not open it before lunch.", "Open it before lunch.", "en").issues.map((i) => i.kind)).toContain("negation");
    expect(checkMeaningPreservation("It is 4 meters long.", "It is 4 cm long.", "en").issues.map((i) => i.kind)).toContain("unit");
    expect(checkMeaningPreservation("Wash before you eat.", "Wash after you eat.", "en").issues.map((i) => i.kind)).toContain("temporal");
  });
  it("is explicit about languages it has no reviewed lexicon for", () => {
    expect(checkMeaningPreservation("a", "b", "fr").supported).toBe(false);
  });
});

/* ---------------------- subjects and cross-domain use ------------------- */

describe("canonical subject policy (T14 T15 T25)", () => {
  it("every canonical subject has exactly one consistent policy row", () => {
    expect(subjectPolicyIssues()).toEqual([]);
    expect(Object.keys(SUBJECT_TASK_SUPPORT_POLICIES).sort()).toEqual([...SUBJECT_IDS].sort());
  });
  it("T15: music, art, PE and SEL never score grammar or require a written sentence", () => {
    for (const s of ["music", "art", "physical-education", "social"] as const) {
      const p = SUBJECT_TASK_SUPPORT_POLICIES[s];
      expect(p.grammarScoring).toBe("never");
      expect(p.expression).toBe("unscored_only");
      expect(p.writtenSentenceRequired).toBe(false);
    }
    expect(SUBJECT_TASK_SUPPORT_POLICIES.social.neverGraded).toEqual(expect.arrayContaining(["feelings", "disclosure"]));
    expect(SUBJECT_TASK_SUPPORT_POLICIES["physical-education"].neverGraded).toContain("motor_competence_from_text");
  });
  it("T14: each subject anchors its own relation language without rewriting the task", () => {
    const sci = "If the ice melts, what happens to the water level because of the heat?";
    const u = taskUnderstandingFor(sci, "science", "en")!;
    expect(u.adapter).toBe("spark.claim_evidence");
    expect(u.anchors.map((a) => a.demand)).toEqual(expect.arrayContaining(["condition", "causal"]));
    for (const a of u.anchors) expect(sci.slice(a.start, a.end).toLowerCase()).toBe(a.text.toLowerCase());
    expect(u.question).not.toBeNull();
    const code = "Move the robot until it reaches the star, but only if the path is clear.";
    const c = taskUnderstandingFor(code, "coding", "en")!;
    expect(c.anchors.map((a) => a.demand)).toEqual(expect.arrayContaining(["condition", "temporal"]));
    const map = taskUnderstandingFor("Which city is farther north, Lima or Quito?", "geography", "en")!;
    expect(map.anchors.map((a) => a.demand)).toContain("spatial");
    expect(taskUnderstandingFor("Bonjour, où est la gare ?", "geography", "fr")).toBeNull();
  });
  it("annotates ordinary steps (never the task-support workspace) and leaves the text untouched", () => {
    const lesson = {
      title: "t", objective: "o", why: "w", already: [], byEnd: "b", skillCode: "SCI.2.PS1", nextUp: "n", homeworkTie: null,
      steps: [
        { id: "a", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        { id: "b", stage: "practice", kind: "mcq", prompt: "If it sinks, why does it sink?", hints: [], choices: [{ t: "x", correct: true }] },
      ],
    } as unknown as Lesson;
    const out = annotateLessonTaskUnderstanding(lesson, { subject: "science", language: "en" });
    expect(out.steps[0].taskUnderstanding).toBeUndefined();
    expect(out.steps[1].taskUnderstanding?.anchors.length).toBeGreaterThan(0);
    expect(out.steps[1].prompt).toBe("If it sinks, why does it sink?");
  });
  it("cross-domain support is offered from observations, never mastery", () => {
    const recs = recommendSupports({
      observations: [
        { id: "r1", subject: "math", demand: "temporal", difficulty: true },
        { id: "r2", subject: "math", demand: "temporal", difficulty: true },
        { id: "r3", subject: "math", demand: "spatial", difficulty: true },
      ],
    });
    expect(recs.every((r) => r.kind === "offer_anchor_support" && r.demand === "temporal")).toBe(true);
    expect(recs.map((r) => r.subject)).toEqual(expect.arrayContaining(["social-studies", "life"]));
    expect(recs[0].basis).toEqual(["r1", "r2"]);
    expect(JSON.stringify(recs)).not.toMatch(/mastery|score|correct/);
  });
  it("T22: explicit availability states, never a silent substitute", () => {
    const content = { approved: 1, inReview: 0, methods: ["text" as const] };
    expect(resolveTaskSupportCapability({ subject: "world-languages", family: "tense", targetLanguage: "fr", method: null, content, bindingEnabled: true }).state).toBe("unavailable_language");
    expect(resolveTaskSupportCapability({ subject: "music", family: "sentence", targetLanguage: "en", method: null, content, bindingEnabled: true }).state).toBe("not_applicable");
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: "aac", content, bindingEnabled: true }).state).toBe("unavailable_method");
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: null, content: { ...content, approved: 0, inReview: 2 }, bindingEnabled: true }).state).toBe("practice_only");
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: null, content: { approved: 0, inReview: 0, methods: [] }, bindingEnabled: true }).state).toBe("awaiting_reviewed_content");
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: null, content, bindingEnabled: false }).state).toBe("practice_only");
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: "text", content, bindingEnabled: true, scoringMode: "unscored" })).toEqual({
      state: "practice_only",
      reasonCode: "item_scoring_mode_unscored",
    });
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: "text", content, bindingEnabled: true, scorerQualified: false })).toEqual({
      state: "practice_only",
      reasonCode: "scorer_not_qualified",
    });
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: "text", content: { ...content, scoredApproved: 0 }, bindingEnabled: true })).toEqual({
      state: "practice_only",
      reasonCode: "no_scored_items_at_scope",
    });
    expect(resolveTaskSupportCapability({ subject: "writing", family: "tense", targetLanguage: "en", method: "text", content, bindingEnabled: true, scoringMode: "auto", scorerQualified: true }).state).toBe("usable");
  });
});

/* ---------------------- authoring + projection guards ------------------- */

describe("authoring validator and wire projection (T07 T23)", () => {
  const draft = (payload: unknown, key: unknown, schema = "LANG-TENSE@v1") => ({ itemKey: "k", version: 1, schema, construct: "c", payload, answerKey: key, scoringMode: "auto", status: "in_review" });
  it("accepts the reference fixtures", () => {
    expect(validateTaskSupportItem(draft(wpPayload, wpKey, "NOVA-WP@v1"))).toEqual([]);
    expect(validateTaskSupportItem(draft(tensePayload, tenseKey))).toEqual([]);
  });
  it("refuses a falsely generative claim: the answer is in the prompt, the chips, or a shown model", () => {
    const inPrompt = validateTaskSupportItem(draft({ ...tensePayload, prompt: "Write: 'Yesterday I went to the park.'" }, tenseKey)).map((i) => i.code);
    expect(inPrompt).toContain("answer_in_prompt");
    const ordered = validateTaskSupportItem(draft({ ...tensePayload, tokens: [{ id: "a", text: "I" }, { id: "b", text: "went" }, { id: "c", text: "to" }, { id: "d", text: "the" }, { id: "e", text: "park" }] }, tenseKey)).map((i) => i.code);
    expect(ordered).toContain("answer_in_token_order");
    const model = validateTaskSupportItem(draft({ ...tensePayload, model: { text: "Yesterday I went to the park.", shownAs: "instructional_model" } }, tenseKey)).map((i) => i.code);
    expect(model).toContain("model_overclaims_demand");
  });
  it("refuses a key smuggled into the payload and unclassified supports", () => {
    expect(validateTaskSupportItem(draft({ ...wpPayload, answer: { value: 7 } }, wpKey, "NOVA-WP@v1")).map((i) => i.code)).toContain("payload_unknown_key");
    expect(validateTaskSupportItem(draft({ ...wpPayload, supports: [...wpPayload.supports, { id: "sp-x", category: "first_step", label: "x" }] }, wpKey, "NOVA-WP@v1")).map((i) => i.code)).toContain("support_unclassified");
  });
  it("refuses read-aloud classified as instructional help, and subjects that don't teach the family", () => {
    const misclassified = { ...wpKey, supports: [{ ...wpKey.supports[0], assistanceKind: "strategy_prompt" }, wpKey.supports[1]] };
    expect(validateTaskSupportItem(draft(wpPayload, misclassified, "NOVA-WP@v1")).map((i) => i.code)).toContain("access_support_misclassified");
    expect(validateTaskSupportItem(draft({ ...tensePayload, subjects: ["science"] }, tenseKey)).map((i) => i.code)).toContain("family_not_taught_in_subject");
  });
  it("requires valid alternatives AND counterexamples that the real scorer reproduces", () => {
    const onlyPositive = { ...tenseKey, examples: [tenseKey.examples[0], tenseKey.examples[0]] };
    expect(validateTaskSupportItem(draft(tensePayload, onlyPositive)).map((i) => i.code)).toContain("no_counterexample");
    const wrong = { ...tenseKey, examples: [tenseKey.examples[0], { ...tenseKey.examples[1], expect: { verb_form: "demonstrated" } }] };
    expect(validateTaskSupportItem(draft(tensePayload, wrong)).map((i) => i.code)).toContain("example_mismatch");
  });
  it("the projected task step carries no key paths; a smuggled key is detected", () => {
    const step = {
      id: "ts", stage: "practice", kind: "teach", prompt: "p", hints: [],
      domainTask: { schema: "NOVA-WP@v1", construct: "c", scored: true, payload: wpPayload, itemRef: { itemKey: "k", version: 1 } },
    } as unknown as Step;
    expect(taskSupportKeyPaths(projectStepForClient(step))).toEqual([]);
    const leaky = { ...step, domainTask: { ...step.domainTask!, payload: { ...wpPayload, workedSolution: "12-5=7" } } } as unknown as Step;
    expect(taskSupportKeyPaths(projectStepForClient(leaky))).toEqual(["domainTask.payload.workedSolution"]);
  });
  it("language demand anchors index the original text exactly", () => {
    const text = "Before lunch, Sam had 3 more apples than Ana.";
    const a = detectLanguageDemands(text, "en");
    for (const x of a.anchors) expect(text.slice(x.start, x.end)).toBe(x.text);
    expect(a.demands).toEqual(expect.arrayContaining(["temporal", "comparative"]));
  });
});

describe("vocabulary twins", () => {
  it("content-pack evidence claims are lesson-shell task demands", () => {
    for (const d of EVIDENCE_DEMANDS) expect(TASK_DEMANDS).toContain(d);
    expect(TASK_DEMANDS.filter((d) => !(EVIDENCE_DEMANDS as readonly string[]).includes(d))).toEqual(["access_support"]);
  });
});
