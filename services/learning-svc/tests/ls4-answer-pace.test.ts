/**
 * LS4 (S5) — rapid-guess slow-down and revision effort signals on /answer.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { effortRewardFor, rapidGuessExemptAtServe, rapidGuessSlowdown } from "../src/services/answer-pace.js";

const base = { exemptAtServe: false, renderProfile: null, inputMode: "tap", result: "incorrect", clientMs: 600 };
const rapidWrong = { result: "incorrect", clientMs: 700, inputMode: "tap" };

test("two sub-2s wrong taps in a row get the slow-down cue", () => {
  assert.equal(rapidGuessSlowdown({ ...base, previous: rapidWrong }), true);
});

test("one rapid wrong, a slow wrong, a rapid correct or a first attempt are not flagged", () => {
  assert.equal(rapidGuessSlowdown({ ...base, previous: null }), false);
  assert.equal(rapidGuessSlowdown({ ...base, previous: { ...rapidWrong, clientMs: 4000 } }), false);
  assert.equal(rapidGuessSlowdown({ ...base, clientMs: 2500, previous: rapidWrong }), false);
  assert.equal(rapidGuessSlowdown({ ...base, result: "correct", previous: rapidWrong }), false);
  assert.equal(rapidGuessSlowdown({ ...base, clientMs: null, previous: rapidWrong }), false);
});

test("AAC, switch, partner scanning, NON_VERBAL, PRE_SYMBOLIC and extra-wait-time learners are never flagged", () => {
  for (const inputMode of ["aac", "switch", "partner", "look"]) {
    assert.equal(rapidGuessSlowdown({ ...base, inputMode, previous: rapidWrong }), false, inputMode);
  }
  assert.equal(rapidGuessSlowdown({ ...base, renderProfile: { switchScan: true }, previous: rapidWrong }), false);
  assert.equal(rapidGuessSlowdown({ ...base, renderProfile: { extraWaitTime: true }, previous: rapidWrong }), false);
  assert.equal(rapidGuessExemptAtServe({ accessClass: "aac_first" }), true);
  assert.equal(rapidGuessExemptAtServe({ functioningLevel: "NON_VERBAL" }), true);
  assert.equal(rapidGuessExemptAtServe({ functioningLevel: "pre_symbolic" }), true);
  assert.equal(rapidGuessExemptAtServe({ functioningLevel: "STANDARD", accessClass: "standard" }), false);
  assert.equal(rapidGuessSlowdown({ ...base, exemptAtServe: true, previous: rapidWrong }), false);
});

test("revising a wrong attempt into a correct one earns effort recognition", () => {
  assert.deepEqual(effortRewardFor({ result: "correct", priorAttempts: 1 })?.kind, "revised_to_correct");
  assert.equal(effortRewardFor({ result: "correct", priorAttempts: 2 })?.attemptsBeforeCorrect, 2);
  assert.equal(effortRewardFor({ result: "correct", priorAttempts: 0 }), null);
  assert.equal(effortRewardFor({ result: "incorrect", priorAttempts: 1 }), null);
});
