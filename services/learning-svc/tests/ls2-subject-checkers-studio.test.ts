/**
 * LS2 — a compose step whose host key names a subject-native checker gets an
 * automatic verdict and feedback specific to the work (what is right, the
 * first fix, one hint) instead of waiting for adult review.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreStudioStep } from "../src/services/lesson-studio-work.js";
import { STUDIO_HOST_KEY_CONTRACT, type StudioHostKey } from "../src/services/lesson-studio-plan.js";

const studio = {
  tool: "compose",
  options: [{ id: "o1", label: "Your answer" }],
} as unknown as Parameters<typeof scoreStudioStep>[0];

const work = (text: string) => ({ fields: { o1: text } }) as unknown as Parameters<typeof scoreStudioStep>[1];

const key = (subject: StudioHostKey["subject"]): StudioHostKey => ({ contract: STUDIO_HOST_KEY_CONTRACT, subject });

test("math equivalence scores an equivalent form as met", () => {
  const score = scoreStudioStep(studio, work("0.75"), key({ kind: "math_equivalence", accept: ["3/4"] }), null);
  assert.deepEqual([score.scorer, score.scorer && score.outcome], ["subject-checker/1", "met"]);
});

test("a misconception gets feedback that names it, and the step can be revised", () => {
  const k = key({ kind: "math_equivalence", accept: ["3/4"], operands: ["1/2", "1/4"], operation: "add" });
  const wrong = scoreStudioStep(studio, work("2/6"), k, null);
  assert.equal(wrong.scorer && wrong.outcome, "not_met");
  assert.match(wrong.scorer ? wrong.feedback ?? "" : "", /denominators/);
  assert.deepEqual(wrong.scorer ? wrong.subject : null, {
    misconception: "added_denominators",
    revisionPrompt: "You added the bottoms (denominators) too. Find a common denominator, then add only the tops.",
  });
  const revised = scoreStudioStep(studio, work("3/4"), k, null);
  assert.equal(revised.scorer && revised.outcome, "met");
});

test("science CER and world-language phrases are checked natively", () => {
  const cer = scoreStudioStep(studio, work("It dissolves faster in hot water."), key({ kind: "science_cer", claimTerms: ["faster"], evidence: [42], conceptTerms: ["particles"] }), null);
  assert.equal(cer.scorer && cer.outcome, "not_met");
  assert.match(cer.scorer ? cer.feedback ?? "" : "", /data/);
  const phrase = scoreStudioStep(studio, work("como estas"), key({ kind: "language_acceptance", accept: ["¿Cómo estás?"] }), null);
  assert.match(phrase.scorer ? phrase.feedback ?? "" : "", /accents/);
});

test("blank work and a step without a key are not scored", () => {
  assert.equal(scoreStudioStep(studio, work("  "), key({ kind: "math_equivalence", accept: ["1"] }), null).scorer, null);
  assert.equal(scoreStudioStep(studio, work("3/4"), null, null).scorer, null);
});
