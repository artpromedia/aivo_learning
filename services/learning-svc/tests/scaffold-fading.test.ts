/**
 * Scaffold fading (Phase 3, G3): supports fade slowly with earned
 * independence and return immediately on struggle.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyScaffoldEvidence,
  initialScaffoldLevel,
  scaffoldLevelFor,
  type ScaffoldLevels,
} from "../src/services/scaffold-fading.js";

const NOW = new Date("2026-07-04T12:00:00Z");
const OPTS = { difficultyBand: "below_grade", now: NOW };

const session = (skillCode: string, opts: { correct: number; attempted: number; supports?: number }) => [
  { skillCode, attempted: opts.attempted, correct: opts.correct, supports: opts.supports ?? 0 },
];

test("below-grade learners start at level 2, others at level 1", () => {
  assert.equal(initialScaffoldLevel("below_grade"), 2);
  assert.equal(initialScaffoldLevel("approaching_grade"), 1);
  assert.equal(initialScaffoldLevel("on_grade"), 1);
});

test("two consecutive independent sessions fade one rung — one is not enough", () => {
  const one = applyScaffoldEvidence({}, session("s", { correct: 5, attempted: 5 }), OPTS);
  assert.equal(one.next["s"]!.level, 2);
  assert.equal(one.changes.length, 0);
  const two = applyScaffoldEvidence(one.next, session("s", { correct: 4, attempted: 5 }), OPTS);
  assert.equal(two.next["s"]!.level, 1);
  assert.deepEqual(two.changes, [{ skillCode: "s", from: 2, to: 1 }]);
});

test("a support outcome restores a rung immediately and resets the streak", () => {
  const faded: ScaffoldLevels = { s: { level: 1, streak: 1, updatedAt: NOW.toISOString() } };
  const { next, changes } = applyScaffoldEvidence(
    faded,
    session("s", { correct: 1, attempted: 3, supports: 2 }),
    OPTS,
  );
  assert.equal(next["s"]!.level, 2);
  assert.equal(next["s"]!.streak, 0);
  assert.deepEqual(changes, [{ skillCode: "s", from: 1, to: 2 }]);
});

test("a mixed session (below the fade bar, no supports) just resets the streak", () => {
  const state: ScaffoldLevels = { s: { level: 2, streak: 1, updatedAt: NOW.toISOString() } };
  const { next, changes } = applyScaffoldEvidence(state, session("s", { correct: 2, attempted: 4 }), OPTS);
  assert.equal(next["s"]!.level, 2);
  assert.equal(next["s"]!.streak, 0);
  assert.equal(changes.length, 0);
});

test("level never fades below 0 and never restores above 3", () => {
  const zero: ScaffoldLevels = { s: { level: 0, streak: 1, updatedAt: NOW.toISOString() } };
  const fadedMore = applyScaffoldEvidence(zero, session("s", { correct: 5, attempted: 5 }), OPTS);
  assert.equal(fadedMore.next["s"]!.level, 0);
  const full: ScaffoldLevels = { s: { level: 3, streak: 0, updatedAt: NOW.toISOString() } };
  const restoredMore = applyScaffoldEvidence(full, session("s", { correct: 0, attempted: 2, supports: 2 }), OPTS);
  assert.equal(restoredMore.next["s"]!.level, 3);
});

test("scaffoldLevelFor falls back to the band-derived initial rung", () => {
  assert.equal(scaffoldLevelFor(null, "s", "below_grade"), 2);
  assert.equal(scaffoldLevelFor({}, "s", "on_grade"), 1);
  assert.equal(
    scaffoldLevelFor({ s: { level: 0, streak: 0, updatedAt: NOW.toISOString() } }, "s", "below_grade"),
    0,
  );
});
