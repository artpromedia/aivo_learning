/**
 * Unit tests for the baseline difficulty calibration. Pins that difficulty is
 * derived (not uniform): authored IRT wins, else a grade-band-distance proxy
 * makes above-grade items harder and below-grade items easier.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  difficultyForItem,
  gradeToOrdinal,
  GRADE_BAND_SLOPE,
} from "../src/services/baseline-difficulty.js";

test("gradeToOrdinal parses K / PK / digits / 'Grade N'", () => {
  assert.equal(gradeToOrdinal("K"), 0);
  assert.equal(gradeToOrdinal("PK"), -1);
  assert.equal(gradeToOrdinal("PRE_K"), -1);
  assert.equal(gradeToOrdinal("3"), 3);
  assert.equal(gradeToOrdinal("Grade 5"), 5);
  assert.equal(gradeToOrdinal("12"), 12);
  assert.equal(gradeToOrdinal("banana"), null);
  assert.equal(gradeToOrdinal("13"), null);
  assert.equal(gradeToOrdinal(null), null);
});

test("above-grade items are harder than on-grade, below-grade easier (grade-band proxy)", () => {
  const onGrade = difficultyForItem({ skillId: "ccss-math.3.OA.A.1", learnerGradeBand: "3" });
  const above = difficultyForItem({ skillId: "ccss-math.5.NF.A.1", learnerGradeBand: "3" });
  const below = difficultyForItem({ skillId: "ccss-math.K.CC.B.5", learnerGradeBand: "3" });

  assert.equal(onGrade.source, "grade_band_proxy");
  assert.ok(Math.abs(onGrade.difficulty) < 1e-9, `on-grade should be ~0, got ${onGrade.difficulty}`);
  assert.ok(above.difficulty > onGrade.difficulty, "above-grade harder");
  assert.ok(below.difficulty < onGrade.difficulty, "below-grade easier");
  // 2 grades above → 2 * slope.
  assert.ok(Math.abs(above.difficulty - 2 * GRADE_BAND_SLOPE) < 1e-9);
});

test("unknown item grade falls back to on-level (not fabricated)", () => {
  const d = difficultyForItem({ skillId: "speech.greeting.turn-taking", learnerGradeBand: "3" });
  assert.equal(d.difficulty, 0);
  assert.equal(d.source, "default");
});

test("authored IRT parameters win over the grade-band proxy", () => {
  const d = difficultyForItem({
    skillId: "ccss-math.3.OA.A.1",
    learnerGradeBand: "3",
    authoredIrt: { b: 1.4, a: 1.3 },
  });
  assert.equal(d.difficulty, 1.4);
  assert.equal(d.discrimination, 1.3);
  assert.equal(d.source, "authored_irt");
});

test("difficulty is clamped to a sane logit range", () => {
  const hi = difficultyForItem({ skillId: "x.3.y", authoredIrt: { b: 99 } });
  assert.equal(hi.difficulty, 3);
  // Big grade gap also clamps.
  const far = difficultyForItem({ skillId: "ccss-math.12.X", learnerGradeBand: "K" });
  assert.ok(far.difficulty <= 3 && far.difficulty > 0);
});

test("unknown learner grade anchors the spread to K instead of collapsing", () => {
  const k = difficultyForItem({ skillId: "ccss-math.K.CC.B.5" });
  const g5 = difficultyForItem({ skillId: "ccss-math.5.NF.A.1" });
  assert.equal(k.difficulty, 0);
  assert.ok(g5.difficulty > k.difficulty, "upper-grade item harder even without a learner grade");
});

test("calibration is deterministic", () => {
  const a = difficultyForItem({ skillId: "ccss-math.4.NBT.A.1", learnerGradeBand: "2" });
  const b = difficultyForItem({ skillId: "ccss-math.4.NBT.A.1", learnerGradeBand: "2" });
  assert.deepEqual(a, b);
});
