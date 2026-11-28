/**
 * K12-7 cases 1 and 3 — different evidence, different pathway; and what the
 * next lesson does with strong, failed and stale evidence. Real lesson-shell
 * routes on real Postgres, reviewed authored content, synthetic learners.
 *
 *   case 1  three grade-10 learners, the SAME pinned objective
 *           (`ccss-math.HSF.BF.A.1`), different evidence on its reviewed
 *           prerequisite edge (`ccss-math.HSF.IF.B.4`): a recorded gap, no
 *           evidence, and current mastery. The recorded pathway differs
 *           (frontier teach / diagnose / clear, bridge, goal-card warm-up,
 *           planned sessions); every learner reaches independent evidence for
 *           the correct skill, credited to the objective's own standard.
 *           OBSERVED LIMIT (trace D-5): the served steps are the same lesson
 *           for all three — no reviewed lesson teaches the prerequisite, and
 *           the `teach` decision is not turned into taught content.
 *           Without a pinned objective, the same gap evidence sends the
 *           generic walk to a different target (the dependent skill is
 *           excluded with `prerequisite-gap-evidence`).
 *   case 3a strong prior evidence (two fresh mastery-level sessions): the
 *           decision ADVANCES to the next objective and the hub names the
 *           same objective; with no reviewed lesson for it the serve is
 *           labelled practice.
 *   case 3b a failed check: miss → hint; second miss → solve-together and a
 *           reteach branch (teach another way → guided rehearsal → re-check
 *           of the same objective), recorded with its diagnosis.
 *           OBSERVED LIMIT (trace D-6): the re-check is the SAME item, and its
 *           pass is recorded as independent although solve-together revealed
 *           the key.
 *   case 3b′ another FORM is served where the content carries one: on the
 *           draft cells bundle, an item worked together is exposed (its pass
 *           is guided) and "I'm ready" inserts a fresh, never-served item as
 *           an independent check. OPEN DEFECT (trace D-8): that fresh item's
 *           pass is labelled guided, because its step id is rooted at the
 *           exposed item and exposure is tested by root id.
 *   case 3c stale mastery (two mastery-level sessions older than the
 *           freshness horizon): the skill is no longer current — the walk
 *           re-selects it, and the adult surfaces name a retention check as
 *           the next action. OBSERVED LIMIT: the check is not scheduled and
 *           no distinct retention activity exists; the lesson is re-served.
 *   observation (trace D-7): a teacher-assigned lesson start records the
 *           assignment's objective on the session but the planner does not
 *           consume it.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { correctAnswerFor } from "@aivo/lesson-shell";
import { PROGRESSION_POLICY } from "@aivo/pedagogy";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  answerStep,
  bootHarness,
  call,
  complete,
  decisionRow,
  frontierRows,
  planRow,
  prepare,
  readiness,
  runCorrect,
  seedCompletedEvidence,
  seedFamily,
  seedTeacher,
  sessionRow,
  shellEvents,
  storedShell,
  wrongAnswerFor,
  writeReceipt,
  type Harness,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip();
const TEST_FILE = "services/learning-svc/tests/k12-7-evidence-pathways.integration.test.ts";
const NOVA_SKU = "ADDON_TUTOR_MATH";
const OBJECTIVE = "ccss-math.HSF.BF.A.1";
const PREREQUISITE = "ccss-math.HSF.IF.B.4";

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  h = await bootHarness();
});
after(async () => {
  if (SKIP) return;
  try {
    await h?.close();
  } finally {
    await reviewLock?.release();
  }
});

async function evidenceRows(sessionId: string) {
  const rows = await h.db
    .select()
    .from(h.dbm.adaptiveMasteryEvidence)
    .where(h.orm.eq(h.dbm.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  return (rows as any[]).map((r) => ({ skillId: r.skillId, standardCode: r.standardCode ?? null, outcome: r.outcome, attempted: r.attempted, correct: r.correct }));
}

test("case 1: same grade, same pinned objective, different prerequisite evidence → different recorded pathway; all reach independent evidence for the correct skill", { skip: SKIP }, async () => {
  const learners = {
    gap: await seedFamily(h, { grade: "10", label: "k127-path" }),
    none: await seedFamily(h, { grade: "10", label: "k127-path" }),
    met: await seedFamily(h, { grade: "10", label: "k127-path" }),
  };
  // gap: one low session on the prerequisite (not_demonstrated → gap).
  await seedCompletedEvidence(h, learners.gap, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { [PREREQUISITE]: 30 }, daysAgo: 2 });
  // met: two fresh mastery-level sessions on the prerequisite.
  await seedCompletedEvidence(h, learners.met, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { [PREREQUISITE]: 85 }, daysAgo: 3 });
  await seedCompletedEvidence(h, learners.met, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { [PREREQUISITE]: 90 }, daysAgo: 1 });

  const observed: Record<string, any> = {};
  for (const [label, fam] of Object.entries(learners)) {
    const prep = await prepare(h, fam, { tutorSlug: "nova", objectiveGraphSkillId: OBJECTIVE });
    assert.equal(prep.body.status, "ready", `${label}: ${prep.raw.slice(0, 300)}`);
    const sessionId = prep.body.sessionId as string;
    const shell = await storedShell(h, sessionId);
    const plan = await planRow(h, sessionId);
    const decision = await decisionRow(h, sessionId);
    const [frontier] = (await frontierRows(h, fam.learnerId)).filter((f: any) => f.targetSkillId === OBJECTIVE);

    // The SAME objective, target grade, reviewed lesson and binding for every learner.
    assert.equal(plan.targetStandard.targetSkillId, OBJECTIVE, label);
    assert.equal(plan.targetStandard.targetGrade, "10", label);
    assert.equal(plan.targetStandard.targetStatus, "validated", label);
    assert.equal(shell.templateId, "nova.linear-functions.v1", label);
    assert.equal(shell.servedRole, "target", label);
    assert.deepEqual(decision.selectionReasonCodes, ["intake-objective-target"], label);

    const answered = await runCorrect(h, fam, sessionId);
    const checks = answered.filter((a) => a.isCheck);
    assert.ok(checks.length >= 1 && checks.every((c) => c.result === "correct" && c.practice === null), `${label}: independent check on the objective`);
    const done = await complete(h, fam, sessionId);
    assert.equal(done.body.status, "COMPLETED", label);
    const row = await sessionRow(h, sessionId);
    const evidence = await evidenceRows(sessionId);
    assert.ok(OBJECTIVE in row.masteryAfter, `${label}: durable evidence is keyed by the objective`);
    const credited = evidence.find((e) => e.skillId === OBJECTIVE);
    assert.ok(credited, `${label}: an evidence row for the objective`);
    assert.equal(credited!.standardCode, plan.targetStandard.standardCode, `${label}: credited to the objective's own standard`);

    observed[label] = {
      frontier: { status: frontier.status, items: (frontier.frontier as any[]).map((f) => ({ skillId: f.skillId, action: f.action, returnPath: f.returnPath })) },
      prerequisiteState: prep.body.prerequisiteState ?? null,
      bridge: (plan.prerequisiteBridge as any[]).map((b) => ({ skillId: b.skillId, gradeBand: b.gradeBand, reason: b.reason })),
      lessonGoal: prep.body.lessonGoal,
      contractBridgeSkills: (plan.instructionContract.skills.bridgeSkills as any[]).map((b) => b.id),
      contractDigest: plan.contractDigest,
      templateId: shell.templateId,
      lessonVersion: shell.lessonVersion,
      stepIds: (shell.lesson.steps as any[]).map((s) => s.id),
      decision: { selectedSkillId: decision.selectedSkillId, reasonCodes: decision.selectionReasonCodes },
      independentChecks: checks.map((c) => ({ stepId: c.stepId, result: c.result, practice: c.practice })),
      masteryAfter: row.masteryAfter,
      evidence,
    };
  }

  // Different evidence → different recorded pathway.
  assert.equal(observed.gap.frontier.status, "teach_prerequisite");
  assert.ok(observed.gap.frontier.items.some((f: any) => f.skillId === PREREQUISITE && f.action === "teach" && f.returnPath.at(-1) === OBJECTIVE), "the gap is a teach item that returns to the objective");
  assert.equal(observed.gap.prerequisiteState?.status, "gap_known_unserved", "D-5: no reviewed prerequisite lesson exists, so the unserved gap is surfaced explicitly");
  assert.deepEqual(observed.gap.prerequisiteState?.unservedSkillIds, [PREREQUISITE]);
  assert.equal(observed.none.frontier.status, "diagnose");
  assert.ok(observed.none.frontier.items.some((f: any) => f.skillId === PREREQUISITE && f.action === "probe"), "no evidence: the prerequisite is checked, not assumed");
  assert.equal(observed.met.frontier.status, "clear");
  assert.deepEqual(observed.met.bridge, []);
  assert.equal(observed.met.lessonGoal.warmUp, null);
  assert.ok(observed.gap.lessonGoal.warmUp && observed.none.lessonGoal.warmUp, "a learner with an open prerequisite is told a warm-up comes first");
  assert.notEqual(observed.gap.contractDigest, observed.met.contractDigest, "the signed contract differs with the bridge");
  assert.ok(observed.gap.contractBridgeSkills.includes(PREREQUISITE));
  // Content limit: no reviewed lesson teaches HSF.IF.B.4, so steps match while prerequisiteState flags gap_known_unserved.
  assert.deepEqual(observed.gap.stepIds, observed.met.stepIds, "no reviewed lesson teaches the prerequisite; gap is surfaced in prerequisiteState");

  // Without a pinned objective, the same gap evidence changes the WORKING path:
  // the dependent skill is excluded and the walk selects another target.
  const walkGap = await seedFamily(h, { grade: "10", label: "k127-path" });
  await seedCompletedEvidence(h, walkGap, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { [PREREQUISITE]: 30 }, daysAgo: 2 });
  const walkNone = await seedFamily(h, { grade: "10", label: "k127-path" });
  const gapPrep = await prepare(h, walkGap, { tutorSlug: "nova" });
  const nonePrep = await prepare(h, walkNone, { tutorSlug: "nova" });
  const gapDecision = await decisionRow(h, gapPrep.body.sessionId);
  const noneDecision = await decisionRow(h, nonePrep.body.sessionId);
  assert.equal(noneDecision.selectedSkillId, OBJECTIVE, "with no evidence the walk reaches the objective");
  assert.notEqual(gapDecision.selectedSkillId, OBJECTIVE, "with gap evidence on its prerequisite the objective is not selected");
  assert.ok((gapDecision.excludedCounts["prerequisite-gap-evidence"] ?? 0) >= 1, "the exclusion is recorded with its reason");

  writeReceipt("case1-same-objective-different-evidence", "learning-svc", TEST_FILE, {
    enrolledGrade: "10",
    pinnedObjective: OBJECTIVE,
    reviewedPrerequisiteEdge: `${OBJECTIVE} -> ${PREREQUISITE}`,
    learners: observed,
    genericWalk: {
      noEvidence: { selectedSkillId: noneDecision.selectedSkillId, reasonCodes: noneDecision.selectionReasonCodes },
      gapOnPrerequisite: { selectedSkillId: gapDecision.selectedSkillId, reasonCodes: gapDecision.selectionReasonCodes, excludedCounts: gapDecision.excludedCounts, lessonGoal: gapPrep.body.lessonGoal },
    },
    observedLimit: "no reviewed lesson teaches HSF.IF.B.4; prepare surfaces prerequisiteState.status = gap_known_unserved",
  });
});

test("case 3a: strong prior evidence → the decision advances to the next objective; hub and serve name the same objective", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-path" });
  const before = await readiness(h, fam, "nova");
  assert.equal(before.readinessV2.objective.id, "ccss-math.6.EE.B.5");
  await seedCompletedEvidence(h, fam, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 85 }, daysAgo: 3 });
  await seedCompletedEvidence(h, fam, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 88 }, daysAgo: 1 });
  const hub = await readiness(h, fam, "nova");
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const decision = await decisionRow(h, prep.body.sessionId);
  const shell = await storedShell(h, prep.body.sessionId);
  assert.notEqual(decision.selectedSkillId, "ccss-math.6.EE.B.5", "the mastered skill is not planned again");
  assert.ok((decision.excludedCounts["already-mastered"] ?? 0) >= 1, "the exclusion is recorded with its reason");
  assert.equal(hub.readinessV2.objective.id, decision.selectedSkillId, "the hub names the objective the serve plans");
  assert.equal(hub.readinessV2.nextBasis, "learner_evidence");
  // No reviewed lesson teaches the next objective under authored_only: the
  // serve is honestly labelled practice on both surfaces.
  assert.equal(shell.servedRole, "unbound");
  assert.equal(prep.body.lessonGoal.kind, "practice");
  assert.equal(hub.readinessV2.state, "practice_only");
  writeReceipt("case3a-strong-evidence-advances", "learning-svc", TEST_FILE, {
    masteredSkill: "ccss-math.6.EE.B.5",
    policy: { masteryScoreThreshold: PROGRESSION_POLICY.masteryScoreThreshold, masteryMinObservations: PROGRESSION_POLICY.masteryMinObservations, version: PROGRESSION_POLICY.version },
    hubBefore: before.readinessV2.objective,
    hubAfter: { state: hub.readinessV2.state, reasons: hub.readinessV2.reasons, objective: hub.readinessV2.objective, nextBasis: hub.readinessV2.nextBasis },
    decision: { selectedSkillId: decision.selectedSkillId, reasonCodes: decision.selectionReasonCodes, excludedCounts: decision.excludedCounts },
    serve: { servedRole: shell.servedRole, templateId: shell.templateId, lessonGoal: prep.body.lessonGoal },
  });
});

test("case 3b: a failed check → hint, then solve-together and a recorded reteach branch that re-checks the same objective", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-path" });
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  const sessionId = prep.body.sessionId as string;
  await runCorrect(h, fam, sessionId, "ba6");
  const check = (await storedShell(h, sessionId)).lesson.steps.find((s: any) => s.id === "ba6");
  assert.equal(check.isCheck, true);

  const miss1 = await answerStep(h, fam, sessionId, check, wrongAnswerFor(check));
  assert.equal(miss1.status, 200, miss1.raw.slice(0, 300));
  assert.equal(miss1.body.result, "incorrect");
  assert.equal(miss1.body.advance, false, "a first miss is a retry, not a failed check");
  assert.ok(typeof miss1.body.revealHint === "string" && miss1.body.revealHint.length > 0, "the first miss reveals a hint");
  assert.equal(miss1.body.replacementSteps, null);

  const miss2 = await answerStep(h, fam, sessionId, check, wrongAnswerFor(check), { hintsUsed: 1 });
  assert.equal(miss2.status, 200, miss2.raw.slice(0, 300));
  assert.equal(miss2.body.result, "support");
  assert.ok(miss2.body.reveal, "solve-together reveals the key");
  const inserted = (miss2.body.replacementSteps as any[]).map((s) => s.id);
  assert.deepEqual(inserted.slice(0, 3), ["ba6~reteach-teach", "ba6~reteach-guided", "ba6~recheck"], "teach another way → guided rehearsal → re-check");
  assert.doesNotMatch(JSON.stringify(miss2.body.replacementSteps), /"correct"/, "no answer key on the wire");

  const shell = await storedShell(h, sessionId);
  const ledger = shell.state.reteach.entries[0];
  assert.equal(ledger.stepId, "ba6");
  assert.equal(ledger.recheckStepId, "ba6~recheck");
  assert.ok(["hint_dependent", "concept_gap", "modality_mismatch"].includes(ledger.diagnosis), "the branch records why the check failed");
  const adjust = (await shellEvents(h, sessionId)).filter((e: any) => e.eventType === "difficulty_adjusted");
  assert.equal(adjust.length, 1);
  assert.equal(adjust[0].payload.reteach, true);

  const recheck = shell.lesson.steps.find((s: any) => s.id === "ba6~recheck");
  const recheckIsSameItem = recheck.prompt === (check.simplePrompt ?? check.prompt) && JSON.stringify((recheck.choices ?? []).map((c: unknown) => JSON.stringify(c)).sort()) === JSON.stringify((check.choices ?? []).map((c: unknown) => JSON.stringify(c)).sort());
  const rest = await runCorrect(h, fam, sessionId);
  const recheckOutcome = rest.find((r) => r.stepId === "ba6~recheck")!;
  const guidedOutcome = rest.find((r) => r.stepId === "ba6~reteach-guided")!;
  assert.equal(guidedOutcome.masteryDelta, 0, "the guided rehearsal earns no mastery credit");
  assert.equal(recheckOutcome.result, "correct");
  const after = await storedShell(h, sessionId);
  assert.equal(after.state.reteach.entries[0].passed, true, "the re-check verdict closes the ledger entry");
  // D-6 fixed: no other form exists for this lesson, so the re-check re-asks
  // the same item whose key solve-together revealed — and its pass is now
  // honestly classified as guided practice (never independent).
  assert.equal(recheckIsSameItem, true, "D-6: the re-check re-asks the same item (no other form exists for this lesson)");
  assert.equal(recheckOutcome.practice, "guided", "D-6: verbatim re-check after a revealed key is recorded as guided practice");
  writeReceipt("case3b-failed-check-reteach", "learning-svc", TEST_FILE, {
    lesson: { templateId: shell.templateId, lessonVersion: shell.lessonVersion, checkStepId: "ba6" },
    firstMiss: { result: miss1.body.result, advance: miss1.body.advance, hintRevealed: true },
    secondMiss: { result: miss2.body.result, revealedKey: Boolean(miss2.body.reveal), insertedSteps: inserted.slice(0, 3) },
    reteachLedger: after.state.reteach.entries,
    adjustEvent: adjust[0].payload,
    recheck: { sameItemAsFailedCheck: recheckIsSameItem, result: recheckOutcome.result, practice: recheckOutcome.practice, masteryDelta: recheckOutcome.masteryDelta },
    observedLimit: "D-6: no alternate form exists for nova.balance-equations.v1; verbatim re-check after reveal is classified guided",
  });
});

test("case 3b′ (draft cells bundle): an item worked together is exposed; “I'm ready” serves a FRESH item in another form with independent evidence", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-path" });
  const prep = await prepare(h, fam, { tutorSlug: "spark", conceptId: "science.cells.plant-animal" });
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  assert.equal(prep.body.concept.reviewStatus, "draft_pending_review");
  const sessionId = prep.body.sessionId as string;
  await runCorrect(h, fam, sessionId, "cl10");
  const adapt = (body: Record<string, unknown>) => call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/adapt`, body);

  const together = await adapt({ signal: "try_with_me", stepId: "cl10", requestId: "k127-together", basePlanVersion: 0 });
  assert.equal(together.status, 200, together.raw.slice(0, 300));
  assert.equal(together.body.revision.action, "guided_practice");
  assert.equal(together.body.revision.exposesAnswer, true);
  await runCorrect(h, fam, sessionId, "cl10"); // the inserted guided rep

  const ready = await adapt({ signal: "ready_to_try", stepId: "cl10", requestId: "k127-ready", basePlanVersion: together.body.planVersion });
  assert.equal(ready.status, 200, ready.raw.slice(0, 300));
  assert.equal(ready.body.revision.action, "independent_check");
  assert.ok(ready.body.revision.reasonCodes.includes("item-answer-exposed"), "saying “I'm ready” is a request to be checked, on a fresh item");
  const fresh = (ready.body.replacementSteps as any[])[0];
  assert.match(fresh.id, /fresh-check/);

  const shell = await storedShell(h, sessionId);
  const freshStored = shell.lesson.steps[shell.state.stepIndex];
  const original = shell.lesson.steps.find((s: any) => s.id === "cl10");
  assert.equal(freshStored.id, fresh.id);
  assert.notEqual(freshStored.prompt, original.prompt, "another form: a different, never-served item");
  assert.equal(freshStored.purpose, "independent_check");
  const freshAnswer = await answerStep(h, fam, sessionId, freshStored, correctAnswerFor(freshStored));
  assert.equal(freshAnswer.body.result, "correct");
  // D-8 fixed: the fresh independent check carries its own item root (`fresh.id`),
  // so exposure on `cl10` does not mis-label it as guided.
  assert.equal(freshAnswer.body.practice ?? null, null, "D-8: the fresh independent item is recorded as independent evidence");
  const exposedAnswer = await answerStep(h, fam, sessionId, original, correctAnswerFor(original));
  assert.equal(exposedAnswer.body.result, "correct");
  assert.equal(exposedAnswer.body.practice, "guided", "the exposed item's pass is guided practice, never independent");
  writeReceipt("case3b-fresh-form-draft-concept", "learning-svc", TEST_FILE, {
    contentClass: "draft_pending_review",
    workedTogether: { action: together.body.revision.action, exposesAnswer: together.body.revision.exposesAnswer },
    readyToTry: { action: ready.body.revision.action, reasonCodes: ready.body.revision.reasonCodes, insertedStepId: fresh.id },
    freshItem: { differentPromptFromExposedItem: true, purpose: freshStored.purpose, result: freshAnswer.body.result, practice: freshAnswer.body.practice ?? null },
    exposedItem: { stepId: "cl10", result: exposedAnswer.body.result, practice: exposedAnswer.body.practice },
  });
});

test("case 3c: stale mastery is no longer current — the skill is re-selected and the adult surfaces name a retention check (not scheduled)", { skip: SKIP }, async () => {
  const horizon = PROGRESSION_POLICY.masteryFreshnessDays;
  const stale = await seedFamily(h, { grade: "6", label: "k127-path" });
  await seedCompletedEvidence(h, stale, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 85 }, daysAgo: horizon + 17 });
  await seedCompletedEvidence(h, stale, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 88 }, daysAgo: horizon + 15 });
  const fresh = await seedFamily(h, { grade: "6", label: "k127-path" });
  await seedCompletedEvidence(h, fresh, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 85 }, daysAgo: 3 });
  await seedCompletedEvidence(h, fresh, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 88 }, daysAgo: 1 });

  const staleHub = await readiness(h, stale, "nova");
  const freshHub = await readiness(h, fresh, "nova");
  assert.equal(staleHub.readinessV2.objective.id, "ccss-math.6.EE.B.5", "stale mastery: the skill is the next objective again");
  assert.notEqual(freshHub.readinessV2.objective.id, "ccss-math.6.EE.B.5", "current mastery: the walk has moved on");

  const prep = await prepare(h, stale, { tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready");
  const decision = await decisionRow(h, prep.body.sessionId);
  const shell = await storedShell(h, prep.body.sessionId);
  assert.equal(decision.selectedSkillId, "ccss-math.6.EE.B.5");
  assert.equal(shell.servedRole, "target");

  const domain = await call(h, stale.parentToken, "GET", `/api/learning/learners/${stale.learnerId}/adaptive/domains/nova`);
  assert.equal(domain.status, 200, domain.raw.slice(0, 300));
  const retention = (domain.body.nextChecks as any[]).find((c) => c.kind === "retention");
  assert.ok(retention, "the adult domain view lists a retention check");
  assert.equal(retention.skillId, "ccss-math.6.EE.B.5");
  assert.ok(retention.dueAt, "with a due date derived from the last completion");
  assert.equal(retention.scheduled, false, "OBSERVED LIMIT: the retention check is not scheduled");
  const oversight = await call(h, stale.parentToken, "GET", `/api/learning/learners/${stale.learnerId}/oversight/nova`);
  assert.equal(oversight.status, 200, oversight.raw.slice(0, 300));
  const nextAction = oversight.body.adaptation?.data?.nextAction;
  assert.equal(nextAction?.kind, "retention_check");
  writeReceipt("case3c-stale-mastery-retention", "learning-svc", TEST_FILE, {
    policy: { masteryFreshnessDays: horizon, retentionCheckAfterDays: PROGRESSION_POLICY.retentionCheckAfterDays, version: PROGRESSION_POLICY.version },
    stale: {
      hubObjective: staleHub.readinessV2.objective,
      decision: { selectedSkillId: decision.selectedSkillId, reasonCodes: decision.selectionReasonCodes },
      servedRole: shell.servedRole,
      templateId: shell.templateId,
      retentionCheck: { kind: retention.kind, skillId: retention.skillId, scheduled: retention.scheduled, label: retention.label },
      oversightNextAction: nextAction,
    },
    currentMasteryContrast: { hubObjective: freshHub.readinessV2.objective },
    observedLimit: "no distinct retention activity is served; the full lesson for the skill is re-served and nextChecks[].scheduled is false",
  });
});

test("D-7 acceptance: a teacher-assigned lesson steers to the assigned objective when mapped & alignment is on, respects alignment off, and falls back when unmapped", { skip: SKIP }, async () => {
  // 1. Mapped objective + alignment on -> steers to assigned skill & sets binding state "bound".
  const fam = await seedFamily(h, { grade: "6", label: "k127-path" });
  const teacher = await seedTeacher(h, fam);
  const assigned = { standardCode: "5.G.A.1", skillIds: ["ccss-math.5.G.A.1"], objectiveText: "Graph points on the coordinate plane", targetGrade: "6" };
  const created = await call(h, teacher.teacherToken, "POST", "/api/learning/assignments", { title: "Coordinate plane", subject: "Math", learnerIds: [fam.learnerId], objectiveSnapshot: assigned });
  assert.equal(created.status, 201, created.raw.slice(0, 300));
  const prep = await prepare(h, fam, { tutorSlug: "nova", entrySource: "teacher_assigned", assignmentId: created.body.id, assignmentVersion: created.body.version });
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  assert.equal(prep.body.entry.assignmentId, created.body.id);
  assert.deepEqual(prep.body.entry.objective.skillIds, assigned.skillIds);
  assert.equal(prep.body.entry.objectiveBinding?.state, "bound");
  assert.equal(prep.body.entry.objectiveBinding?.classClaimAllowed, true);
  assert.deepEqual(prep.body.entry.objectiveBinding?.matchedSkillIds, ["ccss-math.5.G.A.1"]);
  const shell = await storedShell(h, prep.body.sessionId);
  assert.equal(shell.entry.assignmentVersion, 1);
  assert.equal(shell.templateId, "nova.coordinate-plane.v1");
  assert.equal(shell.servedRole, "target");
  assert.ok((shell.graphSkillIds as string[]).includes("ccss-math.5.G.A.1"));
  const decision = await decisionRow(h, prep.body.sessionId);

  // 2. teacherAlignment "off" -> disabled_by_policy; generic walk runs instead.
  const famOff = await seedFamily(h, { grade: "6", label: "k127-path-off" });
  const teacherOff = await seedTeacher(h, famOff);
  await h.db.insert(h.dbm.learnerSettings).values({
    learnerId: famOff.learnerId,
    alignmentPreferences: { teacherAlignment: "off" },
    updatedBy: famOff.parentId,
  });
  const createdOff = await call(h, teacherOff.teacherToken, "POST", "/api/learning/assignments", { title: "Coordinate plane", subject: "Math", learnerIds: [famOff.learnerId], objectiveSnapshot: assigned });
  assert.equal(createdOff.status, 201, createdOff.raw.slice(0, 300));
  const prepOff = await prepare(h, famOff, { tutorSlug: "nova", entrySource: "teacher_assigned", assignmentId: createdOff.body.id, assignmentVersion: createdOff.body.version });
  assert.equal(prepOff.body.status, "ready", prepOff.raw.slice(0, 300));
  assert.equal(prepOff.body.entry.objectiveBinding?.state, "disabled_by_policy");
  assert.equal(prepOff.body.entry.objectiveBinding?.teacherAlignment, "off");
  assert.equal(prepOff.body.entry.objectiveBinding?.classClaimAllowed, false);
  const decisionOff = await decisionRow(h, prepOff.body.sessionId);
  assert.notEqual(decisionOff.selectedSkillId, "ccss-math.5.G.A.1");

  // 3. Unmapped skillId -> unbound; generic walk runs instead.
  const famUnmapped = await seedFamily(h, { grade: "6", label: "k127-path-unmapped" });
  const teacherUnmapped = await seedTeacher(h, famUnmapped);
  const unmappedObj = { standardCode: "99.X.1", skillIds: ["ccss-math.not-in-graph"], objectiveText: "Unmapped topic", targetGrade: "6" };
  const createdUnmapped = await call(h, teacherUnmapped.teacherToken, "POST", "/api/learning/assignments", { title: "Unmapped", subject: "Math", learnerIds: [famUnmapped.learnerId], objectiveSnapshot: unmappedObj });
  assert.equal(createdUnmapped.status, 201, createdUnmapped.raw.slice(0, 300));
  const prepUnmapped = await prepare(h, famUnmapped, { tutorSlug: "nova", entrySource: "teacher_assigned", assignmentId: createdUnmapped.body.id, assignmentVersion: createdUnmapped.body.version });
  assert.equal(prepUnmapped.body.status, "ready", prepUnmapped.raw.slice(0, 300));
  assert.equal(prepUnmapped.body.entry.objectiveBinding?.state, "unbound");
  assert.deepEqual(prepUnmapped.body.entry.objectiveBinding?.matchedSkillIds, []);
  const decisionUnmapped = await decisionRow(h, prepUnmapped.body.sessionId);
  assert.notEqual(decisionUnmapped.selectedSkillId, "ccss-math.not-in-graph");

  writeReceipt("acceptance-teacher-assigned-objective-steering", "learning-svc", TEST_FILE, {
    assignedObjective: assigned,
    served: { templateId: shell.templateId, graphSkillIds: shell.graphSkillIds, servedRole: shell.servedRole, objectiveBinding: prep.body.entry.objectiveBinding, lessonGoal: prep.body.lessonGoal },
    decision: { selectedSkillId: decision.selectedSkillId, reasonCodes: decision.selectionReasonCodes },
    alignmentOff: { objectiveBinding: prepOff.body.entry.objectiveBinding, selectedSkillId: decisionOff.selectedSkillId },
    unmappedSkill: { objectiveBinding: prepUnmapped.body.entry.objectiveBinding, selectedSkillId: decisionUnmapped.selectedSkillId },
  });
});
