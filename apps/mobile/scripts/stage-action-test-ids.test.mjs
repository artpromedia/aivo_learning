import { test } from "node:test";
import assert from "node:assert/strict";
import { stageActionTestIds } from "./stage-action-test-ids.mjs";

test("StageAction forwards literal and parameterized action IDs", () => {
  assert.deepEqual(stageActionTestIds('<StageAction preferences={p} actionId="stage-submit" /><StageAction actionId={`stage-choice-${option.id}`} />'), { ids: ["stage-submit"], prefixes: ["stage-choice-"] });
});
test("empty source has no action IDs", () => {
  assert.deepEqual(stageActionTestIds(""), { ids: [], prefixes: [] });
});
test("unrelated components and malformed declarations do not register IDs", () => {
  assert.deepEqual(stageActionTestIds('<Other actionId="missing" /><StageAction actionId={unknown} /><StageAction actionId=>'), { ids: [], prefixes: [] });
});
