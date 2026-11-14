/**
 * K-T3 — language services in learning-svc (pure; no database).
 *
 *  - The answer locale is read from the fields the lesson already carries.
 *  - The banked NOVA-RATIO scorer reads a typed cell in that locale.
 *  - Lesson generation forwards a response language only when it is not
 *    English, so English requests stay byte-identical.
 *  - The scratch-pad recognizer forwards a locale to the shared matcher.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { answerNumeralLocale } from "../src/services/answer-locale.js";
import { DOMAIN_SCORERS } from "../src/services/domain-scorers.js";
import { chatWithTutor, generateLessonContent } from "../src/services/content-generator.js";
import { resolveLeveledTemplate, type LeveledCell, type ScriptStore } from "../src/services/lesson-script-generator.js";
import { recognizeSnapshot } from "../src/services/scratch-pad-recognizer.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("answer locale: lesson.languages first, then the serve's languageContext, else nothing", () => {
  assert.deepEqual(answerNumeralLocale(null, null), {});
  assert.deepEqual(answerNumeralLocale({ steps: [] }, { languageContext: { instructionLanguage: "en", responseLanguage: "en" } }), {
    answerLocale: "en",
    inputLocale: "en",
  });
  assert.deepEqual(
    answerNumeralLocale(
      { languages: { uiLocale: "es", instructionLanguage: "de", targetLanguage: null, responseLanguage: "de" } },
      { languageContext: { instructionLanguage: "en", responseLanguage: "en" } },
    ),
    { answerLocale: "de", inputLocale: "de" },
  );
  // A UI locale never becomes the answer locale.
  assert.deepEqual(answerNumeralLocale({ languages: { uiLocale: "fr" } }, null), {});
  // Unsupported or malformed tags read as absent (English path).
  assert.deepEqual(answerNumeralLocale({ languages: { instructionLanguage: "xx", responseLanguage: 7 } }, null), {});
  assert.deepEqual(answerNumeralLocale(null, { languageContext: { instructionLanguage: "pt-BR" } }), { answerLocale: "pt" });
});

test("NOVA-RATIO: English reads a typed cell through the safe rational reader; locale commas and prose stay incorrect", () => {
  // B12: 1/2, 2/4, 0.5 and .5 are one answer in an English lesson (no eval,
  // item-defined precision). What is UNCHANGED: a comma decimal is never
  // read in English, and prose is never a number.
  const s = DOMAIN_SCORERS["NOVA-RATIO@v1"]!;
  const key = { cells: { a: 0.5 }, tolerance: 0 };
  assert.equal(s({ cells: { a: 0.5 } }, key), "correct");
  assert.equal(s({ cells: { a: "0.5" } }, key), "correct");
  assert.equal(s({ cells: { a: "1/2" } }, key, { answerLocale: "en" }), "correct");
  assert.equal(s({ cells: { a: "0,5" } }, key, { answerLocale: "en" }), "incorrect");
  assert.equal(s({ cells: { a: "half" } }, key, { answerLocale: "en" }), "incorrect");
});

test("NOVA-RATIO: a German, Arabic or Hindi lesson reads the typed cell in its locale", () => {
  const s = DOMAIN_SCORERS["NOVA-RATIO@v1"]!;
  const key = { cells: { a: 0.5, b: 1234 }, tolerance: 0.01 };
  assert.equal(s({ cells: { a: "0,5", b: "1.234" } }, key, { answerLocale: "de" }), "correct");
  assert.equal(s({ cells: { a: "٠٫٥", b: 1234 } }, key, { answerLocale: "ar" }), "correct");
  assert.equal(s({ cells: { a: "०.५", b: "१,२३४" } }, key, { answerLocale: "hi" }), "correct");
  assert.equal(s({ cells: { a: "0,7", b: 1234 } }, key, { answerLocale: "de" }), "incorrect");
  // Ambiguous ("1.5" in de) is never read as a value.
  assert.equal(s({ cells: { a: 0.5, b: "1.5" } }, { cells: { a: 0.5, b: 1.5 } }, { answerLocale: "de" }), "incorrect");
});

function captureFetch(): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(JSON.stringify({ content: "{}", response: "ok", model: "fake", prompt_tokens: 1, completion_tokens: 1, quality_score: 1, quality_gate_passed: true, quality_gate_log: {} }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return bodies;
}

const GEN = {
  subject: "Mathematics",
  topic: "Fractions",
  gradeTarget: "4",
  deliveryLevel: "2",
  functioningLevel: "STANDARD",
  brainContext: {},
};

test("content generator: response_language is sent only when given; otherwise the body is unchanged", async () => {
  const bodies = captureFetch();
  await generateLessonContent(GEN);
  await generateLessonContent({ ...GEN, responseLanguage: "de" });
  await chatWithTutor({ tutorSku: "ADDON_TUTOR_MATH", learnerId: "L1", functioningLevel: "STANDARD", brainContext: {}, messages: [] });
  await chatWithTutor({ tutorSku: "ADDON_TUTOR_MATH", learnerId: "L1", functioningLevel: "STANDARD", brainContext: {}, messages: [], responseLanguage: "ar" });
  assert.equal("response_language" in bodies[0]!, false);
  assert.equal(bodies[1]!.response_language, "de");
  assert.equal("response_language" in bodies[2]!, false);
  assert.equal(bodies[3]!.response_language, "ar");
});

test("lesson-script generation never sends a response language for an English (or clamped) cell", async () => {
  const calls: unknown[] = [];
  const generate = (async (params: unknown) => {
    calls.push(params);
    return { content: "not json", model: "fake", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} };
  }) as never;
  const store: ScriptStore = { loadActive: async () => null, save: async () => ({ id: "00000000-0000-0000-0000-000000000001" }) };
  const cell: LeveledCell = {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "4.NF.2", topic: "Comparing fractions", gradeTarget: "4",
    deliveryLevel: "2", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en", accessPlanClass: "standard",
    brainContext: { learner_id: "L1", tenant_id: "T1" }, readingDemand: "4",
  };
  const log = { warn: () => {}, info: () => {} };
  const prior = process.env.AIVO_LESSON_SCRIPT_MODE;
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  try {
    await resolveLeveledTemplate(store, cell, log, generate);
    // A Spanish request is clamped to the English cell it actually is (K-T0
    // decides when Spanish is servable); English words get no Spanish label.
    await resolveLeveledTemplate(store, { ...cell, locale: "es" }, log, generate);
  } finally {
    if (prior === undefined) delete process.env.AIVO_LESSON_SCRIPT_MODE;
    else process.env.AIVO_LESSON_SCRIPT_MODE = prior;
  }
  assert.equal(calls.length, 2);
  for (const params of calls) assert.equal("responseLanguage" in (params as object), false);
});

test("scratch-pad recognizer: a typed number matches in the forwarded answer locale; no locale is unchanged", async () => {
  const snapshot = { strokes: [], objects: [{ id: "t", kind: "typed_text_block" as const, x: 0, y: 0, value: "0,5" }] };
  const base = { recognitionType: "number" as const, snapshot, expected: "0.5", learnerId: "L1" };
  assert.equal((await recognizeSnapshot(base)).result.match, false);
  assert.equal((await recognizeSnapshot({ ...base, answerLocale: "de" })).result.match, true);
});
