/**
 * The final teaching answer-isolation check compares the studio with the
 * keyed answers of a bank item bound after composition. The key stays in the
 * item bank; `answerKeyLeaves` is the server-only list handed to that check.
 * Pure function, no database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeLesson, getTemplateById, revalidateTeachingAttachment, teachingAttachContextFor, type TutorAdaptationProfile } from "@aivo/lesson-shell";
import { answerKeyLeaves } from "../src/services/task-support/runtime.js";

test("answerKeyLeaves returns every string and number leaf once, trimmed, and nothing else", () => {
  const key = {
    answer: 12,
    accepted: ["twelve", " 12 ", "twelve"],
    stages: [{ id: "plan", expected: { operation: "add", operands: [7, 5] } }],
    strict: true,
    note: null,
    blank: "  ",
  };
  assert.deepEqual(answerKeyLeaves(key).sort(), ["12", "5", "7", "add", "plan", "twelve"].sort());
  assert.deepEqual(answerKeyLeaves(null), []);
  assert.deepEqual(answerKeyLeaves(undefined), []);
  assert.deepEqual(answerKeyLeaves("went"), ["went"]);
});

test("a bound item's key that the composed studio shows withholds the studio before the lesson is stored", () => {
  const template = getTemplateById("spark.what-plants-need.v1")!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: "spark", subject: "science", gradeLevel: "3", targetGradeLevel: "3",
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  } as unknown as TutorAdaptationProfile;
  const composed = composeLesson({ template, adaptation, mode: "lesson" });
  assert.equal(composed.teachingAttachment.status, "attached");
  const ctx = teachingAttachContextFor(template, null);

  // A key with nothing the studio shows: the composed lesson is served as it is.
  const clean = revalidateTeachingAttachment({ lesson: composed.lesson, ctx, prior: composed.teachingAttachment, serverHeldAnswers: answerKeyLeaves({ answer: "photosynthesis-zz" }) });
  assert.equal(clean.changed, false);
  assert.equal(clean.lesson, composed.lesson);

  // A key the studio shows: the studio is withheld and the reason is stable.
  const leaked = revalidateTeachingAttachment({ lesson: composed.lesson, ctx, prior: composed.teachingAttachment, serverHeldAnswers: answerKeyLeaves({ stages: [{ expected: "Tadpole" }] }) });
  assert.equal(leaked.changed, true);
  assert.equal(leaked.outcome.status, "not_attached");
  assert.equal(leaked.outcome.reason, "answer_collision");
  assert.ok(!leaked.lesson.steps.some((step) => step.teaching));
  assert.ok(!JSON.stringify(leaked.outcome).includes("Tadpole"));
});
