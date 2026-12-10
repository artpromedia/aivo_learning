/**
 * C7 — PE participation is separate from demonstrated motor skill.
 *
 * Through the REAL lesson-shell routes on real Postgres (synthetic learners):
 * the prepare route serves the authored grade 3–5 marching template
 * (`vigor.march-at-your-pace.v1`) and its movement rounds are answered
 * through the normal answer handler.
 *
 * A movement round submits only the learner's own tap count. Nobody observed
 * the movement and a client can send any number, so every submission is
 * participation: accepted, always advancing, zero mastery, zero stars,
 * labelled unscored and self-reported.
 *
 *   - a full count, a partial count, an inflated count;
 *   - a duplicated submission (same key, a second key, a reused key);
 *   - the alternate participation path (a partner-entered acknowledgement,
 *     "that was plenty for today", a zero count) — the lesson still completes;
 *   - the knowledge and decision questions of the same lesson still score, and
 *     completion is the same whether the learner tapped every count or none;
 *   - a session resumed from before this rule keeps the receipt it was given
 *     (replayed verbatim, never re-scored); later movement on its stored
 *     lesson earns nothing and the old movement delta stays out of the durable
 *     mastery evidence;
 *   - generated and older stored step shapes, and the graded homework desk;
 *   - control: the other gentle tutors' speak steps keep their contract.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack";
import {
  applyAnswer,
  correctAnswerFor,
  ENCOURAGE,
  getTemplateById,
  independentMasteryEstimate,
  masteryScale,
  sceneToStep,
  verdictClientEventId,
  type Lesson,
  type LessonShellState,
  type Step,
} from "@aivo/lesson-shell";
import { answerInputDigest, verdictEventTypeFor } from "../src/lib/lesson-shell-answer-persistence.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  bootHarness,
  call,
  complete,
  outboxRows,
  prepare,
  runCorrect,
  seedFamily,
  sessionRow,
  shellEvents,
  storedShell,
  type CallResult,
  type Family,
  type Harness,
} from "./helpers/k12-7-harness.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip();
const MARCH_ID = "vigor.march-at-your-pace.v1";
const MARCH = getTemplateById(MARCH_ID)!;
const authored = (id: string): Step => MARCH.lesson.steps.find((s) => s.id === id)!;

let h: Harness;
let keySeq = 0;

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
});
after(async () => {
  if (SKIP) return;
  await h.close();
});

/** A grade 3–5 learner on the marching lesson the prepare route serves. */
async function startMarch(grade = "3"): Promise<{ fam: Family; sessionId: string }> {
  const fam = await seedFamily(h, { grade, label: "c7-pe" });
  const prep = await prepare(h, fam, { tutorSlug: "vigor" });
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.templateId, MARCH_ID, "the prepare route served the grade 3–5 marching template");
  assert.equal(shell.tutorSlug, "vigor");
  // The wire step is the learner-paced counter: a target, never a timer, never a key.
  const wire = (prep.body.lesson.steps as Array<Record<string, unknown>>).find((s) => s.id === "vm5")!;
  assert.equal(wire.kind, "move");
  assert.equal(wire.moves, 6);
  return { fam, sessionId };
}

function answer(fam: Family, sessionId: string, stepId: string, response: unknown, extra: Record<string, unknown> = {}): Promise<CallResult> {
  return call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId,
    response,
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: `c7-${stepId}-${++keySeq}-${Math.random().toString(16).slice(2, 8)}`,
    ...extra,
  });
}

async function stateOf(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState }> {
  const shell = await storedShell(h, sessionId);
  return { lesson: shell.lesson as Lesson, state: shell.state as LessonShellState };
}

const SELF_REPORT = {
  evidenceClassification: "learner_self_report",
  practiceOnly: true,
  countsTowardMastery: false,
  approvalDigest: null,
};

