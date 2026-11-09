/**
 * D01 entry-check policy — pure-unit tests (no DB): EC-MUSIC@v1 registry
 * shape, the honest unavailable answer for unregistered domains, and the
 * server-side rhythm_timing rubric (median |offset-latency| <= 120ms,
 * >=3 taps; anything else inconclusive).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { EC_MUSIC_V1, entryCheckPolicyFor, scoreRhythmTiming } from "../src/services/entry-check/policy.js";

test("registry: music is covered; other domains return null (caller answers unavailable)", () => {
  assert.equal(entryCheckPolicyFor("music")?.version, "EC-MUSIC@v1");
  assert.equal(entryCheckPolicyFor("math"), null);
  assert.equal(entryCheckPolicyFor("swimming"), null);
});

test("EC-MUSIC@v1 cadence: bound 5, <=2 inconclusive retries, 3 packaged constructs", () => {
  assert.equal(EC_MUSIC_V1.bound, 5);
  assert.equal(EC_MUSIC_V1.maxInconclusiveRetriesPerOpportunity, 2);
  const ids = EC_MUSIC_V1.constructs.map((c) => c.constructId);
  assert.deepEqual(ids, ["rhythm_timing", "rhythm_notation", "pitch_discrimination"]);
  assert.equal(EC_MUSIC_V1.constructs.find((c) => c.constructId === "pitch_discrimination")?.qualified, false);
});

test("rhythm timing: latency-adjusted median <= 120ms is correct, else incorrect", () => {
  assert.equal(scoreRhythmTiming([48, 52, 50, 49], 10), true);   // median 40
  assert.equal(scoreRhythmTiming([500, 600, 550], 10), false);   // median ~540
  assert.equal(scoreRhythmTiming([-100, 100, 0], 0), true);      // |.| median 100
});

test("rhythm timing inconclusive: missing latency or fewer than 3 taps", () => {
  assert.equal(scoreRhythmTiming([10, 20, 30], null), null);
  assert.equal(scoreRhythmTiming([10, 20], 5), null);
  assert.equal(scoreRhythmTiming([], 5), null);
});
