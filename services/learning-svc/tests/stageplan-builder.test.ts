/**
 * Tests for the StagePlan builder — the producer that turns AI-generated lesson
 * content into renderable beats. Output must always pass validateStagePlan so a
 * built plan is never rejected by the same quality gate the runtime relies on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStagePlan } from "../src/services/stageplan-builder.js";
import { validateStagePlan } from "../src/services/stageplan-validator.js";

const SAMPLE = `# Counting by tens

Counting by tens is a fast way to count big groups. Instead of one, two, three, we jump: ten, twenty, thirty.

## Why it helps

When you count coins or stars, grouping by ten saves time and keeps you from losing your place.

Let's try it together with a row of ten blocks.`;

test("builds a renderable plan that passes the validator", () => {
  const plan = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  assert.equal(plan.title, "Counting by tens");
  assert.ok(plan.objective.length > 0);
  assert.ok(plan.beats.length >= 2, "has teach beats + a check");
  // Every beat carries narration + an accessible surface.
  for (const beat of plan.beats) {
    assert.ok(beat.id);
    assert.ok(beat.surface.accessibility.altText, "surface has alt text");
    assert.ok(["voice_response", "choice_grid", "scratchpad"].includes(beat.surface.type));
  }
  // Closing check is a non-punitive choice grid (signal, not grade).
  const check = plan.beats[plan.beats.length - 1];
  assert.equal(check.surface.type, "choice_grid");
  assert.equal(check.surface.choices?.length, 3);

  const result = validateStagePlan(plan, { subject: "math", topic: "Counting by tens" });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("shortens narration and records accommodations for reduced profiles", () => {
  const long = "This is a long sentence about numbers. ".repeat(20);
  const plan = buildStagePlan(long, { subject: "math", functioningLevel: "NON_VERBAL" });
  for (const beat of plan.beats) {
    assert.ok(beat.narration.length <= 240, "narration capped for low-verbal");
  }
  assert.ok(plan.accommodationsApplied.includes("shortened_narration"));
  const result = validateStagePlan(plan, { functioningLevel: "NON_VERBAL" });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("always yields at least one teach beat, even from empty content", () => {
  const plan = buildStagePlan("", { subject: "science", topic: "Plants" });
  assert.ok(plan.beats.some((b) => b.type === "teach"));
  const result = validateStagePlan(plan);
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("math computation topics get a show-your-work scratch pad beat", () => {
  const plan = buildStagePlan("Add the ones, then the tens.", {
    subject: "math",
    topic: "two-digit addition",
  });
  const pad = plan.beats.find((b) => b.surface.type === "scratchpad");
  assert.ok(pad, "math plan carries a scratch pad beat");
  assert.equal(pad!.surface.scratchpad?.enabled, true);
  assert.equal(pad!.surface.capture?.inkStrokes, true, "validator ink-capture contract");
  assert.equal(pad!.surface.capture?.scratchPadMode, "math_grid");
  assert.equal(pad!.surface.accessibility.keyboardAlternative, true);
  // The closing check stays last.
  assert.equal(plan.beats[plan.beats.length - 1].surface.type, "choice_grid");
  const validated = validateStagePlan(plan, { subject: "math", topic: "two-digit addition" });
  assert.equal(validated.valid, true, JSON.stringify(validated.issues));
});

test("science plans get a diagram scratch pad; non-writing ELA does not", () => {
  const science = buildStagePlan("Observe the plant.", { subject: "science", topic: "plant parts" });
  const sciencePad = science.beats.find((b) => b.surface.type === "scratchpad");
  assert.equal(sciencePad!.surface.capture?.scratchPadMode, "science_diagram");

  const ela = buildStagePlan("Read the passage.", { subject: "ela", topic: "main idea" });
  assert.equal(ela.beats.some((b) => b.surface.type === "scratchpad"), false);

  const elaWriting = buildStagePlan("Write it.", { subject: "ela", topic: "sentence writing" });
  const elaPad = elaWriting.beats.find((b) => b.surface.type === "scratchpad");
  assert.equal(elaPad!.surface.capture?.scratchPadMode, "sentence_writing");
});