/** The verdict of a movement round: participation, nothing earned, labelled honestly. */
function assertParticipation(r: CallResult, label: string): void {
  assert.equal(r.status, 200, `${label}: ${r.raw.slice(0, 300)}`);
  assert.equal(r.body.result, "accepted", `${label}: never a correctness verdict`);
  assert.equal(r.body.masteryDelta, 0, `${label}: zero motor mastery`);
  assert.equal(r.body.starsDelta, 0, `${label}: zero mastery stars`);
  assert.equal(r.body.advance, true, `${label}: the learner moves on whatever the count`);
  assert.equal(r.body.revealHint, null, `${label}: no hint is charged`);
  assert.equal(r.body.reveal, null);
  assert.equal(r.body.validity, "unscored", label);
  assert.equal(r.body.reasonCode, "movement_self_report", label);
  assert.equal(r.body.countsTowardMastery, false, label);
  assert.equal(r.body.evidenceClassification, "learner_self_report", `${label}: self-reported, never an adult observation`);
  assert.deepEqual(r.body.wholeLearnerEvidence, SELF_REPORT, label);
  assert.equal(r.body.practice, null, label);
}

function assertMovementOutcome(state: LessonShellState, stepId: string, response: unknown): void {
  const outcome = state.outcomes.find((o) => o.stepId === stepId)!;
  assert.ok(outcome, `${stepId} has a stored outcome`);
  assert.equal(outcome.kind, "move");
  assert.equal(outcome.result, "accepted");
  assert.equal(outcome.masteryDelta, 0);
  assert.equal(outcome.starsDelta, 0);
  assert.equal(outcome.practice, undefined, "not classified as guided or independent practice");
  assert.deepEqual(outcome.response, response, "the learner's own tally is kept as submitted");
  assert.equal((outcome.responseInterpretation as { version?: string } | undefined)?.version, "movement-interpretation/v1");
}

test("C7: a full count on the marching round is participation — zero motor mastery, zero stars, the encouraging line kept", { skip: SKIP }, async () => {
  const { fam, sessionId } = await startMarch();
  const walked = await runCorrect(h, fam, sessionId, "vm5");
  const formCheck = walked.find((o) => o.stepId === "vm4")!;
  assert.deepEqual([formCheck.kind, formCheck.result, formCheck.masteryDelta], ["guided", "correct", 10], "the form-check question before the round scored normally");
  const before = (await stateOf(sessionId)).state;

  const r = await answer(fam, sessionId, "vm5", { count: 6 });
  assertParticipation(r, "full count");
  assert.equal(r.body.replayed, false);
  assert.equal(r.body.feedback, authored("vm5").feedbackRight, "the round's own encouraging line");
  assert.deepEqual(r.body.responseInterpretation, {
    version: "movement-interpretation/v1", status: "unscored", reason: "participation_only", capture: "self_reported_count",
  });
  assert.equal(r.body.stars, before.stars, "the star total did not move");
  assert.equal(r.body.masteryEst, before.masteryEst, "the mastery estimate did not move");
  assert.equal(r.body.completed, false);

  const { lesson, state } = await stateOf(sessionId);
  assert.equal(lesson.steps[state.stepIndex]!.id, "vm6", "the lesson advanced to the rest stop");
  assert.equal(state.stars, before.stars);
  assert.equal(state.masteryEst, before.masteryEst);
  assertMovementOutcome(state, "vm5", { count: 6 });
  // The stored step still carries the authored masteryDelta the rule overrides.
  assert.equal(lesson.steps.find((s) => s.id === "vm5")!.masteryDelta, 10);

  // The durable verdict receipt carries the same zeroes and the same label.
  const verdict = (await shellEvents(h, sessionId)).find((e: any) => e.clientEventId === r.body.receipt.clientEventId);
  assert.ok(verdict, "the verdict receipt row exists");
  assert.equal(verdict.payload.masteryDelta, 0);
  assert.equal(verdict.payload.starsDelta, 0);
  assert.equal(verdict.payload.verdict.validity, "unscored");
  assert.equal(verdict.payload.verdict.reasonCode, "movement_self_report");
  assert.equal(verdict.payload.verdict.countsTowardMastery, false);
});

