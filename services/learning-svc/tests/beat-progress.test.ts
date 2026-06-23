/**
 * Tests for the beat-progress cursor merge — the durable record of how far a
 * learner got through a lesson's beats (resume + analytics).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeBeatProgress } from "../src/services/beat-progress.js";

const now = "2026-06-23T00:00:00.000Z";

test("starts a fresh cursor from the first capture", () => {
  const p = mergeBeatProgress(undefined, { beatId: "teach-1", beatIndex: 0, correct: true }, now);
  assert.equal(p.lastBeatIndex, 0);
  assert.deepEqual(p.completedBeatIds, ["teach-1"]);
  assert.equal(p.captures, 1);
  assert.equal(p.correctCount, 1);
});

test("advances the cursor and de-dupes beat ids across captures", () => {
  let p = mergeBeatProgress(undefined, { beatId: "teach-1", beatIndex: 0, correct: false }, now);
  p = mergeBeatProgress(p, { beatId: "teach-1", beatIndex: 0, correct: true }, now); // retry, same beat
  p = mergeBeatProgress(p, { beatId: "check-1", beatIndex: 1, correct: true }, now);
  assert.equal(p.lastBeatIndex, 1);
  assert.deepEqual(p.completedBeatIds, ["teach-1", "check-1"]);
  assert.equal(p.captures, 3);
  assert.equal(p.correctCount, 2);
});

test("never regresses lastBeatIndex on an out-of-order capture", () => {
  let p = mergeBeatProgress(undefined, { beatId: "b2", beatIndex: 2 }, now);
  p = mergeBeatProgress(p, { beatId: "b1", beatIndex: 1 }, now);
  assert.equal(p.lastBeatIndex, 2);
});

test("tolerates a missing/garbled payload", () => {
  const p = mergeBeatProgress(undefined, undefined, now);
  assert.equal(p.captures, 1);
  assert.equal(p.lastBeatIndex, -1);
  assert.deepEqual(p.completedBeatIds, []);
});
