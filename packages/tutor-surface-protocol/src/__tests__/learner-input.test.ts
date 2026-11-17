import { expect, it } from "vitest";
import { InkDraftSchema, InputPointerSchema, SpatialSceneSchema, StagePointSchema } from "../learner-input.js";
import { LEARNER_SPATIAL_PARITY_SCENES, learnerSpatialParitySnapshot } from "../learner-spatial-fixtures.js";
import { LearnerSnapshotV1Schema } from "../learner-stage-v1.js";
it.each(Object.keys(LEARNER_SPATIAL_PARITY_SCENES) as Array<keyof typeof LEARNER_SPATIAL_PARITY_SCENES>)("validates public %s fixtures without scoring fields", (kind) => {
  expect(LearnerSnapshotV1Schema.safeParse(learnerSpatialParitySnapshot(kind)).success).toBe(true);
  const scene = LEARNER_SPATIAL_PARITY_SCENES[kind];
  expect(SpatialSceneSchema.safeParse({ ...scene, answerKey: "secret" }).success).toBe(false);
  expect(SpatialSceneSchema.safeParse({ ...scene, objects: [{ ...scene.objects[0], label: "<script>bad</script>" }] }).success).toBe(false);
  expect(SpatialSceneSchema.safeParse({ ...scene, acceptedModalities: ["drag"] }).success).toBe(false);
});
it("rejects bad coordinates, unknown pointer enums, duplicate IDs and unordered sample time", () => {
  expect(StagePointSchema.safeParse({ x: Infinity, y: 0, tMs: 0 }).success).toBe(false);
  expect(StagePointSchema.safeParse({ x: 1.1, y: 0, tMs: 0 }).success).toBe(false);
  expect(InputPointerSchema.safeParse("pencil").success).toBe(false);
  const stroke = { strokeId: "one", pointer: "pen", points: [{ x: 0, y: 0, tMs: 2 }, { x: 1, y: 1, tMs: 1 }] };
  expect(InkDraftSchema.safeParse({ draftVersion: 1, strokes: [stroke] }).success).toBe(false);
  expect(InkDraftSchema.safeParse({ draftVersion: 1, strokes: [{ ...stroke, points: [] }, { ...stroke, points: [] }] }).success).toBe(false);
});
