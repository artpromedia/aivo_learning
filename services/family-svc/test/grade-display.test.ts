/**
 * gradeBandLabel — idempotent grade rendering for family surfaces.
 *
 * learners.gradeLevel is heterogeneous by design ("4" from district CSV,
 * "Grade 4" from the web BFF band map / @aivo/scoring scheme labels, "PreK",
 * "Grade R"). The 2026-08-21 Mobile E2E fixture-health failures were the
 * detail route double-prefixing stored "Grade 4" into "Grade Grade 4"; this
 * pins the contract the render sites now share (mirror of the client rule in
 * apps/mobile/src/presentation.ts). Pure function — no DB.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { gradeBandLabel, isGradeSource } from "../src/lib/grade-display.js";

test("bare numerals gain exactly one prefix", () => {
  assert.equal(gradeBandLabel("4"), "Grade 4");
  assert.equal(gradeBandLabel("10"), "Grade 10");
  assert.equal(gradeBandLabel(" 7 "), "Grade 7");
  assert.equal(gradeBandLabel("4th"), "Grade 4");
});

test("already-prefixed values are NOT prefixed again", () => {
  assert.equal(gradeBandLabel("Grade 4"), "Grade 4");
  assert.equal(gradeBandLabel("grade 9"), "Grade 9");
});

test("corrupt double-prefixed rows render sane (the fixture-health regression)", () => {
  assert.equal(gradeBandLabel("Grade Grade 4"), "Grade 4");
  assert.equal(gradeBandLabel("Grade Grade Grade 4"), "Grade 4");
});

test("non-numeric rungs keep at most a single prefix", () => {
  assert.equal(gradeBandLabel("Grade R"), "Grade R");
  assert.equal(gradeBandLabel("PreK"), "PreK");
  assert.equal(gradeBandLabel("Kindergarten"), "Kindergarten");
});

test("absence renders as absence, never a fabricated label", () => {
  assert.equal(gradeBandLabel(null), "");
  assert.equal(gradeBandLabel(undefined), "");
  assert.equal(gradeBandLabel(""), "");
  assert.equal(gradeBandLabel("   "), "");
  assert.equal(gradeBandLabel("Grade "), "");
});

test("D11: only the six recorded grade sources are known; anything else is unknown", () => {
  for (const v of ["suggested_auto", "suggested_confirmed", "parent_selected", "parent_override", "legacy_band", "legacy_default"]) {
    assert.equal(isGradeSource(v), true, v);
  }
  for (const v of [null, undefined, "", "made_up", "PARENT_SELECTED", 1]) assert.equal(isGradeSource(v), false, String(v));
});
