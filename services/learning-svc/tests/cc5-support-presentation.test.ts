/**
 * CC5 (D1): learning-svc reads the support profile, not the legacy level.
 *
 *   - An access method (eye gaze, a switch, partner-assisted scanning) or a
 *     communication mode changes neither the stage plan's text length nor
 *     its recall checks.
 *   - A legacy NON_VERBAL or LOW_VERBAL label no longer removes recall or
 *     shortens narration; only PRE_SYMBOLIC, the observational placement,
 *     does.
 *   - With a profile, an early learning target in the lesson's subject
 *     drops text recall and shortens narration; a placement keeps both.
 *   - The path-advance threshold is one number for every learner.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  mayaSupportProfileFixture,
  tomiSupportProfileFixture,
  typicalSupportProfileFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { LearnerSupportProfile } from "@aivo/pedagogy";
import { buildStagePlan } from "../src/services/stageplan-builder.js";
import { lessonSupportFor, readStoredSupportProfile } from "../src/services/learner-support-profile.js";

const CONTENT = [
  "# Fractions",
  "A fraction names equal parts of a whole shape or a whole group of objects.",
  "The bottom number counts how many equal parts make the whole.",
  "The top number counts the parts you have right now.",
  "Comparing fractions with the same bottom number means comparing the top numbers.",
  "Halves, thirds and fourths are fractions you can find around the classroom.",
  "A whole cut into more parts gives smaller pieces.",
].join("\n\n");

function recallCount(plan: ReturnType<typeof buildStagePlan>): number {
  return plan.beats.filter((b) => b.id.startsWith("recall-")).length;
}
function teachCount(plan: ReturnType<typeof buildStagePlan>): number {
  return plan.beats.filter((b) => b.type === "teach").length;
}

function withAccess(profile: LearnerSupportProfile, primary: LearnerSupportProfile["access"]["primary"]): LearnerSupportProfile {
  return { ...profile, access: { ...profile.access, inputs: [primary], primary } };
}

test("an access-method change leaves text length, recall and grading unchanged", () => {
  const base = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", supportProfile: mayaSupportProfileFixture });
  assert.ok(recallCount(base) > 0, "Maya is placed in math: recall checks are served");
  for (const primary of ["eye_gaze", "switch_1", "switch_2", "partner_assisted"] as const) {
    const changed = withAccess(mayaSupportProfileFixture, primary);
    const plan = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", supportProfile: changed });
    assert.deepEqual(plan.grading, base.grading, primary);
    assert.equal(teachCount(plan), teachCount(base), primary);
    assert.deepEqual(plan.accommodationsApplied, base.accommodationsApplied, primary);
  }
});

test("a learner who uses AAC and is placed in the subject keeps full narration and recall", () => {
  const plan = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", supportProfile: mayaSupportProfileFixture });
  const typical = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", supportProfile: typicalSupportProfileFixture });
  assert.equal(teachCount(plan), teachCount(typical));
  assert.equal(recallCount(plan), recallCount(typical));
  assert.deepEqual(plan.accommodationsApplied, ["voice_and_choice_parity"]);
});

test("an early learning target drops text recall and shortens narration", () => {
  const plan = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", supportProfile: tomiSupportProfileFixture });
  assert.equal(recallCount(plan), 0);
  assert.equal(plan.grading.rubricVersion, null);
  assert.ok(teachCount(plan) <= 3);
  assert.ok(plan.accommodationsApplied.includes("shortened_narration"));
});

test("the profile is read instead of the legacy level", () => {
  const plan = buildStagePlan(CONTENT, {
    subject: "Mathematics",
    topic: "Fractions",
    functioningLevel: "PRE_SYMBOLIC",
    supportProfile: mayaSupportProfileFixture,
  });
  assert.ok(recallCount(plan) > 0);
  assert.deepEqual(plan.accommodationsApplied, ["voice_and_choice_parity"]);
});

test("without a profile, LOW_VERBAL and NON_VERBAL keep recall and full narration; PRE_SYMBOLIC does not", () => {
  const standard = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions" });
  for (const level of ["SUPPORTED", "LOW_VERBAL", "NON_VERBAL"]) {
    const plan = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", functioningLevel: level });
    assert.equal(recallCount(plan), recallCount(standard), level);
    assert.equal(teachCount(plan), teachCount(standard), level);
  }
  const pre = buildStagePlan(CONTENT, { subject: "Mathematics", topic: "Fractions", functioningLevel: "PRE_SYMBOLIC" });
  assert.equal(recallCount(pre), 0);
  assert.ok(teachCount(pre) <= 3);
});

test("an umbrella subject drops recall when any part of it is an early learning target", () => {
  const p = structuredClone(mayaSupportProfileFixture) as any;
  p.academic = { reading: p.academic.reading };
  p.earlyLearning = { ...(p.earlyLearning ?? {}), stage: "concrete_symbols" };
  const support = lessonSupportFor({ subject: "Reading & Writing", supportProfile: p });
  assert.deepEqual(
    support.parts.map((part) => part.academicTarget),
    ["grade_level", "early_learning"],
  );
  assert.equal(support.recallGradable, false);
  assert.equal(support.shortText, true);
});

test("a stored profile must parse and belong to the learner", () => {
  const id = mayaSupportProfileFixture.learnerId;
  assert.equal(readStoredSupportProfile(null, id).state, "absent");
  assert.equal(readStoredSupportProfile(mayaSupportProfileFixture, id).state, "present");
  assert.deepEqual(readStoredSupportProfile(mayaSupportProfileFixture, "00000000-0000-4000-8000-000000000000"), {
    state: "invalid",
    reason: "learner_mismatch",
  });
  assert.deepEqual(readStoredSupportProfile({ learnerId: id, version: "nope" }, id), { state: "invalid", reason: "schema" });
});

test("path advance uses one mastery threshold for every learner", () => {
  const src = readFileSync(new URL("../src/routes/sessions.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /MASTERY_THRESHOLDS/);
  assert.match(src, /const PATH_MASTERY_THRESHOLD = 0\.7;/);
  assert.match(src, /const threshold = PATH_MASTERY_THRESHOLD;/);
});
