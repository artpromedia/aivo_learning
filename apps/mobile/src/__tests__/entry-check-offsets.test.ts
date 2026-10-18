import assert from "node:assert/strict";
import { test } from "node:test";
import { medianOffsetMs, offsetsForTaps } from "../lib/entryCheckOffsets.ts";

test("offsetsForTaps maps each tap to the nearest tap beat", () => {
  // 4 lead-in beats then 4 tap beats at 750ms (80bpm), starting at t=1000.
  const beatTimes = [1000, 1750, 2500, 3250, 4000, 4750, 5500, 6250];
  const taps = [3980, 4770, 5600, 6100];
  assert.deepEqual(offsetsForTaps(taps, beatTimes, 4), [-20, 20, 100, -150]);
});

test("offsetsForTaps never matches a tap against a lead-in beat", () => {
  // Tap lands near a lead-in beat's time but must still be scored vs tap beats.
  const beatTimes = [0, 500, 1000, 1500];
  const taps = [1010];
  assert.deepEqual(offsetsForTaps(taps, beatTimes, 1), [10]);
});

test("offsetsForTaps returns rounded offsets and an empty list without taps", () => {
  const beatTimes = [0, 100];
  assert.deepEqual(offsetsForTaps([], beatTimes, 0), []);
  assert.deepEqual(offsetsForTaps([100.6], beatTimes, 0), [1]);
});

test("medianOffsetMs returns the median offset across taps", () => {
  // 4 beats; taps at -40, -20, +10, +60 ms.
  const beatTimes = [1000, 2000, 3000, 4000];
  assert.equal(medianOffsetMs([960, 1980, 3010, 4060], beatTimes), -30);
  // Odd count → middle element.
  assert.equal(medianOffsetMs([960, 1980, 3010], beatTimes), -20);
});

test("medianOffsetMs is null when there are no taps or no beats", () => {
  assert.equal(medianOffsetMs([], [1000]), null);
  assert.equal(medianOffsetMs([100], []), null);
});
