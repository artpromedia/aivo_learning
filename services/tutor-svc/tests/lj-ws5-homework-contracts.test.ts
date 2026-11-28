/**
 * LJ WS5 step 0: the Homework Helper contracts are dependency-free and their
 * closed vocabularies match the decisions (LJ-D3 off by default, LJ-D4 OCR
 * availability, four plan phases, helper intents that never consume hints).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as contracts from "../src/lib/homework-contracts.js";

test("the contracts file imports nothing, so a client can consume it as is", () => {
  const source = readFileSync(fileURLToPath(new URL("../src/lib/homework-contracts.ts", import.meta.url)), "utf8");
  assert.doesNotMatch(source, /^\s*import\s/m);
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"));
  assert.equal(pkg.exports["./homework-contracts"].types, "./src/lib/homework-contracts.ts");
});

test("vocabularies", () => {
  assert.deepEqual([...contracts.HOMEWORK_OCR_AVAILABILITY], ["available", "unavailable"]);
  assert.deepEqual([...contracts.HOMEWORK_STEP_PHASES], ["understand", "plan", "solve", "check"]);
  assert.deepEqual([...contracts.HOMEWORK_HELPER_INTENTS], ["work", "hint", "why", "another_way"]);
  assert.deepEqual([...contracts.HOMEWORK_REVEAL_POLICY_SETTERS], ["parent", "teacher"]);
  assert.deepEqual([...contracts.TURN_IN_WORK_MODES], ["show_work", "answer_by_ink"]);
  assert.equal(contracts.HOMEWORK_REVEAL_POLICY_TABLE, "homework_reveal_policies");
});

test("the JSON schemas name every required field of their type", () => {
  assert.deepEqual(contracts.homeworkHelperReplyJsonSchema.required, ["contract", "rung", "consumesHint", "intent", "stepPhase"]);
  assert.deepEqual(contracts.homeworkStepPlanJsonSchema.properties.steps.items.required, ["phase", "learnerPrompt", "status"]);
  assert.deepEqual(contracts.workTurnInJsonSchema.required, ["contract", "workMode", "strokesRef", "confirmedAnswer", "supported"]);
  assert.equal(contracts.homeworkRevealPolicyPutJsonSchema.additionalProperties, false);
});