test("C7: a partial count and an inflated count earn the same nothing and still advance — no tap quota", { skip: SKIP }, async () => {
  const { fam, sessionId } = await startMarch("4");
  await runCorrect(h, fam, sessionId, "vm5");
  const before = (await stateOf(sessionId)).state;

  const partial = await answer(fam, sessionId, "vm5", { count: 2 });
  assertParticipation(partial, "partial count");
  assert.ok((ENCOURAGE as readonly string[]).includes(partial.body.feedback), `encouraging feedback (got "${partial.body.feedback}")`);
  assert.notEqual(partial.body.feedback, authored("vm5").feedbackRight, "an unfinished round is not announced as done");
  assert.equal(partial.body.responseInterpretation.capture, "self_reported_count");
  assert.equal(partial.body.stars, before.stars);
  assert.equal(partial.body.masteryEst, before.masteryEst);
  let now = await stateOf(sessionId);
  assert.equal(now.lesson.steps[now.state.stepIndex]!.id, "vm6", "two taps of six still reach the rest stop");
  assertMovementOutcome(now.state, "vm5", { count: 2 });

  const rest = await answer(fam, sessionId, "vm6", { choiceIndex: 0 });
  assert.equal(rest.status, 200, rest.raw.slice(0, 300));
  assert.equal(rest.body.result, "accepted");

  // A client can send any number: an inflated tally earns exactly what an honest one does.
  const inflated = await answer(fam, sessionId, "vm7", { count: 9999 });
  assertParticipation(inflated, "inflated count");
  assert.equal(inflated.body.stars, before.stars);
  assert.equal(inflated.body.masteryEst, before.masteryEst);
  now = await stateOf(sessionId);
  assert.equal(now.lesson.steps[now.state.stepIndex]!.id, "vm8");
  assertMovementOutcome(now.state, "vm7", { count: 9999 });
});

test("C7: a duplicated movement submission replays the same participation record and never adds credit", { skip: SKIP }, async () => {
  const { fam, sessionId } = await startMarch("5");
  await runCorrect(h, fam, sessionId, "vm5");
  const before = (await stateOf(sessionId)).state;

  const first = await answer(fam, sessionId, "vm5", { count: 6 }, { clientEventId: "c7-dup-vm5" });
  assertParticipation(first, "first submission");
  const afterFirst = (await stateOf(sessionId)).state;
  const eventsAfterFirst = (await shellEvents(h, sessionId)).length;

  // 1. The same key again (a retried request): the stored verdict, verbatim.
  const replay = await answer(fam, sessionId, "vm5", { count: 6 }, { clientEventId: "c7-dup-vm5" });
  assertParticipation(replay, "same-key replay");
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.receipt, first.body.receipt, "the replay cites the same verdict receipt");
  assert.equal(replay.body.stars, before.stars);
  assert.equal(replay.body.masteryEst, before.masteryEst);

  // 2. A second key for the already-answered round (a double tap, a second
  //    device): the stored outcome again, nothing new.
  const second = await answer(fam, sessionId, "vm5", { count: 6 }, { clientEventId: "c7-dup-vm5-again" });
  assertParticipation(second, "second key on the answered round");
  assert.equal(second.body.replayed, true);
  assert.deepEqual(second.body.receipt, first.body.receipt);

  // 3. The same key with a different tally is refused, typed; nothing is re-scored.
  const reused = await answer(fam, sessionId, "vm5", { count: 3 }, { clientEventId: "c7-dup-vm5" });
  assert.equal(reused.status, 409);
  assert.equal(reused.body.error, "idempotency_key_reused");

  const after = (await stateOf(sessionId)).state;
  assert.deepEqual(after.outcomes, afterFirst.outcomes, "no outcome was added, removed or changed");
  assert.equal(after.outcomes.filter((o) => o.stepId === "vm5").length, 1);
  assert.equal(after.stars, before.stars, "no star from any of the submissions");
  assert.equal(after.masteryEst, before.masteryEst, "no mastery from any of the submissions");
  assert.equal(after.stepIndex, afterFirst.stepIndex);
  const events = await shellEvents(h, sessionId);
  assert.equal(events.length, eventsAfterFirst, "no event row was written by the replay, the second key or the refused reuse");
  assert.equal(events.filter((e: any) => e.clientEventId === "c7-dup-vm5").length, 1, "exactly one attempt row");
  assert.equal(events.filter((e: any) => e.clientEventId === "c7-dup-vm5:verdict").length, 1, "exactly one verdict row");
});

