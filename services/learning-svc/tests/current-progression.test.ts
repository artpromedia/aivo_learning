/** Synthetic policy facts. These tests are NOT calibration or educational-owner approval. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { progressionReadiness, PROGRESSION_POLICY, type CurrentSkillEvidence } from "@aivo/scoring";
import { scoreAnswer, getTutorShell, type Step } from "@aivo/lesson-shell";
import { responseClassification, itemFingerprint } from "../src/services/response-evidence.js";
import { applyScaffoldEvidence } from "../src/services/scaffold-fading.js";
import { decideNextSkill } from "../src/services/skill-sequencer.js";

const now = new Date("2026-10-14T12:00:00Z");
const enough: CurrentSkillEvidence = {
  tenantId: "synthetic", learnerId: "synthetic", subjectKey: "math", skillId: "skill", objectiveId: "objective",
  curriculumVersionId: "version", profileRevisionId: "profile", language: "en", rubricVersion: "synthetic",
  observedAt: now.toISOString(), lastIndependentAt: now.toISOString(), barrier: null, exposure: 1,
  latestIndependent: true, latestSessionId: "session3", independentCount: 8, distinctItems: 8,
  distinctForms: 3, distinctSessions: 3, distinctContexts: 2, retention: true,
  currentScore: 1, windowScore: 1, confidenceLowerBound: 0.6756,
};

test("candidate sufficiency requires novelty, uncertainty, recency, retention, transfer and diversity", () => {
  assert.equal(progressionReadiness(enough, now).sufficient, true);
  for (const change of [
    { independentCount: 2 }, { distinctItems: 1 }, { distinctForms: 1 }, { distinctSessions: 2 },
    { distinctContexts: 1 }, { retention: false }, { exposure: 2 }, { confidenceLowerBound: 0.2 },
    { lastIndependentAt: "2026-08-01T00:00:00Z" }, { latestIndependent: false },
    { barrier: "timeout" }, { currentScore: 0 },
  ]) assert.equal(progressionReadiness({ ...enough, ...change }, now).sufficient, false, JSON.stringify(change));
  const state = progressionReadiness(enough, now);
  assert.equal(state.approvedForFade, false); assert.equal(state.approvedForPromotion, false);
  assert.equal(PROGRESSION_POLICY.qualification, "pending_owner_review");
});

const step: Step = { id: "one", kind: "mcq", stage: "show", prompt: "Twelve books in three equal bags. How many per bag?",
  choices: [{ t: "Four", correct: true }, { t: "Three" }], hints: [], isCheck: true };
const outcome = scoreAnswer({ step, shell: getTutorShell("nova")!, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });

test("a repeated item under another id is not novel; guidance/hints/reveal/retries cannot become independent", () => {
  assert.equal(itemFingerprint(step), itemFingerprint({ ...step, id: "renamed" }));
  const input = { step, outcome, guided: false, hints: 0, revealed: false, attempts: 1, barrier: null };
  assert.equal(responseClassification(input).independent, true);
  for (const change of [{ guided: true }, { hints: 1 }, { revealed: true }, { attempts: 2 }, { step: { ...step, isCheck: false } }]) {
    assert.equal(responseClassification({ ...input, ...change }).independent, false);
  }
  for (const barrier of ["access_barrier", "timeout", "fatigue", "low_confidence_capture"] as const) {
    assert.equal(responseClassification({ ...input, barrier }).independent, false);
  }
});

test("one good item twice never fades; regression/support recovers temporary instruction without removing accommodations", () => {
  const opts = { difficultyBand: "below_grade", now };
  const e = [{ skillCode: "s", attempted: 1, correct: 1, supports: 0 }];
  const one = applyScaffoldEvidence({}, e, opts);
  const two = applyScaffoldEvidence(one.next, e, opts);
  assert.equal(two.next.s!.level, 2);
  assert.deepEqual(two.changes, []);
  const restored = applyScaffoldEvidence({ s: { level: 0, streak: 10, updatedAt: now.toISOString() } },
    [{ skillCode: "s", attempted: 2, correct: 0, supports: 0 }], opts);
  assert.equal(restored.next.s!.level, 1);
  const guided = applyScaffoldEvidence({}, [{ skillCode: "s", attempted: 0, correct: 0, supports: 0, guided: 1 }], opts);
  assert.equal(guided.next.s!.level, 3);
  // Neither API accepts an accommodations/AAC/sensory list to mutate.
  assert.equal(Object.keys(restored.next).join(","), "s");
});

test("credible current regression takes precedence over recency only within the authorized target pool", () => {
  const args = { subject: "math", deliveryLevel: "K", gradeTarget: "K", masteredSkillIds: new Set<string>() };
  const first = decideNextSkill(args).selected!;
  assert.ok(first);
  const rotated = decideNextSkill({ ...args, recentSkillIds: new Set([first.skillId]) });
  const recovery = decideNextSkill({ ...args, recentSkillIds: new Set([first.skillId]), revisitSkillIds: new Set([first.skillId]) });
  assert.equal(recovery.selected?.skillId, first.skillId);
  assert.ok(recovery.selectionReasonCodes.includes("current-evidence-regression"));
  assert.notEqual(rotated.selected?.skillId, first.skillId);
  const constrained = decideNextSkill({ ...args, targetOnly: true, focusSkillIds: new Set([rotated.selected!.skillId]), revisitSkillIds: new Set([first.skillId]) });
  assert.equal(constrained.selected?.skillId, rotated.selected!.skillId);
});
