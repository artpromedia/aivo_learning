import assert from "node:assert/strict";
import { test } from "node:test";
import { missingStageFixtureInputs, STAGE_FIXTURE_INPUTS } from "../../scripts/stage-fixture-inputs.mjs";

test("ordinary lanes do not require opt-in stage cohort fixtures", () => {
  assert.deepEqual(missingStageFixtureInputs([], {}), []);
  assert.deepEqual(missingStageFixtureInputs(["learner-stage-today.yaml"], {}), []);
});

test("selected stage flows reject absent and blank fixture inputs without exposing values", () => {
  assert.deepEqual(missingStageFixtureInputs(["learner-stage-v1.yaml"], {}), STAGE_FIXTURE_INPUTS);
  assert.deepEqual(missingStageFixtureInputs([".maestro/flows/learner-stage-v1.yaml"], {
    MAESTRO_STAGE_TASK_ID: "fixture-task", MAESTRO_STAGE_WRONG_OPTION: " ",
  }), ["MAESTRO_STAGE_WRONG_OPTION", "MAESTRO_STAGE_CORRECT_OPTION"]);
});

test("selected stage flows accept a complete explicit fixture configuration", () => {
  const env = Object.fromEntries(STAGE_FIXTURE_INPUTS.map((name) => [name, `fixture-${name}`]));
  assert.deepEqual(missingStageFixtureInputs(["learner-stage-v1"], env), []);
});