test("C7: the alternate participation path — partner-entered, rest, a zero count — completes the lesson with the same evidence as tapping every count", { skip: SKIP }, async () => {
  // Learner A taps every count; learner B takes the accessible path.
  const a = await startMarch();
  await runCorrect(h, a.fam, a.sessionId);
  const aDone = await complete(h, a.fam, a.sessionId);
  assert.equal(aDone.status, 200, aDone.raw.slice(0, 300));

  const b = await startMarch();
  await runCorrect(h, b.fam, b.sessionId, "vm5");
  const before = (await stateOf(b.sessionId)).state;

  // A partner (or the learner) confirms taking part without counting anything.
  const attested = await answer(b.fam, b.sessionId, "vm5", { acknowledged: true }, { inputMode: "partner" });
  assertParticipation(attested, "partner-entered acknowledgement");
  assert.equal(attested.body.responseInterpretation.capture, "attestation");
  assert.ok((ENCOURAGE as readonly string[]).includes(attested.body.feedback));

  // Rest is always open: "That was plenty for today" is accepted and unscored.
  const rest = await answer(b.fam, b.sessionId, "vm6", { choiceIndex: 2 });
  assert.equal(rest.status, 200, rest.raw.slice(0, 300));
  assert.equal(rest.body.result, "accepted");
  assert.equal(rest.body.masteryDelta, 0);
  assert.equal(rest.body.starsDelta, 0);
  assert.equal(rest.body.advance, true);

  // The second round is left at zero: still no quota, no hint, no hold.
  const zero = await answer(b.fam, b.sessionId, "vm7", { count: 0 });
  assertParticipation(zero, "zero count");
  assert.equal(zero.body.responseInterpretation.capture, "self_reported_count");
  const mid = await stateOf(b.sessionId);
  assert.equal(mid.lesson.steps[mid.state.stepIndex]!.id, "vm8", "the accessible path reaches the knowledge check");
  assert.equal(mid.state.stars, before.stars);
  assert.equal(mid.state.masteryEst, before.masteryEst);
  assert.equal(mid.state.hintsUsed, before.hintsUsed, "choosing rest never costs a hint");

  await runCorrect(h, b.fam, b.sessionId);
  const bDone = await complete(h, b.fam, b.sessionId);
  assert.equal(bDone.status, 200, bDone.raw.slice(0, 300));
  assert.equal(bDone.body.status, "COMPLETED", "the lesson completes without a single counted movement");

  const aRow = await sessionRow(h, a.sessionId);
  const bRow = await sessionRow(h, b.sessionId);
  const aEnd = await stateOf(a.sessionId);
  const bEnd = await stateOf(b.sessionId);
  for (const [name, row, end, done] of [["tapped every count", aRow, aEnd, aDone], ["alternate path", bRow, bEnd, bDone]] as const) {
    assert.equal(end.state.stars, 3, `${name}: three stars, one per knowledge question`);
    assert.equal(row.xpEarned, 30, `${name}: no XP from movement`);
    assert.equal(done.body.summary.stars, 3, name);
    assert.deepEqual(done.body.summary.independent, { solo: 3, supported: 0 }, `${name}: only the knowledge questions are counted work`);
    assert.equal(done.body.summary.attempted, 10, `${name}: every step, movement included, was taken`);
    assert.equal(done.body.summary.completed, true, name);
    const moved = end.state.outcomes.filter((o) => o.kind === "move");
    assert.equal(moved.length, 2, name);
    for (const o of moved) assert.deepEqual([o.result, o.masteryDelta, o.starsDelta], ["accepted", 0, 0], name);
    // The reward event engagement-svc reads carries knowledge stars only.
    const rewardEvent = (await outboxRows(h, row.id)).find((o: any) => o.eventType === "learning.lesson_completed" && o.audience === "engagement-svc");
    assert.ok(rewardEvent, `${name}: the lesson-completed event was enqueued`);
    assert.equal(rewardEvent.payload.stars, 3, name);
    assert.equal(rewardEvent.payload.independentCorrect, 3, name);
  }
  // Identical live estimate and identical durable evidence: the tap counts changed nothing.
  assert.equal(aEnd.state.masteryEst, bEnd.state.masteryEst);
  assert.deepEqual(aRow.masteryAfter, bRow.masteryAfter);
  assert.equal(Object.values(bRow.masteryAfter as Record<string, number>)[0], independentMasteryEstimate(bEnd.lesson, bEnd.state));
  assert.equal(bEnd.state.masteryEst, independentMasteryEstimate(bEnd.lesson, bEnd.state), "every point of the estimate came from knowledge questions");
  // The governed completion counts three scored target steps — never the movement rounds.
  const [summaryRow] = await h.db
    .select()
    .from(h.dbm.lessonSessionSummaries)
    .where(h.orm.eq(h.dbm.lessonSessionSummaries.lessonSessionId, b.sessionId));
  assert.equal(summaryRow.summary.governedCompletion.totalTargetScoredSteps, 3);
  assert.equal(summaryRow.summary.governedCompletion.targetIndependentAttempted, 3);
});

