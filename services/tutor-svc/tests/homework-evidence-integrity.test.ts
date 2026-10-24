/**
 * Red-team HW-03 / HW-04 / HW-06 regressions on the homework routes.
 *
 *   HW-04 (REPRODUCED in the audit): the completion endpoint converted
 *   self-reported request counts (3/3 with zero verified answers) into a
 *   gradebook masteryScore of 100. The writeback is gone: completion is a
 *   participation record on the session row only.
 *
 *   HW-06 (REPRODUCED): a responsible-AI allowed=false was logged in warn
 *   mode and the unchanged model reply served anyway. The route now runs in
 *   enforce mode and replaces a denied reply with the deterministic fallback
 *   before persisting or serving it.
 *
 *   HW-03 (SOURCE-TRACED): the recognizers received the SUBJECT LABEL as
 *   their problem prompt, and the stored analysis was dropped before the
 *   ai-svc call. The route now resolves the learner's actual current problem
 *   text and forwards analysis + current item in homework_context.
 *
 * Source-contract style (same convention as homework-upload-gate.test.ts):
 * these pin the route file's behaviour without a live DB.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = readFileSync(
  fileURLToPath(new URL("../src/routes/homework.ts", import.meta.url)),
  "utf8",
).replace(/\r\n/g, "\n");

test("HW-04: no completion-ratio-to-mastery gradebook writeback remains", () => {
  assert.ok(!src.includes("gradebook/update"), "route must not post to the gradebook");
  assert.ok(!src.includes("writeMasteryUpdate("), "mastery writeback call must be gone");
  assert.ok(!src.includes("masteryScore ="), "no masteryScore is computed from self-report");
  assert.ok(!src.includes("masteryScore,"), "no masteryScore is sent anywhere");
  // The participation record itself stays on the session row.
  assert.ok(src.includes("problemsAttempted: attempted"), "participation counts still recorded");
});

test("HW-06: responsible-AI runs in enforce mode and a denial replaces the reply", async () => {
  assert.ok(src.includes('policyMode: "enforce"'), "evaluation must request enforce mode");
  assert.ok(!src.includes('policyMode: "warn"'), "warn mode must be gone from this route");
  assert.ok(
    src.includes("responseText = HOMEWORK_INTEGRITY_FALLBACK"),
    "a denial must swap in the deterministic fallback",
  );
  // The persisted transcript and the served body both use the (possibly
  // replaced) responseText, never data.response directly after the check.
  assert.ok(src.includes("content: responseText"), "persisted message uses the gated text");
  assert.ok(src.includes("response: responseText"), "served body uses the gated text");

  const { HOMEWORK_INTEGRITY_FALLBACK } = await import("../src/routes/homework.js");
  assert.equal(typeof HOMEWORK_INTEGRITY_FALLBACK, "string");
  assert.ok(HOMEWORK_INTEGRITY_FALLBACK.length > 20, "fallback is a real supportive line");
});

test("HW-03: recognizers receive the actual problem text, and analysis + current item reach ai-svc", () => {
  // The subject label is no longer any recognizer's problem prompt.
  assert.ok(
    !src.includes("prompt: typeof assignment?.subject"),
    "subject label must not be passed as the recognizer prompt",
  );
  assert.ok(src.includes("prompt: currentProblemText"), "math recognizer gets the current problem text");
  assert.ok(
    src.includes('prompt: currentProblemText || firstProblemText || "science problem"'),
    "science solver gets real problem text with an honest fallback",
  );
  // The chat call forwards the current item and the validated analysis.
  assert.ok(src.includes("current_problem_number: currentProblemNumber"), "current item forwarded");
  assert.ok(src.includes("latest_analysis:"), "recognizer analysis forwarded to the model turn");
});
