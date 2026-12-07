/**
 * SF5 / SL2 (special-needs DV15): with fluency_support, stutter repetitions
 * and pauses never lower the accuracy score, correctness is judged on the
 * words the child intended, and repetitions are reported separately.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { collapseDisfluencies, scoreAgainstTarget } from "../src/routes/evaluate.js";

const asr = (text: string) =>
  ({ status: "ok", provider: "test", transcript: { text, language: "en", durationMs: 4000 } }) as const;

test("collapses whole-word, part-word and sound repetitions onto the intended word", () => {
  assert.deepEqual(collapseDisfluencies(["the", "the", "cat", "sat"]), { intended: ["the", "cat", "sat"], repetitions: 1 });
  assert.deepEqual(collapseDisfluencies(["c-c-cat", "sat"]), { intended: ["cat", "sat"], repetitions: 2 });
  assert.deepEqual(collapseDisfluencies(["ca", "cat", "sat"]), { intended: ["cat", "sat"], repetitions: 1 });
  assert.deepEqual(collapseDisfluencies(["well-known"]), { intended: ["well-known"], repetitions: 0 });
});

test("stutter repetitions do not lower accuracy or fluency under fluency support", () => {
  const fluent = scoreAgainstTarget(asr("the cat sat on the mat"), "the cat sat on the mat", { fluencySupport: true });
  const stutter = scoreAgainstTarget(
    asr("the the c-c-cat s sat on on the mat"),
    "the cat sat on the mat",
    { fluencySupport: true },
  );
  assert.equal(stutter.scores.pronunciation, fluent.scores.pronunciation);
  assert.equal(stutter.scores.fluency, fluent.scores.fluency);
  assert.deepEqual(stutter.fluencySupport, { applied: true, repetitions: 5 });
});

test("a long pause does not lower any score under fluency support", () => {
  const fluent = scoreAgainstTarget(asr("I want a drink"), "I want a drink", { fluencySupport: true });
  const paused = scoreAgainstTarget(asr("I want ... ... a drink"), "I want a drink", { fluencySupport: true });
  assert.equal(paused.scores.pronunciation, fluent.scores.pronunciation);
  assert.equal(paused.scores.fluency, fluent.scores.fluency);
});

test("a wrong word is still wrong under fluency support", () => {
  const r = scoreAgainstTarget(asr("the the dog sat"), "the cat sat", { fluencySupport: true });
  assert.ok((r.scores.pronunciation ?? 100) < 95);
});

test("without fluency support the repetition-aware scoring is unchanged", () => {
  const r = scoreAgainstTarget(asr("the the c-c-cat sat"), "the cat sat");
  const fluent = scoreAgainstTarget(asr("the cat sat"), "the cat sat");
  assert.ok((r.scores.fluency ?? 0) < (fluent.scores.fluency ?? 0));
  assert.equal(r.fluencySupport, undefined);
});

test("a target that itself repeats a word keeps its repetitions", () => {
  const r = scoreAgainstTarget(asr("I want"), "I I I want", { fluencySupport: true });
  const full = scoreAgainstTarget(asr("I I I want"), "I I I want", { fluencySupport: true });
  assert.ok((r.scores.fluency ?? 100) < (full.scores.fluency ?? 0));
});