async function startAtKnowledgeCheck() {
  const { fam, sessionId } = await startMarch();
  await runCorrect(h, fam, sessionId, "vm5");
  await answer(fam, sessionId, "vm5", { count: 1 });
  await answer(fam, sessionId, "vm6", { choiceIndex: 1 });
  await answer(fam, sessionId, "vm7", { acknowledged: true });
  const { lesson, state: before } = await stateOf(sessionId);
  const check = lesson.steps[before.stepIndex]!;
  assert.equal(check.id, "vm8");
  return { fam, sessionId, before, lesson, check };
}

test("C7: a valid knowledge miss advances without credit and a late correct answer cannot rescore it", { skip: SKIP }, async () => {
  const { fam, sessionId, before, check } = await startAtKnowledgeCheck();
  const choiceIndex = check.choices!.findIndex((c) => !c.correct);
  assert.ok(choiceIndex >= 0);
  const miss = await answer(fam, sessionId, check.id, { choiceIndex });
  assert.equal(miss.status, 200, miss.raw.slice(0, 300));
  assert.equal(miss.body.result, "accepted");
  assert.equal(miss.body.advance, true);
  assert.equal(miss.body.masteryDelta, 0);
  assert.equal(miss.body.starsDelta, 0);
  assert.equal(miss.body.revealHint, null);
  assert.equal(miss.body.revealAnotherWay, null);
  assert.equal(miss.body.validity, "unscored");
  assert.equal(miss.body.reasonCode, "tried");
  assert.equal(miss.body.countsTowardMastery, false);
  assert.deepEqual(miss.body.responseInterpretation, { version: "gentle-attempt/v1", status: "unscored", reason: "tried" });

  const late = await answer(fam, sessionId, check.id, correctAnswerFor(check));
  assert.equal(late.status, 200, late.raw.slice(0, 300));
  assert.equal(late.body.replayed, true);
  assert.deepEqual(late.body.receipt, miss.body.receipt);
  assert.equal(late.body.countsTowardMastery, false);
  const { state } = await stateOf(sessionId);
  assert.equal(state.stepIndex, before.stepIndex + 1);
  assert.equal(state.stars, before.stars);
  assert.equal(state.masteryEst, before.masteryEst);
  assert.equal(state.hintsUsed, before.hintsUsed);
  assert.deepEqual(state.outcomes.filter((o) => o.stepId === check.id).map((o) => [o.result, o.masteryDelta, o.starsDelta]), [["accepted", 0, 0]]);
});

