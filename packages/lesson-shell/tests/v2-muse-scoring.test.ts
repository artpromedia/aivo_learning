import { describe, expect, it } from "vitest";
import {
  scoreMuseTechniqueCheck,
  shouldWriteMasteryObservation,
  validateMuseStepV2,
} from "../src/generated-activity.js";

describe("D7-B6: Muse scoring rules (keyed_no_mastery, zero mastery delta, gentle tried feedback)", () => {
  it("rejects masteryDelta > 0 on keyed_no_mastery and on every Muse step", () => {
    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s7",
        scoring: "keyed_no_mastery",
        masteryDelta: 0,
      }),
    ).toEqual([]);

    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s7",
        scoring: "keyed_no_mastery",
        masteryDelta: 6,
      }).length,
    ).toBeGreaterThan(0);

    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s5",
        scoring: "unscored",
        masteryDelta: 1,
      }).length,
    ).toBeGreaterThan(0);

    // Non-s7 Muse steps must stay unscored
    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s5",
        scoring: "keyed",
        masteryDelta: 0,
      }).length,
    ).toBeGreaterThan(0);
  });

  it("checks structural technique order deterministically and returns gentle tried feedback (never incorrect) with 0 mastery", () => {
    expect(scoreMuseTechniqueCheck(["sketch", "wash", "detail"], ["sketch", "wash", "detail"])).toEqual({
      verdict: "matched",
      masteryDelta: 0,
    });
    expect(scoreMuseTechniqueCheck(["detail", "sketch", "wash"], ["sketch", "wash", "detail"])).toEqual({
      verdict: "tried",
      masteryDelta: 0,
    });
  });

  it("suppresses mastery_observations writes for keyed_no_mastery, unscored, and Muse", () => {
    expect(shouldWriteMasteryObservation("keyed_no_mastery", "muse")).toBe(false);
    expect(shouldWriteMasteryObservation("unscored", "muse")).toBe(false);
    expect(shouldWriteMasteryObservation("keyed", "muse")).toBe(false);
    expect(shouldWriteMasteryObservation("keyed", "nova")).toBe(true);
  });
});
