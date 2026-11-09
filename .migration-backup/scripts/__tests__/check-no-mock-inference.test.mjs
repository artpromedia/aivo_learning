import assert from "node:assert/strict";
import { test } from "node:test";

import { RULES, scanText, selfTest } from "../ci/check-no-mock-inference.mjs";

test("every rule has a planted positive and no false positive on the control set", () => {
  assert.deepEqual(selfTest(), []);
  assert.equal(RULES.length, 6);
});

test("a confidence literal is refused inside the inference plane and ignored outside it", () => {
  assert.equal(scanText("services/ai-svc/src/ai_svc/routing/x.py", "confidence = 0.8\n").length, 1);
  assert.equal(scanText("services/ai-svc/src/ai_svc/routes/x.py", "confidence = 0.8\n").length, 0);
});

test("comment-only lines never fire", () => {
  assert.deepEqual(scanText("x.py", "# class MockLLM: never\n// def fake_completion()\n"), []);
});

test("a canned learner answer in production code is a P0", () => {
  const findings = scanText("services/ai-svc/src/x.py", 'return {"reply": "placeholder reply"}\n');
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, "CANNED-ANSWER");
  assert.equal(findings[0].severity, "P0");
});