test("C7: the first hint is free but a resumed knowledge retry earns half credit", { skip: SKIP }, async () => {
  for (const retry of [false, true]) {
    const { fam, sessionId, before, lesson, check } = await startAtKnowledgeCheck();
    assert.equal(check.noHintPenalty, true);
    if (retry) {
      // Before gentle progression a first miss left the learner on vm8.
      const { state } = applyAnswer({
        state: before, lesson, step: check, clientEventId: "legacy-vm8", now: new Date(),
        response: { choiceIndex: check.choices!.findIndex((c) => !c.correct) },
        hintsUsedThisStep: 0, skillCode: lesson.skillCode,
        outcome: { result: "incorrect", advance: false, masteryDelta: 0, starsDelta: 0 },
      });
      const data = (await sessionRow(h, sessionId)).sessionData as any;
      await h.db.update(h.dbm.lessonSessions).set({
        sessionData: { ...data, lessonShell: { ...data.lessonShell, state } },
      }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
    }
    const right = await answer(fam, sessionId, check.id, correctAnswerFor(check), { hintsUsed: 1 });
    assert.equal(right.status, 200, right.raw.slice(0, 300));
    assert.equal(right.body.result, "correct");
    assert.equal(right.body.masteryDelta, retry ? 7 : 14);
    assert.equal(right.body.starsDelta, 1);
    assert.equal(right.body.stars, before.stars + 1);
    assert.ok(right.body.masteryEst > before.masteryEst, "knowledge moves the estimate");
    assert.equal(right.body.evidenceClassification, undefined);
  }
});

test("C7: a session resumed from before the rule keeps its receipt; later movement earns nothing and the old delta stays out of durable mastery", { skip: SKIP }, async () => {
  const { fam, sessionId } = await startMarch();
  await runCorrect(h, fam, sessionId, "vm5");
  const row = await sessionRow(h, sessionId);
  const shell = (row.sessionData as any).lessonShell;
  const state = shell.state as LessonShellState;
  const lesson = shell.lesson as Lesson;

  // The rows a server wrote for this round BEFORE the rule: accepted, half of
  // the authored 10 as mastery, one star — state, attempt row and verdict row.
  const legacyKey = "c7-legacy-vm5";
  const response = { count: 6 };
  const legacyDelta = 5;
  const answeredAt = new Date().toISOString();
  const legacyMasteryEst = Math.max(0, Math.min(100, Math.round(state.masteryEst + legacyDelta * masteryScale(lesson))));
  const legacyState: LessonShellState = {
    ...state,
    stepIndex: state.stepIndex + 1,
    stars: state.stars + 1,
    masteryEst: legacyMasteryEst,
    outcomes: [
      ...state.outcomes,
      {
        stepId: "vm5", kind: "move", stage: "practice", result: "accepted", attempts: 1, hintsUsed: 0,
        masteryDelta: legacyDelta, starsDelta: 1, response, isCheck: false, skillCode: lesson.skillCode,
        answeredAt, scoringVersion: "response-validity/v1",
      },
    ],
    applied: { ...state.applied, vm5: legacyKey },
  };
  await h.db
    .update(h.dbm.lessonSessions)
    .set({ sessionData: { ...(row.sessionData as Record<string, unknown>), lessonShell: { ...shell, state: legacyState } } })
    .where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const inputDigest = answerInputDigest("vm5", response);
  const scope = { lessonSessionId: sessionId, tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "vigor", stepId: "vm5" };
  await h.db.insert(h.dbm.lessonShellEvents).values([
    {
      ...scope, eventType: "response_submitted", clientEventId: legacyKey,
      payload: { result: "accepted", inputMode: "tap", hintsUsed: 0, clientMs: null, inputDigest, domainResponse: null },
    },
    {
      ...scope, eventType: verdictEventTypeFor("accepted"), clientEventId: verdictClientEventId(legacyKey),
      payload: {
        masteryDelta: legacyDelta, starsDelta: 1, inputDigest,
        verdict: {
          result: "accepted", scoringVersion: "response-validity/v1", feedback: authored("vm5").feedbackRight,
          revealHint: null, revealAnotherWay: null, masteryDelta: legacyDelta, starsDelta: 1,
          masteryEst: legacyMasteryEst, stars: state.stars + 1, advance: true,
          nextStepIndex: state.stepIndex + 1, completed: false, practice: null,
        },
      },
    },
  ] as any);
  const eventsBefore = (await shellEvents(h, sessionId)).length;

  // 1. The prior receipt replays exactly as it was issued — never re-scored down.
  const replay = await answer(fam, sessionId, "vm5", response, { clientEventId: legacyKey });
  assert.equal(replay.status, 200, replay.raw.slice(0, 300));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "accepted");
  assert.equal(replay.body.masteryDelta, legacyDelta, "the receipt's mastery delta is replayed verbatim");
  assert.equal(replay.body.starsDelta, 1, "the receipt's star is replayed verbatim");
  assert.equal(replay.body.feedback, authored("vm5").feedbackRight);
  assert.equal(replay.body.stars, state.stars + 1);
  assert.equal(replay.body.masteryEst, legacyMasteryEst);
  assert.equal(replay.body.validity, undefined, "an old receipt is not relabelled");
  assert.equal(replay.body.receipt.clientEventId, verdictClientEventId(legacyKey));
  assert.equal((await shellEvents(h, sessionId)).length, eventsBefore, "the replay wrote nothing");
  assert.deepEqual((await stateOf(sessionId)).state.outcomes, legacyState.outcomes, "the stored outcome is untouched");

  // 2. The same stored lesson, answered after the rule: the next round earns nothing.
  await answer(fam, sessionId, "vm6", { choiceIndex: 0 });
  const round2 = await answer(fam, sessionId, "vm7", { count: 5 });
  assertParticipation(round2, "round 2 on the resumed lesson");
  assert.equal(round2.body.stars, state.stars + 1, "no new star");
  assert.equal(round2.body.masteryEst, legacyMasteryEst, "no new mastery");

  await runCorrect(h, fam, sessionId);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const end = await stateOf(sessionId);
  const finished = await sessionRow(h, sessionId);

  // 3. Durable mastery evidence is the knowledge questions alone: the old
  //    movement delta moved the live estimate the learner already saw, and
  //    is not written as progress evidence.
  const knowledgeOnly = end.state.outcomes
    .filter((o) => o.kind !== "move")
    .reduce((est, o) => Math.max(0, Math.min(100, Math.round(est + o.masteryDelta * masteryScale(end.lesson)))), end.state.masteryStart);
  const written = Object.values(finished.masteryAfter as Record<string, number>);
  assert.equal(written.length, 1, JSON.stringify(finished.masteryAfter));
  assert.equal(written[0], knowledgeOnly, "masteryAfter is the fold over the knowledge questions only");
  assert.equal(written[0], independentMasteryEstimate(end.lesson, end.state));
  assert.ok(written[0]! < end.state.masteryEst, `durable ${written[0]} sits below the live ${end.state.masteryEst} the old receipt credited`);

  // 4. Nothing already given is taken back: the old star stays in the total
  //    (three knowledge stars + the one the old receipt issued); round 2 added none.
  assert.equal(end.state.stars, 4);
  assert.equal(finished.xpEarned, 40);
  assert.equal(end.state.outcomes.find((o) => o.stepId === "vm5")!.starsDelta, 1);
  assert.equal(end.state.outcomes.find((o) => o.stepId === "vm7")!.starsDelta, 0);
});

