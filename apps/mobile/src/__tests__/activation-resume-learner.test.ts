import assert from "node:assert/strict";
import { test } from "node:test";
import { activationResumeLearner } from "../features/activation-v2/resumeLearner.ts";

const a = { id: "l-a" };
const b = { id: "l-b" };

test("resumes the pointed-at learner", () => {
  assert.equal(activationResumeLearner([a, b], "l-b"), b);
});

test("a stale pointer is unresolved, never the first child", () => {
  assert.equal(activationResumeLearner([a, b], "l-gone"), null);
  assert.equal(activationResumeLearner([a], "l-gone"), null);
});

test("no pointer: a sole learner resolves, a multi-child roster does not", () => {
  assert.equal(activationResumeLearner([a], null), a);
  assert.equal(activationResumeLearner([a, b], null), null);
  assert.equal(activationResumeLearner([], null), null);
});
