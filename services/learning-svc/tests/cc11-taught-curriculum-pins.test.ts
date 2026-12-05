/**
 * CC11 (audit S5): the curriculum pins a Lesson Shell row records are the
 * objective the planner taught. Pure tests of `taughtCurriculumPins`; the DB
 * path is covered in lesson-shell-curriculum.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { taughtCurriculumPins } from "../src/services/instructional-target.js";

const RESOLVER = {
  curriculumVersionId: "v-1",
  curriculumUnitId: "unit-active",
  curriculumObjectiveIds: ["obj-a", "obj-b", "obj-c"],
};

test("resolver, weekly plan and no target keep the resolver's columns", () => {
  for (const plannerTargetSource of ["resolver", "weekly_plan", "break_target", "none"] as const) {
    const pins = taughtCurriculumPins({
      provenance: RESOLVER,
      plannerTargetSource,
      canonicalForPlanner: { curriculumVersionId: "v-1", unitId: "unit-other", objectiveId: "obj-b" },
    });
    assert.deepEqual(pins, RESOLVER, plannerTargetSource);
  }
});

test("an external alignment pins its own unit and the one objective it taught", () => {
  const pins = taughtCurriculumPins({
    provenance: RESOLVER,
    plannerTargetSource: "external_alignment",
    canonicalForPlanner: { curriculumVersionId: "v-1", unitId: "unit-other", objectiveId: "obj-z" },
  });
  assert.deepEqual(pins, { curriculumVersionId: "v-1", curriculumUnitId: "unit-other", curriculumObjectiveIds: ["obj-z"] });
});

test("an alignment with no unit records no unit rather than the resolver's active one", () => {
  const pins = taughtCurriculumPins({
    provenance: RESOLVER,
    plannerTargetSource: "external_alignment",
    canonicalForPlanner: { curriculumVersionId: null, unitId: null, objectiveId: "obj-b" },
  });
  assert.deepEqual(pins, { curriculumVersionId: "v-1", curriculumUnitId: null, curriculumObjectiveIds: ["obj-b"] });
});

test("an alignment target without an objective id falls back to the resolver's columns", () => {
  for (const canonicalForPlanner of [null, { unitId: "unit-other", objectiveId: null }, { unitId: "unit-other", objectiveId: "" }]) {
    const pins = taughtCurriculumPins({ provenance: RESOLVER, plannerTargetSource: "external_alignment", canonicalForPlanner });
    assert.deepEqual(pins, RESOLVER);
  }
});