test("C7: generated and older stored step shapes, and the graded homework desk, are all participation", { skip: SKIP }, async () => {
  const frogJumps = ALL_TUTORS_SCENES.find((s) => s.sceneId === "vigor-5-frog-jumps")!;

  /** Rewrite the stored lesson's two movement rounds (and optionally the mode) the way an older or generated session stored them. */
  async function withStoredShapes(mode: "lesson" | "homework"): Promise<{ fam: Family; sessionId: string; stars: number; masteryEst: number }> {
    const { fam, sessionId } = await startMarch();
    await runCorrect(h, fam, sessionId, "vm5");
    const row = await sessionRow(h, sessionId);
    const shell = (row.sessionData as any).lessonShell;
    const steps = (shell.lesson.steps as Step[]).map((s) => {
      // A generated scene step: a count scene, and a delta a generator attached.
      if (s.id === "vm5") return { ...sceneToStep(frogJumps, { id: "gen-jumps", stage: "practice" }), masteryDelta: 10 };
      // An older stored step: no target at all, a large delta, marked as a check.
      if (s.id === "vm7") return { id: "old-move", stage: "practice", kind: "move", prompt: "Do your stretches — tap after each one.", hints: ["Rest is training too."], masteryDelta: 25, isCheck: true } as Step;
      return s;
    });
    await h.db
      .update(h.dbm.lessonSessions)
      .set({
        sessionData: {
          ...(row.sessionData as Record<string, unknown>),
          lessonShell: { ...shell, mode, lesson: { ...shell.lesson, steps }, state: { ...shell.state, mode } },
        },
      })
      .where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
    return { fam, sessionId, stars: shell.state.stars, masteryEst: shell.state.masteryEst };
  }

  for (const mode of ["lesson", "homework"] as const) {
    for (const [label, first, second] of [
      ["scene value reaching the target, then a count", { sceneResponse: { value: 5 } }, { count: 3 }],
      ["a short scene value, then no count", { sceneResponse: { value: 1 } }, { acknowledged: true }],
      ["a plain count, then zero", { count: 5 }, { count: 0 }],
    ] as const) {
      const s = await withStoredShapes(mode);
      const tag = `${mode} · ${label}`;
      const gen = await answer(s.fam, s.sessionId, "gen-jumps", first);
      assertParticipation(gen, `${tag} · generated scene step`);
      assert.equal(gen.body.responseInterpretation.version, "movement-interpretation/v1", "the tally is never read as a numeric answer");
      const rest = await answer(s.fam, s.sessionId, "vm6", { choiceIndex: 0 });
      assert.equal(rest.status, 200, rest.raw.slice(0, 300));
      const old = await answer(s.fam, s.sessionId, "old-move", second);
      assertParticipation(old, `${tag} · older stored step`);
      const now = await stateOf(s.sessionId);
      assert.equal(now.lesson.steps[now.state.stepIndex]!.id, "vm8", `${tag}: both rounds advanced`);
      assert.equal(now.state.stars, s.stars, `${tag}: no star`);
      assert.equal(now.state.masteryEst, s.masteryEst, `${tag}: no mastery`);
      assert.equal(now.state.phase, "idle", `${tag}: never a wrong state`);
    }
  }
});

