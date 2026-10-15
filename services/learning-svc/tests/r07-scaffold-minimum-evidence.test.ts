/**
 * R07 reproduction (red-team review Oct 2026): applyScaffoldEvidence on two
 * successive sessions, each attempted=1, correct=1, supports=0, reduced the
 * initial below-grade scaffold rung from 2 to 1. One item is not evidence
 * of independence; two one-item sessions are not two qualifying sessions.
 *
 * Contract after the fix (PROGRESSION_POLICY, @aivo/pedagogy): a session
 * below `fadeMinItemsPerSession` graded items is INSUFFICIENT — it neither
 * advances nor resets the streak — and a rung fades only once the streak
 * also carries `fadeMinItemsAcrossStreak` independent items.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PROGRESSION_POLICY } from "@aivo/pedagogy";
import { applyScaffoldEvidence } from "../src/services/scaffold-fading.js";

const NOW = new Date("2026-10-15T12:00:00Z");
const OPTS = { difficultyBand: "below_grade", now: NOW };
const one = (skillCode: string, correct: number, attempted: number) => [
  { skillCode, attempted, correct, supports: 0 },
];

test("R07: two one-item all-correct sessions do NOT fade a rung", () => {
  const first = applyScaffoldEvidence({}, one("s", 1, 1), OPTS);
  const second = applyScaffoldEvidence(first.next, one("s", 1, 1), OPTS);
  assert.equal(second.next["s"]!.level, 2, "rung must stay at the initial below-grade level");
  assert.deepEqual(second.changes, []);
});

test("R07: insufficient sessions neither advance nor reset an earned streak", () => {
  const earned = applyScaffoldEvidence({}, one("s", 5, 5), OPTS);
  assert.equal(earned.next["s"]!.streak, 1);
  const tiny = applyScaffoldEvidence(earned.next, one("s", 1, 1), OPTS);
  assert.equal(tiny.next["s"]!.streak, 1, "a one-item session is not evidence either way");
  assert.equal(tiny.next["s"]!.level, 2);
});

test("policy floor: fading needs the policy's minimum items per session AND across the streak", () => {
  const n = PROGRESSION_POLICY.fadeMinItemsPerSession;
  const first = applyScaffoldEvidence({}, one("s", n, n), OPTS);
  const second = applyScaffoldEvidence(first.next, one("s", n, n), OPTS);
  const total = 2 * n;
  if (total >= PROGRESSION_POLICY.fadeMinItemsAcrossStreak) {
    assert.equal(second.next["s"]!.level, 1);
  } else {
    assert.equal(second.next["s"]!.level, 2);
  }
});

test("a support outcome still restores a rung immediately, whatever the item count", () => {
  const faded = { s: { level: 1, streak: 1, updatedAt: NOW.toISOString() } };
  const r = applyScaffoldEvidence(faded, [{ skillCode: "s", attempted: 1, correct: 0, supports: 1 }], OPTS);
  assert.equal(r.next["s"]!.level, 2);
});
