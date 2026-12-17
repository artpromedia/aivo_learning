import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  V2_MAX_SELECTION_SLOTS,
  planLessonActivitiesV2,
  selectionSlotCount,
  validateV2SelectionCap,
} from "../src/generated-activity.js";

interface FixtureCase {
  input: {
    tutorSlug: string;
    gradeTarget: string;
    deliveryLevel?: string;
    accessClass: "standard" | "reduced_choices" | "aac_first";
    objectiveTexts: string[];
    seed: number;
    profile: string | null;
  };
}

describe("D7-B4: Two-selection-slot cap across all 44 golden plans", () => {
  it("enforces selectionSlotCount(plan) <= 2 for all non-homework golden fixtures and keeps homework on V1", () => {
    const raw = JSON.parse(
      readFileSync(new URL("../fixtures/generated-activity-contract.json", import.meta.url), "utf8"),
    ) as { cases: FixtureCase[] };

    expect(raw.cases).toHaveLength(44);

    let v2EligibleCount = 0;
    let homeworkV1Count = 0;

    for (const entry of raw.cases) {
      const inp = entry.input;
      const result = planLessonActivitiesV2({
        tutorSlug: inp.tutorSlug,
        gradeTarget: inp.gradeTarget,
        deliveryLevel: inp.deliveryLevel,
        accessClass: inp.accessClass,
        objectiveTexts: inp.objectiveTexts,
        seed: inp.seed,
        profile: inp.profile,
      });
      if (inp.tutorSlug === "homework" || inp.profile === "homework") {
        homeworkV1Count += 1;
        expect(result.eligibleForV2).toBe(false);
        expect(result.fallbackToV1).toBe(true);
      } else {
        v2EligibleCount += 1;
        expect(result.eligibleForV2).toBe(true);
        expect(result.plan.contractVersion).toBe("generated-activity/v2");
        expect(selectionSlotCount(result.plan)).toBeLessThanOrEqual(V2_MAX_SELECTION_SLOTS);
        expect(validateV2SelectionCap(result.plan)).toEqual([]);
      }
    }

    expect(v2EligibleCount).toBe(38);
    expect(homeworkV1Count).toBe(6);
  });

  it("rejects any V2 plan with > 2 selection slots or planner-disabled tags", () => {
    const result = planLessonActivitiesV2({
      objectiveTexts: ["Add fractions with like denominators"],
      gradeTarget: "4",
      tutorSlug: "nova",
      accessClass: "standard",
      seed: 1,
    });
    expect(result.eligibleForV2).toBe(true);
    const badPlan = {
      ...result.plan,
      slots: result.plan.slots.map((slot) =>
        slot.id === "s2" || slot.id === "s4" || slot.id === "s5"
          ? { ...slot, template: { id: "choose-answer", version: 1 } }
          : slot,
      ),
    };
    expect(selectionSlotCount(badPlan)).toBe(3);
    const problems = validateV2SelectionCap(badPlan);
    expect(problems.some((p) => p.includes("selection"))).toBe(true);

    const disabledTagPlan = {
      ...result.plan,
      slots: result.plan.slots.map((slot) =>
        slot.id === "s5" ? { ...slot, template: { id: "first-then", version: 1 } } : slot,
      ),
    };
    const disabledProblems = validateV2SelectionCap(disabledTagPlan);
    expect(disabledProblems.some((p) => p.includes("first-then@1"))).toBe(true);
  });
});
