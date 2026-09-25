/**
 * Grade-change re-projection of a measured placement
 * (`alignmentAfterGradeChange`). assessment-svc writes the GLOBAL
 * `delivery_level_source: "baseline_theta"` for every θ-derived placement —
 * the adaptive baseline AND the legacy Discovery chapter route, whose
 * producer is named by `delivery_level_estimator` / `delivery_levels_source`
 * instead (four-area contract §5.10, §9 N-C). This file pins that contract
 * from the reader's side.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { deliveryLevelFromTheta } from "@aivo/scoring";
import { alignmentAfterGradeChange } from "../src/services/enrollment-alignment.js";

test("a Discovery-chapter placement keeps its measured θ across a grade change", () => {
  // The shape the legacy chapter route persists (assessment-svc
  // buildBaselineAlignmentPatch with source discovery_accuracy_logit).
  const current = {
    grade_band: "5",
    delivery_level: "3",
    delivery_level_source: "baseline_theta",
    delivery_level_theta: -1.2,
    delivery_level_estimator: "discovery-accuracy-logit/1",
    delivery_levels: { math: "3" },
    delivery_levels_source: "discovery_accuracy_logit",
    delivery_levels_estimator: "discovery-accuracy-logit/1",
  };
  const next = alignmentAfterGradeChange(current, "6");
  assert.ok(next);
  assert.equal(next.grade_band, "6");
  assert.equal(next.delivery_level, deliveryLevelFromTheta(-1.2, "6"));
  assert.notEqual(next.delivery_level, "6", "the measured placement is not reset to the enrolled grade");
  assert.equal(next.delivery_level_source, "baseline_theta");
  assert.equal(next.delivery_level_estimator, "discovery-accuracy-logit/1");
  assert.equal(next.delivery_levels_source, "discovery_accuracy_logit");
});

test("an enrollment-only alignment tracks the new grade", () => {
  const next = alignmentAfterGradeChange(
    { grade_band: "5", delivery_level: "5", delivery_level_source: "enrollment" },
    "6",
  );
  assert.ok(next);
  assert.equal(next.delivery_level, "6");
  assert.equal(next.delivery_level_source, "enrollment");
});
