/**
 * C15 — the Grade 1 body-outline objective
 * (`u.social.aivo.self-awareness.1.body-outline-feelings`, graph skill
 * `casel.g1.self_awareness.body_clues`) through the real routes on real
 * Postgres, with lesson generation off:
 *   POST /api/learning/lesson-shell/prepare
 *   POST /api/learning/lesson-shell/:sessionId/answer
 *   POST /api/learning/lesson-shell/:sessionId/complete
 *
 * Proven:
 *   - the exact objective is served by Harmony's body-clues lesson, bound as
 *     the target, as authored content;
 *   - on the learner's own step, a personal pick and the explicit pass are
 *     accepted with no correctness verdict and no credit, and the lesson
 *     still completes;
 *   - a neighbouring Harmony objective is served by the lesson it was served
 *     by before.
 *
 * This is a server route test. It is not a web, iOS or Android journey.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  answerStep,
  bootHarness,
  complete,
  planRow,
  prepare,
  runCorrect,
  seedFamily,
  sessionRow,
  storedShell,
  withEnv,
  type Harness,
} from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const SKILL = "casel.g1.self_awareness.body_clues";
const TEMPLATE = "harmony.body-clues-outline.v1";
/** Generation off: the committed production mode for lesson scripts. */
const GENERATION_OFF = { AIVO_LESSON_SCRIPT_MODE: "authored_only" };

let h: Harness;

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
});
after(async () => {
  if (SKIP) return;
  await h?.close();
});

async function prepareBodyClues(label: string) {
  const fam = await seedFamily(h, { grade: "1", label });
  const prep = await withEnv(GENERATION_OFF, () => prepare(h, fam, { tutorSlug: "harmony", objectiveGraphSkillId: SKILL }));
  assert.equal(prep.status, 200, prep.raw.slice(0, 400));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 400));
  return { fam, prep, sessionId: prep.body.sessionId as string };
}

test("generation off: the exact objective is served by the body-clues lesson, bound as the target", { skip: SKIP }, async () => {
  const { prep, sessionId } = await prepareBodyClues("c15-bind");
  const shell = await storedShell(h, sessionId);
  const plan = await planRow(h, sessionId);
  assert.equal(shell.templateId, TEMPLATE);
  assert.deepEqual(shell.graphSkillIds, [SKILL]);
  assert.equal(shell.servedRole, "target");
  assert.equal(prep.body.contentSource, "authored");
  assert.equal(prep.body.generationMode, "authored_only");
  assert.equal(plan.targetStandard.targetSkillId, SKILL);
  assert.equal(plan.instructionContract.skills.targetSkill.id, SKILL);
  const binding = plan.contractConformance.checks.find((c: any) => c.check === "objective_binding");
  assert.equal(binding.verdict, "pass");
  // The lesson reads within this learner's reading demand, studio included.
  const reading = plan.contractConformance.checks.find((c: any) => c.check === "reading_demand");
  assert.equal(reading.verdict, "pass", reading.note);
  // The body-outline task and the learner's own step are in the served
  // script, and the tutor's studio for the skill is on the model step.
  const ids = shell.lesson.steps.map((s: any) => s.id);
  for (const id of ["hb3", "hb4", "hb5", "hb6", "hb7", "hb8"]) assert.ok(ids.includes(id), `step ${id} served`);
  assert.equal(shell.lesson.steps.find((s: any) => s.id === "hb3").teaching?.model?.kind, "support_menu");
  const own = shell.lesson.steps.find((s: any) => s.id === "hb7");
  assert.equal(own.kind, "checkin");
  assert.ok(own.choices.some((c: any) => c.t === "Pass"), "the explicit pass is served");
});

for (const [name, label] of [["the explicit pass", "Pass"], ["a personal pick", "Tummy"]] as const) {
  test(`generation off: ${name} on the learner's own step gets no correctness verdict, and the lesson completes`, { skip: SKIP }, async () => {
    const { fam, sessionId } = await prepareBodyClues("c15-pass");
    const before = await runCorrect(h, fam, sessionId, "hb7");
    assert.ok(before.some((a) => a.stepId === "hb6" && a.isCheck && a.result === "correct"), "the check about Pip is an ordinary keyed item");
    const shell = await storedShell(h, sessionId);
    const own: Step = shell.lesson.steps[shell.state.stepIndex];
    assert.equal(own.id, "hb7");
    const starsBefore = shell.state.stars;
    const masteryBefore = shell.state.masteryEst;
    const choiceIndex = own.choices!.findIndex((c) => c.t === label);
    const r = await answerStep(h, fam, sessionId, own, { choiceIndex });
    assert.equal(r.status, 200, r.raw.slice(0, 400));
    assert.equal(r.body.result, "accepted");
    assert.notEqual(r.body.result, "correct");
    assert.notEqual(r.body.result, "incorrect");
    assert.equal(r.body.masteryDelta ?? 0, 0);
    assert.equal(r.body.revealHint ?? null, null);
    assert.equal(r.body.feedback, "Thank you. Any spot is okay. Passing is okay too.");
    const after = await storedShell(h, sessionId);
    assert.equal(after.state.stars, starsBefore, "no star for a pick or a pass");
    assert.equal(after.state.masteryEst, masteryBefore, "no mastery movement for a pick or a pass");
    const outcome = after.state.outcomes.find((o: any) => o.stepId === "hb7");
    assert.equal(outcome.result, "accepted");
    assert.equal(outcome.masteryDelta, 0);
    await runCorrect(h, fam, sessionId);
    const done = await complete(h, fam, sessionId);
    assert.equal(done.body.status, "COMPLETED", done.raw.slice(0, 400));
    const row = await sessionRow(h, sessionId);
    assert.equal(row.status, "COMPLETED");
  });
}

test("generation off: a neighbouring Harmony objective is served by its own lesson, as before", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "K", label: "c15-neighbour" });
  const prep = await withEnv(GENERATION_OFF, () => prepare(h, fam, { tutorSlug: "harmony", objectiveGraphSkillId: "casel.k2.self_management.calm" }));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 400));
  const shell = await storedShell(h, prep.body.sessionId);
  assert.equal(shell.templateId, "harmony.big-feelings-small-steps.v1");
  assert.equal(shell.servedRole, "target");
});
