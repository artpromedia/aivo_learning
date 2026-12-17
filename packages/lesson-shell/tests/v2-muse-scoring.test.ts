import { describe, expect, it } from "vitest";
import {
  planLessonActivities,
  planLessonActivitiesV2,
  validateMuseStepV2,
  validateV2ActivityPlan,
} from "../src/generated-activity.js";

describe("D7-B6: Muse V2 unscored alternative (s7 stays unscored, masteryDelta 0)", () => {
  it("rejects keyed s7 and non-zero masteryDelta on V2 Muse steps", () => {
    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s7",
        scoring: "unscored",
        masteryDelta: 0,
      }),
    ).toEqual([]);

    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s7",
        scoring: "keyed",
        masteryDelta: 0,
      }).length,
    ).toBeGreaterThan(0);

    expect(
      validateMuseStepV2({
        tutorSlug: "muse",
        slotId: "s7",
        scoring: "unscored",
        masteryDelta: 6,
      }).length,
    ).toBeGreaterThan(0);
  });

  it("plans V2 Muse s7 as unscored reflect and rejects keyed s7 in V2 Muse plans while leaving V1 Muse unchanged", () => {
    const v1Muse = planLessonActivities({
      tutorSlug: "muse",
      gradeTarget: "5",
      accessClass: "standard",
      objectiveTexts: ["Create a two-value shading study"],
      seed: 1,
    });
    const v1S7 = v1Muse.slots.find((s) => s.id === "s7");
    expect(v1S7).toBeDefined();
    expect(v1Muse.contractVersion).toBe("generated-activity/v1");

    const v2Muse = planLessonActivitiesV2({
      tutorSlug: "muse",
      gradeTarget: "5",
      accessClass: "standard",
      objectiveTexts: ["Create a two-value shading study"],
      seed: 1,
    });
    expect(v2Muse.eligibleForV2).toBe(true);
    if (v2Muse.eligibleForV2) {
      expect(validateV2ActivityPlan(v2Muse.plan, "muse")).toEqual([]);
      const v2S7 = v2Muse.plan.slots.find((s) => s.id === "s7");
      expect(v2S7?.kind).toBe("reflect");

      // Mutating s7 to a keyed carrier (mcq) must be rejected by validateV2ActivityPlan
      const keyedS7Plan = {
        ...v2Muse.plan,
        slots: v2Muse.plan.slots.map((s) => (s.id === "s7" ? { ...s, kind: "mcq" as const } : s)),
      };
      expect(validateV2ActivityPlan(keyedS7Plan, "muse").length).toBeGreaterThan(0);
    }
  });
});
