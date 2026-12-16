import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyMasteryOutcome } from "../src/services/adaptive-lesson-planner.js";
import { tallyStudioMasterySteps } from "../src/routes/lesson-studio-journey.js";

describe("S1 (#607 finding 7): studio rung-1 hinted steps never classify as mastered_independent", () => {
  it("counts hints on non-counted scored steps so outcome is mastered_with_support, not mastered_independent", () => {
    const scoredSteps = [
      { occurrenceId: "occ-1", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-2", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-3", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-4", status: "independent" as const, counts: true, hintUsed: false },
      // Hinted step with counts=false (e.g. submitted / criteria_not_met):
      // previously `hinted` stayed 0, so ratio=4/5 (0.8) classified as mastered_independent.
      { occurrenceId: "occ-5", status: "submitted" as const, counts: false, hintUsed: true },
    ];

    const tally = tallyStudioMasterySteps(scoredSteps);
    assert.deepEqual(tally, { scored: 5, counted: 4, supported: 0, hinted: 1 });

    const outcome = classifyMasteryOutcome({
      correct: tally.counted - tally.supported,
      attempted: tally.scored,
      supports: tally.supported,
      hints: tally.hinted,
      scaffoldRung: 1,
      isBridgeSkill: false,
      accessibilityFallbackEvents: 0,
    });
    assert.equal(outcome, "mastered_with_support");
  });

  it("still classifies unhinted, unsupported rung-1 studio completion (>= 0.8) as mastered_independent", () => {
    const scoredSteps = [
      { occurrenceId: "occ-1", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-2", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-3", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-4", status: "independent" as const, counts: true, hintUsed: false },
      { occurrenceId: "occ-5", status: "submitted" as const, counts: false, hintUsed: false },
    ];

    const tally = tallyStudioMasterySteps(scoredSteps);
    assert.deepEqual(tally, { scored: 5, counted: 4, supported: 0, hinted: 0 });

    const outcome = classifyMasteryOutcome({
      correct: tally.counted - tally.supported,
      attempted: tally.scored,
      supports: tally.supported,
      hints: tally.hinted,
      scaffoldRung: 1,
      isBridgeSkill: false,
      accessibilityFallbackEvents: 0,
    });
    assert.equal(outcome, "mastered_independent");
  });
});
