/**
 * Tests for the StagePlan builder — the producer that turns AI-generated lesson
 * content into renderable beats. Output must always pass validateStagePlan so a
 * built plan is never rejected by the same quality gate the runtime relies on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RECALL_RUBRIC_VERSION,
  buildStagePlan,
  redactStagePlanForClient,
  servedSurfaceSpecsFrom,
} from "../src/services/stageplan-builder.js";
import { validateStagePlan } from "../src/services/stageplan-validator.js";
import { servedItemHasAnswerKey } from "../src/services/mastery-observation-contract.js";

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

test("shortens narration and records accommodations for an early-stage learner, not for a communication mode", () => {
  const long = "This is a long sentence about numbers. ".repeat(20);
  // CC5: a legacy PRE_SYMBOLIC row is read as an unplaced early stage.
  const plan = buildStagePlan(long, { subject: "math", functioningLevel: "PRE_SYMBOLIC" });
  for (const beat of plan.beats) {
    assert.ok(beat.narration.length <= 240, "narration capped for an early stage");
  }
  assert.ok(plan.accommodationsApplied.includes("shortened_narration"));
  const result = validateStagePlan(plan, { functioningLevel: "PRE_SYMBOLIC" });
  assert.equal(result.valid, true, JSON.stringify(result.issues));

  // NON_VERBAL names how the learner communicates, not what they can learn:
  // the narration and its accommodations match a standard learner's.
  const aac = buildStagePlan(long, { subject: "math", functioningLevel: "NON_VERBAL" });
  const standard = buildStagePlan(long, { subject: "math" });
  assert.deepEqual(aac.beats.map((b) => b.narration), standard.beats.map((b) => b.narration));
  assert.equal(aac.accommodationsApplied.includes("shortened_narration"), false);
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

test("grading contract (F05): content-derived recall beats carry server-held keys; the self-rating never does", () => {
  const plan = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  assert.ok(plan.grading.gradableBeatIds.length > 0, "rich content yields keyed recall beats");
  assert.equal(plan.grading.rubricVersion, RECALL_RUBRIC_VERSION);
  for (const beatId of plan.grading.gradableBeatIds) {
    const beat = plan.beats.find((b) => b.id === beatId)!;
    assert.ok(beat.id.startsWith("recall-"));
    assert.equal(servedItemHasAnswerKey(beat as never), true, beatId);
    assert.equal(beat.surface.gradingKey?.kind, "recall_cloze");
    assert.equal(beat.surface.gradingKey?.rubricVersion, RECALL_RUBRIC_VERSION);
    // Exactly one correct choice, and it is what the served sentence said
    // (the blank in the prompt is that term's slot).
    const correct = beat.surface.choices!.filter((c) => c.correct === true);
    assert.equal(correct.length, 1, beatId);
    assert.ok(beat.surface.prompt.includes("____"), "cloze prompt carries the blank");
  }
  // The dignity-first closing check stays ungraded.
  const check = plan.beats[plan.beats.length - 1];
  assert.equal(check.id, "check-1");
  assert.equal(servedItemHasAnswerKey(check as never), false);
  // The keyed plan still passes the runtime quality gate.
  const result = validateStagePlan(plan, { subject: "math", topic: "Counting by tens" });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("grading contract (F05): thin content and reduced profiles yield an honestly ungradable plan — never a fabricated key", () => {
  const thin = buildStagePlan("", { subject: "science", topic: "Plants" });
  assert.deepEqual(thin.grading, { rubricVersion: null, gradableBeatIds: [] });
  assert.equal(thin.beats.filter((b) => servedItemHasAnswerKey(b as never)).length, 0);

  const early = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens", functioningLevel: "PRE_SYMBOLIC" });
  assert.deepEqual(early.grading, { rubricVersion: null, gradableBeatIds: [] });
  assert.equal(early.beats.some((b) => b.id.startsWith("recall-")), false, "no text-recognition items for an unplaced early stage");

  // CC5: a non-speaking learner keeps the same server-graded recall checks.
  const aac = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens", functioningLevel: "NON_VERBAL" });
  const standard = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  assert.deepEqual(aac.grading, standard.grading);
  assert.ok(aac.grading.gradableBeatIds.length > 0);
});

test("redactStagePlanForClient strips every key field and leaves the renderable plan intact", () => {
  const plan = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  assert.ok(plan.grading.gradableBeatIds.length > 0);
  const wire = redactStagePlanForClient(plan) as Record<string, unknown> & { beats: typeof plan.beats };
  assert.doesNotMatch(JSON.stringify(wire), /"correct(Answer)?"|"gradingKey"|"grading"/);
  // Same beats, same ids/labels — the learner surface renders unchanged.
  assert.equal(wire.beats.length, plan.beats.length);
  for (let i = 0; i < plan.beats.length; i++) {
    assert.equal(wire.beats[i].id, plan.beats[i].id);
    assert.deepEqual(
      (wire.beats[i].surface.choices ?? []).map((c) => c.id),
      (plan.beats[i].surface.choices ?? []).map((c) => c.id),
    );
  }
  // The stored plan is untouched (redaction is a projection, not a mutation).
  assert.ok(plan.beats.some((b) => b.surface.choices?.some((c) => c.correct === true)));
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

test("P2 (D02): servedSurfaceSpecsFrom pins exactly the keyed recall surfaces", () => {
  const plan = buildStagePlan(SAMPLE, { subject: "math", topic: "Counting by tens" });
  const specs = servedSurfaceSpecsFrom(plan.beats as unknown[]);
  assert.ok(specs.length > 0, "rich content yields pinnable surfaces");
  assert.deepEqual(
    specs.map((s) => s.segmentId).sort(),
    [...plan.grading.gradableBeatIds].sort(),
    "the pin set is exactly the gradable set",
  );
  for (const spec of specs) {
    const beat = plan.beats.find((b) => b.id === spec.segmentId)!;
    assert.equal(spec.surfaceId, beat.surface.id);
    assert.equal(spec.scoring.mode, "exact");
    const correct = beat.surface.choices!.find((c) => c.correct === true)!;
    assert.equal(spec.scoring.correctAnswer, correct.id);
  }
  // The wire (redacted) plan carries no keys, so it can pin nothing — a pin
  // is only ever derived from the STORED plan.
  assert.deepEqual(
    servedSurfaceSpecsFrom((redactStagePlanForClient(plan) as typeof plan).beats as unknown[]),
    [],
  );
  // An honestly ungradable plan pins nothing.
  assert.deepEqual(
    servedSurfaceSpecsFrom(buildStagePlan("", { subject: "science", topic: "Plants" }).beats as unknown[]),
    [],
  );
});
