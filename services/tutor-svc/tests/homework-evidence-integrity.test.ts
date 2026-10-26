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

// ---- Red-team 2026-10-24 G02/G06 additions ---------------------------------

test("G02: one adapter normalizes adapted, raw-OCR and string problem rows", async () => {
  const { normalizeHomeworkProblem } = await import("../src/routes/homework.js");
  // Adapted shape.
  assert.deepEqual(
    normalizeHomeworkProblem({ problem_number: 3, adapted: "Adapted text", original: "Orig" }, 1),
    { itemNumber: "3", text: "Adapted text" },
  );
  // Raw OCR shape — the supported fallback after a failed adaptation. The
  // audit's reproduced case: frontend sends number 7, the pre-fix resolver
  // matched only problem_number and never found it.
  assert.deepEqual(
    normalizeHomeworkProblem({ number: 7, problem_text: "Raw OCR question seven" }, 2),
    { itemNumber: "7", text: "Raw OCR question seven" },
  );
  // Bare-string fallback uses the 1-based position.
  assert.deepEqual(normalizeHomeworkProblem("Plain question", 4), {
    itemNumber: "4",
    text: "Plain question",
  });
});

test("G06 + BX07: explicit policy outcomes, and answer-withholding/1 runs on EVERY reply", async () => {
  const { LOCAL_INTEGRITY_POLICY_VERSION } = await import("../src/routes/homework.js");
  const { guardChildReply } = await import("../src/lib/answer-withholding.js");
  // BX07: the local validator IS the shared answer-withholding/1 check.
  assert.equal(LOCAL_INTEGRITY_POLICY_VERSION, "answer-withholding/1");
  const judge = (reply: string, problemText = "What is 6 × 7?") =>
    guardChildReply(reply, { surface: "homework_chat", problemText, rung: "prompt", learnerText: "help" }).outcome;
  assert.equal(judge("The answer is 42 — just write 42."), "block");
  assert.equal(judge("Answer: 42"), "block");
  // The mid-reply leak the head-anchored patterns missed.
  assert.equal(judge("Great job! 6×7 is 42"), "block");
  assert.equal(judge("What operation does the problem ask for?"), "pass");
  assert.equal(judge("Great! Now check your answer against the question."), "pass");

  // Source contract: the route distinguishes deny / unavailable / not_applicable,
  // and the shared check is no longer conditioned on an evaluator outage.
  assert.ok(src.includes('return { outcome: "not_applicable" }'), "flag off is not_applicable");
  assert.ok(src.includes('return { outcome: "unavailable" }'), "failure/timeout is unavailable");
  assert.ok(!src.includes("localIntegrityDenies"), "the old pattern list is gone");
  assert.ok(!src.includes('rai.outcome === "unavailable" &&'), "the local check is not outage-only");
  assert.ok(src.includes("guardChildReply(responseText"), "the final text is checked");
  assert.ok(src.includes("policyOutcome,"), "the outcome rides in the response");
  assert.ok(src.includes("answerWithholding,"), "the withholding outcome rides in the response");
});