test("C7 control: the other gentle tutors' speak steps keep their contract — accepted, a star, no mastery, no movement label", { skip: SKIP }, async () => {
  // Echo (grade 1, "The S sound") and Harmony (grade 3, "How are you feeling?")
  // both serve an authored lesson with a plain speak step.
  const cases = [
    { tutorSlug: "echo", grade: "1", response: { saidAloud: true }, reason: "participation_only", capture: "tap_attestation", raw: null },
    { tutorSlug: "harmony", grade: "3", response: { transcript: "I feel calm" }, reason: "qualified_scorer_required", capture: "transcript", raw: "I feel calm" },
  ] as const;
  for (const c of cases) {
    const fam = await seedFamily(h, { grade: c.grade, label: `c7-${c.tutorSlug}` });
    const prep = await prepare(h, fam, { tutorSlug: c.tutorSlug });
    assert.equal(prep.body.status, "ready", `${c.tutorSlug}: ${prep.raw.slice(0, 300)}`);
    const sessionId = prep.body.sessionId as string;
    const served = await stateOf(sessionId);
    const speak = served.lesson.steps.find((s) => s.kind === "speak" && !(s as { speechTask?: unknown }).speechTask && !s.domainTask && !s.scene);
    assert.ok(speak, `${c.tutorSlug}: the served lesson has a plain speak step (${served.lesson.steps.map((s) => `${s.id}:${s.kind}`).join(" ")})`);
    await runCorrect(h, fam, sessionId, speak!.id);
    const before = (await stateOf(sessionId)).state;

    const r = await answer(fam, sessionId, speak!.id, c.response);
    assert.equal(r.status, 200, `${c.tutorSlug}: ${r.raw.slice(0, 300)}`);
    assert.equal(r.body.result, "accepted", c.tutorSlug);
    assert.equal(r.body.masteryDelta, 0, c.tutorSlug);
    assert.equal(r.body.starsDelta, 1, `${c.tutorSlug}: gentle speech keeps its star`);
    assert.equal(r.body.stars, before.stars + 1, c.tutorSlug);
    assert.equal(r.body.masteryEst, before.masteryEst, c.tutorSlug);
    assert.equal(r.body.advance, true, c.tutorSlug);
    assert.equal(r.body.feedback, "Your response is saved. We can check the idea another way.", c.tutorSlug);
    assert.deepEqual(r.body.responseInterpretation, {
      version: "speech-interpretation/v1", raw: c.raw, status: "unscored", reason: c.reason, capture: c.capture,
    }, c.tutorSlug);
    assert.equal(r.body.speechEvidence.responseMode, "typed_fallback", c.tutorSlug);
    assert.equal(r.body.speechEvidence.acousticEvidence, false, c.tutorSlug);
    assert.equal(r.body.validity, undefined, `${c.tutorSlug}: gentle speech carries no validity label, as before`);
    assert.equal(r.body.reasonCode, undefined, `${c.tutorSlug}: no movement label on speech`);
    assert.equal(r.body.evidenceClassification, undefined, c.tutorSlug);
    const outcome = (await stateOf(sessionId)).state.outcomes.find((o) => o.stepId === speak!.id)!;
    assert.deepEqual([outcome.kind, outcome.result, outcome.masteryDelta, outcome.starsDelta], ["speak", "accepted", 0, 1], c.tutorSlug);
  }
});
