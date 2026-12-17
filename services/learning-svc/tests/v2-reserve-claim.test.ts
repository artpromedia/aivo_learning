import assert from "node:assert/strict";
import { test } from "node:test";
import { planLessonActivities, planLessonActivitiesV2 } from "@aivo/lesson-shell";
import {
  reserveRowEligibleForV2,
  resolveReserveExperienceVersion,
} from "../src/services/lesson-reserve.js";

test("D7-B4: V2 reserve claim rejects V1 rows and >2 selection plans, and falls back to V1 pinning without mutating the row", () => {
  const v1Plan = planLessonActivities({
    tutorSlug: "nova",
    gradeTarget: "7",
    accessClass: "standard",
    objectiveTexts: ["Solve two-step equations"],
    seed: 1,
  });

  const v1Row = { activityPlan: v1Plan };
  const snapshotBefore = JSON.stringify(v1Row);
  assert.equal(reserveRowEligibleForV2(v1Row), false);
  assert.equal(resolveReserveExperienceVersion("v2", v1Row), "v1");
  // Row must never be mutated or trimmed in place
  assert.equal(JSON.stringify(v1Row), snapshotBefore);

  const v2Result = planLessonActivitiesV2({
    tutorSlug: "nova",
    gradeTarget: "7",
    accessClass: "standard",
    objectiveTexts: ["Solve two-step equations"],
    seed: 1,
  });
  assert.equal(v2Result.eligibleForV2, true);
  if (v2Result.eligibleForV2) {
    const v2Row = { activityPlan: v2Result.plan };
    assert.equal(reserveRowEligibleForV2(v2Row), true);
    assert.equal(resolveReserveExperienceVersion("v2", v2Row), "v2");
    assert.equal(resolveReserveExperienceVersion("v1", v2Row), "v1");
  }
});
