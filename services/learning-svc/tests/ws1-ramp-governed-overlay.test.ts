/**
 * WS1.5 & WS1.3 — Verify ramp currentProfile uses alignmentWithGovernedPlacements
 * (governed adult-approved placement overlay rather than raw alignment), and
 * verify grade-target fallback metrics & notices in adaptive-lesson-planner.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildMasterySignals,
  buildRampCurrentProfile,
} from "../src/services/mastery-signal-emitter.js";
import {
  getGradeTargetFallbackCounts,
  planAdaptiveLesson,
  resetGradeTargetFallbackCounts,
} from "../src/services/adaptive-lesson-planner.js";

test("WS1.5: buildRampCurrentProfile prefers adult-approved governed placement over raw curriculum_alignment", () => {
  // Raw alignment still says math is at grade 6 (v1 placement), while an
  // adult-approved revision updated math to grade 4.
  const rawAlignment = {
    grade_band: "7",
    delivery_level: "6",
    delivery_levels: { math: "6", reading: "7" },
    delivery_levels_status: { math: "sufficient", reading: "sufficient" },
  };
  const academicPlacements = {
    math: { currentInstructionalLevel: "4", sufficiency: { level: "sufficient" } },
  };

  const rampProfile = buildRampCurrentProfile({
    rawAlignment,
    academicPlacements,
    learnerGradeLevel: "7",
    baselineCompletedAt: "2026-11-20T00:00:00.000Z",
  });

  assert.equal(rampProfile.gradeBand, "7");
  assert.equal(rampProfile.deliveryLevels?.math, "4");
  assert.equal(rampProfile.deliveryLevels?.reading, "7");
  assert.equal(rampProfile.baselineCompletedAt, "2026-11-20T00:00:00.000Z");
});

test("WS1.4: buildMasterySignals tags skillGradeBand and classifies grade-3 mastery below grade-4 delivery as approaching", () => {
  const signals = buildMasterySignals([
    {
      skillId: "math-g3-add",
      subjectId: "math",
      subjectKey: "math",
      skillGradeBand: "3",
      deliveryBand: "4",
      before: 0.6,
      after: 0.92,
    },
    {
      skillId: "math-g4-frac",
      subjectId: "math",
      subjectKey: "math",
      skillGradeBand: "4",
      deliveryBand: "4",
      before: 0.6,
      after: 0.85,
    },
  ]);

  assert.equal(signals[0]?.metadata.skillGradeBand, "3");
  assert.equal(signals[0]?.metadata.levelAfter, "approaching");
  assert.equal(signals[1]?.metadata.skillGradeBand, "4");
  assert.equal(signals[1]?.metadata.levelAfter, "on_grade_level");
});

test("WS1.3: planAdaptiveLesson emits fallback counter and surfaces measurementNotice when placement is missing", () => {
  resetGradeTargetFallbackCounts();
  const plan = planAdaptiveLesson({
    subject: "math",
    alignment: { grade_band: "7" }, // no placement yet
    learnerGradeLevel: "7",
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set(),
    recentSkillIds: new Set(),
  });
  assert.ok(plan, "plan should resolve with explicit fallback notice");
  assert.equal(plan.targets.levelMeasured, false);
  assert.equal(plan.targets.fallbackReason, "alignment_without_placement");
  assert.equal(plan.targets.measurementNotice, "level_not_yet_measured");
  assert.equal(getGradeTargetFallbackCounts().alignment_without_placement, 1);
});
