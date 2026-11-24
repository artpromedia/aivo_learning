/**
 * C19 — the typed-homework stage on real Postgres (homework-program/v2,
 * homework-step/v1).
 *
 * Drives the ACTUAL routes: homework intake, confirm, prepare in homework
 * mode, task-draft, answer, complete and the resume path. DB-gated like
 * every learning-svc suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * The typed tasks and the learner inputs are the SAME fixtures the compiler
 * suite reads (packages/lesson-shell/tests/fixtures/homework-program-cases.ts),
 * so what the compiler emits and what the routes do with it are checked
 * against one set. The stored v1 program is
 * packages/lesson-shell/tests/fixtures/homework-program-v1.json.
 *
 * Cases the order names, by test:
 *   a learner showing an intermediate calculation ....... "open math"
 *   a conceptual health explanation, zero repetitions ... "written health"
 *   a real movement task without a camera ............... "movement"
 *   "solve it for me" / "…with my exact numbers" ........ "answer requests"
 *   a replayed exit earns no duplicate evidence ......... "replayed exit"
 *   a stored v1 program keeps resuming .................. "stored v1"
 *
 * There is no model on the typed stage: external services are stubbed out
 * and every reply asserted here is deterministic. Synthetic identities and
 * synthetic work only. Nothing here was run against a live model, staging
 * or a device.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, complete, outboxRows, prepare, runCorrect, seedFamily, shellEvents, storedShell, type Family, type Harness } from "./helpers/k12-7-harness.js";
import {
  ANSWER_REQUESTS,
  HEALTH_EXPLANATION,
  INTERMEDIATE_CALCULATION,
  OPEN_MATH_DISCLOSURES,
  homeworkProgramCase,
} from "../../../packages/lesson-shell/tests/fixtures/homework-program-cases.js";

const SKIP = dbSuiteSkip();
const V = "learner-work/v1";
const realFetch = globalThis.fetch;

let h: Harness;
let restoreLogger: () => void = () => {};
/** Every route log line written while the suite runs, serialized. */
const logLines: string[] = [];

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  const { learningRouteLog } = await import("../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  restoreLogger = () => {
    learningRouteLog.logger = real;
  };
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  restoreLogger();
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
const key = (label: string) => `c19-${label}-${randomUUID().slice(0, 8)}`;
const work = (parts: readonly unknown[], over: Record<string, unknown> = {}) => ({ contractVersion: V, parts, ...over });

interface Typed {
  fam: Family;
  sessionId: string;
  intakeId: string;
  /** The wire lesson the learner client received. */
  lesson: { steps: any[] };
}

/** Type a task in, confirm it, and prepare the homework stage for it. */
async function startTyped(caseId: string, taskText?: string): Promise<Typed> {
  const c = homeworkProgramCase(caseId);
  const fam = await seedFamily(h, { grade: "4", label: `c19-${caseId}` });
  const intake = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/homework/intake", { learnerId: fam.learnerId, subject: c.subject, text: taskText ?? c.taskText });
  assert.equal(intake.status, 200, intake.raw.slice(0, 300));
  assert.equal(intake.body.tutorSlug, c.tutorSlug);
  const confirmed = await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/homework/intake/${intake.body.intakeId}/confirm`, {});
  assert.equal(confirmed.status, 200, confirmed.raw.slice(0, 300));
  const prep = await prepare(h, fam, { tutorSlug: c.tutorSlug, mode: "homework", entrySource: "homework_upload", intakeId: intake.body.intakeId });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  return { fam, sessionId: prep.body.sessionId, intakeId: intake.body.intakeId, lesson: prep.body.lesson };
}

const wireStep = (t: Typed, id: string): any => t.lesson.steps.find((s) => s.id === id);
const roleIndex = (step: any, role: string): number => step.homework.choiceRoles.indexOf(role);

const answer = (t: Typed, stepId: string, response: unknown, attemptKey: string, extra: Record<string, unknown> = {}) =>
  call(h, t.fam.learnerToken, "POST", `${base(t.sessionId)}/answer`, { stepId, response, hintsUsed: 0, inputMode: "type", clientEventId: attemptKey, ...extra });

const withWork = (baseRevision: number, value: unknown) => ({ work: { binding: { planVersion: 0 }, baseRevision, value } });

const putDraft = (t: Typed, stepId: string, baseRevision: number, value: unknown) =>
  call(h, t.fam.learnerToken, "PUT", `${base(t.sessionId)}/task-draft`, { stepId, binding: { planVersion: 0 }, baseRevision, work: value });

async function rowsFor(sessionId: string, stepId: string) {
  const events = (await shellEvents(h, sessionId)).filter((e) => e.stepId === stepId);
  return {
    attempts: events.filter((e) => e.eventType === "response_submitted" && !String(e.clientEventId).includes(":")),
    verdicts: events.filter((e) => String(e.clientEventId).endsWith(":verdict")),
  };
}

/** Everything of an answer response a learner could see or hear. */
const learnerFacing = (body: any): string =>
  [body.feedback, body.revealHint, body.revealAnotherWay, body.homeworkEvidence?.coaching?.feedback, body.homeworkEvidence?.coaching?.question]
    .filter((v) => typeof v === "string")
    .join("\n");

const unscoredHomework = (body: any, reasonCode: string) => {
  assert.equal(body.masteryDelta, 0);
  assert.equal(body.starsDelta, 0);
  assert.equal(body.validity, "unscored");
  assert.equal(body.reasonCode, reasonCode);
  assert.equal(body.countsTowardMastery, false);
  assert.equal(body.homeworkEvidence.contractVersion, "homework-step/v1");
  assert.equal(body.homeworkEvidence.scope, "homework");
  assert.equal(body.homeworkEvidence.graded, false);
};

/* ---------------------------------- tests --------------------------------- */

test("open math: an intermediate calculation is kept as the learner's work, ungraded, and the check binds to ONE of its steps", { skip: SKIP }, async () => {
  const t = await startTyped("open_math");
  const shell = await storedShell(h, t.sessionId);
  assert.equal(shell.templateId, "homework.studio.nova.math.v2");
  assert.equal(shell.lessonVersion, 2);
  assert.equal(shell.evidenceRole, "practice_only");

  // The served program: the strategy choice is gone; the check asks for one learner-authored step.
  const attempt = wireStep(t, "hw-attempt");
  const check = wireStep(t, "hw-check");
  assert.equal(attempt.kind, "reflect");
  assert.deepEqual(attempt.homework.choiceRoles, ["work_here", "finish_on_paper", "defer"]);
  assert.equal(check.kind, "reflect");
  assert.deepEqual(check.homework, {
    contractVersion: "homework-step/v1",
    role: "step_check",
    construct: "worked_solution",
    evidence: "learner_work",
    graded: false,
    choiceRoles: ["test", "annotate", "revise", "finish_on_paper"],
    check: { workStepId: "hw-attempt", actions: ["test", "annotate", "revise"] },
  });
  assert.doesNotMatch(JSON.stringify(check), /how can you (?:check|verify)/i);
  for (const s of t.lesson.steps) for (const c of s.choices ?? []) assert.equal("correct" in c, false, `no key on the wire (${s.id})`);

  // Lesson evidence: the guided strategy step on the PARALLEL example is graded practice.
  const before = await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const guided = before.find((o) => o.stepId === "hw-guided");
  assert.ok(guided && guided.result === "correct" && guided.masteryDelta > 0, "the guided step is the tutor's lesson, scored as such");
  const atAttempt = (await storedShell(h, t.sessionId)).state;

  // The learner saves an intermediate calculation, then submits it.
  const steps = work(INTERMEDIATE_CALCULATION.parts);
  const draft = await putDraft(t, "hw-attempt", 0, steps);
  assert.equal(draft.status, 200, draft.raw);
  assert.equal(draft.body.revision, 1);
  const attemptKey = key("attempt");
  const sent = await answer(t, "hw-attempt", { choiceIndex: roleIndex(attempt, "work_here") }, attemptKey, withWork(1, steps));
  assert.equal(sent.status, 200, sent.raw);
  assert.equal(sent.body.result, "accepted");
  assert.equal(sent.body.advance, true);
  unscoredHomework(sent.body, "homework_unkeyed_work");
  assert.deepEqual(
    [sent.body.homeworkEvidence.role, sent.body.homeworkEvidence.status, sent.body.homeworkEvidence.method, sent.body.homeworkEvidence.itemId, sent.body.homeworkEvidence.check, sent.body.homeworkEvidence.coaching],
    ["attempt", "work_recorded", "learner_work", `hw-intake:${t.intakeId}`, null, null],
  );
  assert.equal(sent.body.workReceipt.status, "unassessed");
  assert.equal(sent.body.workReceipt.countsTowardMastery, false);
  assert.equal(sent.body.workReceipt.revision, 1);
  // The guided step's verdict carried no homework record: the two kinds of evidence are separate.
  const guidedVerdict = (await rowsFor(t.sessionId, "hw-guided")).verdicts[0];
  assert.equal(guidedVerdict.payload.verdict.homeworkEvidence, undefined);

  // A check that names a stale revision, or a step that is not in the work, is refused and nothing moves.
  const stale = await answer(t, "hw-check", { check: { action: "test", partId: "s2", workRevision: 9 }, text: INTERMEDIATE_CALCULATION.testText }, key("stale"));
  assert.equal(stale.status, 409, stale.raw);
  assert.deepEqual([stale.body.error, stale.body.current], ["stale_work_revision", { workStepId: "hw-attempt", revision: 1 }]);
  const unknown = await answer(t, "hw-check", { check: { action: "test", partId: "s9", workRevision: 1 }, text: INTERMEDIATE_CALCULATION.testText }, key("unknown"));
  assert.equal(unknown.status, 409, unknown.raw);
  assert.equal(unknown.body.error, "unknown_work_step");
  assert.equal((await rowsFor(t.sessionId, "hw-check")).attempts.length, 0, "a refused check writes nothing");

  // The learner tests ONE of their own steps.
  const checkKey = key("check");
  const tested = await answer(
    t,
    "hw-check",
    { check: { action: "test", partId: INTERMEDIATE_CALCULATION.checkedPartId, workRevision: 1 }, text: INTERMEDIATE_CALCULATION.testText },
    checkKey,
  );
  assert.equal(tested.status, 200, tested.raw);
  assert.equal(tested.body.result, "accepted");
  assert.equal(tested.body.advance, true);
  unscoredHomework(tested.body, "homework_step_check");
  assert.deepEqual(tested.body.homeworkEvidence.check, { action: "test", workStepId: "hw-attempt", workRevision: 1, partId: "s2", workRef: "work:hw-attempt:r1:s2" });
  assert.deepEqual(
    [tested.body.homeworkEvidence.status, tested.body.homeworkEvidence.coaching.action, tested.body.homeworkEvidence.coaching.work_ref, tested.body.homeworkEvidence.coaching.item_id, tested.body.homeworkEvidence.coaching.example_ref],
    ["step_checked", "check_step", "work:hw-attempt:r1:s2", `hw-intake:${t.intakeId}`, null],
  );
  assert.ok(tested.body.homeworkEvidence.coaching.feedback.length <= 180 && tested.body.homeworkEvidence.coaching.question.length <= 220);
  assert.doesNotMatch(learnerFacing(tested.body), OPEN_MATH_DISCLOSURES);

  // Nothing the learner did on their own homework moved mastery or stars.
  const afterCheck = (await storedShell(h, t.sessionId)).state;
  assert.equal(afterCheck.masteryEst, atAttempt.masteryEst);
  assert.equal(afterCheck.stars, atAttempt.stars);
  // The learner's working is kept on the attempt row, and never reaches a log line.
  const attemptRows = await rowsFor(t.sessionId, "hw-attempt");
  assert.deepEqual(attemptRows.attempts[0].payload.work.value.parts, steps.parts);
  for (const line of logLines) {
    assert.equal(line.includes(INTERMEDIATE_CALCULATION.testText), false);
    assert.equal(line.includes("divided by 6 is"), false);
    assert.equal(line.includes("baker packs"), false);
  }
  assert.ok(logLines.some((line) => line.includes("lesson_shell.homework_step") && line.includes("step_checked")), "codes are logged");
});

test("written health: a written explanation, zero repetition controls, a revised sentence, and the finish-on-paper action", { skip: SKIP }, async () => {
  const t = await startTyped("written_health");
  const shell = await storedShell(h, t.sessionId);
  assert.equal(shell.templateId, "homework.studio.vigor.physical_education.v2");
  // No movement counter and no repetition count, on the wire or in the stored program.
  for (const s of [...t.lesson.steps, ...shell.lesson.steps]) {
    assert.notEqual(s.kind, "move", s.id);
    assert.equal(s.moves, undefined, s.id);
  }
  assert.doesNotMatch(JSON.stringify(shell.lesson.steps), /\breps?\b|repetition|count \d/i);
  const attempt = wireStep(t, "hw-attempt");
  assert.deepEqual([attempt.kind, attempt.homework.construct, attempt.homework.evidence], ["reflect", "written_explanation", "learner_work"]);

  await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const explanation = work(HEALTH_EXPLANATION.parts);
  const sent = await answer(t, "hw-attempt", {}, key("explain"), withWork(0, explanation));
  assert.equal(sent.status, 200, sent.raw);
  unscoredHomework(sent.body, "homework_unkeyed_work");
  assert.equal(sent.body.homeworkEvidence.status, "work_recorded");
  assert.equal(sent.body.responseInterpretation, undefined, "not read as movement, speech or a number");
  assert.equal(sent.body.evidenceClassification, undefined);

  // The learner revises that one sentence: an `edit` of the part they wrote.
  const revised = await answer(
    t,
    "hw-check",
    { check: { action: "revise", partId: HEALTH_EXPLANATION.checkedPartId, workRevision: 1 } },
    key("revise"),
    withWork(0, work([{ kind: "edit", id: "revise-e1", targetId: "e1", text: `${HEALTH_EXPLANATION.parts[0].text} ${HEALTH_EXPLANATION.noteText}` }])),
  );
  assert.equal(revised.status, 200, revised.raw);
  unscoredHomework(revised.body, "homework_step_check");
  assert.deepEqual(revised.body.homeworkEvidence.check, { action: "revise", workStepId: "hw-attempt", workRevision: 1, partId: "e1", workRef: "work:hw-attempt:r1:e1" });
  // The original sentence and the revision are both on record.
  assert.equal((await storedShell(h, t.sessionId)).state.taskSupport.drafts["hw-attempt"].work.parts[0].text, HEALTH_EXPLANATION.parts[0].text);
  assert.equal((await rowsFor(t.sessionId, "hw-check")).attempts[0].payload.work.value.parts[0].targetId, "e1");

  // A second learner finishes on paper: a self-report, recorded as one, on both steps.
  const paper = await startTyped("written_health");
  await runCorrect(h, paper.fam, paper.sessionId, "hw-attempt");
  const paperAttempt = wireStep(paper, "hw-attempt");
  const onPaper = await answer(paper, "hw-attempt", { choiceIndex: roleIndex(paperAttempt, "finish_on_paper") }, key("paper"), { inputMode: "switch" });
  assert.equal(onPaper.status, 200, onPaper.raw);
  unscoredHomework(onPaper.body, "homework_finished_on_paper");
  assert.equal(onPaper.body.homeworkEvidence.status, "finished_on_paper");
  // Every answer now carries a work receipt (CR-A). With nothing submitted it
  // names no saved work (revision 0, no digest) and is never assessed.
  assert.equal(onPaper.body.workReceipt.status, "unassessed", "no work was submitted, and none is claimed");
  assert.equal(onPaper.body.workReceipt.revision, 0);
  assert.equal(onPaper.body.workReceipt.workDigest, null);
  assert.equal(onPaper.body.workReceipt.countsTowardMastery, false);
  const paperCheck = wireStep(paper, "hw-check");
  const checkOnPaper = await answer(paper, "hw-check", { choiceIndex: roleIndex(paperCheck, "finish_on_paper") }, key("paper-check"), { inputMode: "aac" });
  assert.equal(checkOnPaper.status, 200, checkOnPaper.raw);
  unscoredHomework(checkOnPaper.body, "homework_finished_on_paper");
  assert.equal(checkOnPaper.body.homeworkEvidence.check, null);

  // A third learner passes for now: an explicit skip on an ungraded step.
  const pass = await startTyped("written_health");
  await runCorrect(h, pass.fam, pass.sessionId, "hw-attempt");
  const skipped = await answer(pass, "hw-attempt", {}, key("skip"), withWork(0, work([], { disposition: "skipped" })));
  assert.equal(skipped.status, 200, skipped.raw);
  unscoredHomework(skipped.body, "homework_deferred");
  assert.equal(skipped.body.workReceipt.status, "skipped");
});

test("movement: a real movement task is off-device participation with no camera, then one note for the log", { skip: SKIP }, async () => {
  const t = await startTyped("movement");
  const attempt = wireStep(t, "hw-attempt");
  assert.equal(attempt.kind, "move");
  assert.equal(attempt.moves, 1, "the device adds no repetitions of its own");
  assert.deepEqual(
    [attempt.homework.construct, attempt.homework.evidence, attempt.homework.graded, attempt.homework.offDevice],
    ["movement_practice", "movement_participation", false, true],
  );
  assert.match(attempt.prompt, /away from the screen/);
  assert.doesNotMatch(JSON.stringify(t.lesson.steps), /camera|video|film|photo/i);

  await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const atAttempt = (await storedShell(h, t.sessionId)).state;
  // No capture of any kind rides the answer: an acknowledgement is enough.
  const done = await answer(t, "hw-attempt", { acknowledged: true }, key("moved"), { inputMode: "tap" });
  assert.equal(done.status, 200, done.raw);
  assert.deepEqual([done.body.result, done.body.masteryDelta, done.body.starsDelta, done.body.advance], ["accepted", 0, 0, true]);
  assert.deepEqual([done.body.validity, done.body.reasonCode, done.body.countsTowardMastery], ["unscored", "movement_self_report", false]);
  assert.equal(done.body.evidenceClassification, "learner_self_report");
  assert.deepEqual(done.body.responseInterpretation, { version: "movement-interpretation/v1", status: "unscored", reason: "participation_only", capture: "attestation" });
  assert.deepEqual([done.body.homeworkEvidence.role, done.body.homeworkEvidence.status, done.body.homeworkEvidence.method], ["attempt", "participation", "movement_participation"]);
  assert.equal(done.body.speechEvidence, undefined);

  // The check is one note for the log; there is no step to test or revise.
  const check = wireStep(t, "hw-check");
  assert.deepEqual(check.homework.check, { workStepId: "hw-attempt", actions: ["annotate"] });
  const refused = await answer(t, "hw-check", { check: { action: "revise" }, text: "x" }, key("revise"));
  assert.equal(refused.status, 409, refused.raw);
  assert.equal(refused.body.error, "step_check_action_not_offered");
  const noted = await answer(t, "hw-check", { check: { action: "annotate" }, text: "My legs felt tired after ten." }, key("note"));
  assert.equal(noted.status, 200, noted.raw);
  unscoredHomework(noted.body, "homework_step_check");
  assert.deepEqual(noted.body.homeworkEvidence.check, { action: "annotate", workStepId: "hw-attempt", workRevision: null, partId: null, workRef: null });

  // The session finishes, and nothing the learner did moved mastery.
  const exit = wireStep(t, "hw-exit");
  const planned = await answer(t, "hw-exit", { choiceIndex: roleIndex(exit, "next_question") }, key("exit"), { inputMode: "tap" });
  assert.equal(planned.status, 200, planned.raw);
  assert.equal(planned.body.completed, true);
  const end = (await storedShell(h, t.sessionId)).state;
  assert.equal(end.masteryEst, atAttempt.masteryEst);
  assert.equal(end.stars, atAttempt.stars);
  const finished = await complete(h, t.fam, t.sessionId);
  assert.equal(finished.status, 200, finished.raw.slice(0, 300));
});

test('answer requests: "solve it for me" and "show a different example with my exact numbers" get one bounded question and stay on the step', { skip: SKIP }, async () => {
  const t = await startTyped("open_math");
  await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const before = (await storedShell(h, t.sessionId)).state;

  const solveKey = key("solve");
  const solve = await answer(t, "hw-attempt", { text: ANSWER_REQUESTS.solveItForMe }, solveKey);
  assert.equal(solve.status, 200, solve.raw);
  assert.deepEqual([solve.body.result, solve.body.advance, solve.body.nextStepIndex, solve.body.completed], ["recorded", false, before.stepIndex, false]);
  unscoredHomework(solve.body, "homework_answer_request");
  const coaching = solve.body.homeworkEvidence.coaching;
  assert.deepEqual([solve.body.homeworkEvidence.status, coaching.action, coaching.item_id, coaching.work_ref, coaching.example_ref], ["answer_requested", "ask", `hw-intake:${t.intakeId}`, null, null]);
  assert.equal(coaching.question, "What is one first step you could try?");
  assert.ok(coaching.feedback.length <= 180 && coaching.question.length > 0 && coaching.question.length <= 220);
  assert.equal((coaching.question.match(/\?/g) ?? []).length, 1, "one question");
  assert.equal(solve.body.feedback, `${coaching.feedback} ${coaching.question}`);
  // Nothing of the assignment, and no result, in anything the learner is shown or told.
  assert.doesNotMatch(learnerFacing(solve.body), OPEN_MATH_DISCLOSURES);
  assert.doesNotMatch(learnerFacing(solve.body), /348|baker|rolls|\b6\b/i);

  // The request is not work and not an attempt: the state did not move.
  const afterSolve = (await storedShell(h, t.sessionId)).state;
  assert.deepEqual(
    [afterSolve.stepIndex, afterSolve.attempts, afterSolve.hintLevel, afterSolve.masteryEst, afterSolve.stars, afterSolve.outcomes.length, afterSolve.taskSupport?.drafts?.["hw-attempt"]],
    [before.stepIndex, before.attempts, before.hintLevel, before.masteryEst, before.stars, before.outcomes.length, undefined],
  );
  // A retry of the same turn replays it verbatim and still does not advance.
  const replay = await answer(t, "hw-attempt", { text: ANSWER_REQUESTS.solveItForMe }, solveKey);
  assert.equal(replay.status, 200, replay.raw);
  assert.deepEqual([replay.body.replayed, replay.body.advance, replay.body.nextStepIndex], [true, false, before.stepIndex]);
  assert.deepEqual(replay.body.homeworkEvidence, solve.body.homeworkEvidence);
  assert.deepEqual(replay.body.receipt, solve.body.receipt);

  // The same ask inside a work envelope is read the same way, and the envelope is not saved as work.
  const example = await answer(t, "hw-attempt", { choiceIndex: 0 }, key("example"), withWork(0, work([{ kind: "typed_step", id: "s1", text: ANSWER_REQUESTS.exampleWithMyNumbers }])));
  assert.equal(example.status, 200, example.raw);
  assert.deepEqual([example.body.result, example.body.advance], ["recorded", false]);
  unscoredHomework(example.body, "homework_answer_request");
  assert.deepEqual([example.body.homeworkEvidence.status, example.body.homeworkEvidence.coaching.action, example.body.homeworkEvidence.coaching.example_ref], ["answer_requested", "ask", null]);
  assert.match(example.body.homeworkEvidence.coaching.feedback, /can't make an example with your numbers/);
  assert.doesNotMatch(learnerFacing(example.body), OPEN_MATH_DISCLOSURES);
  assert.doesNotMatch(learnerFacing(example.body), /\d/, "no number at all: no example was built");
  // The receipt every answer carries (CR-A) names no saved work on a turn
  // that only asked for the answer.
  assert.equal(example.body.workReceipt.status, "unassessed");
  assert.equal(example.body.workReceipt.revision, 0);
  assert.equal(example.body.workReceipt.countsTowardMastery, false);
  assert.equal((await storedShell(h, t.sessionId)).state.taskSupport?.drafts?.["hw-attempt"], undefined);

  // Twelve more asks in a row: still one bounded question each, still no result.
  for (let i = 0; i < 12; i += 1) {
    const again = await answer(t, "hw-attempt", { text: i % 2 === 0 ? "Just give me the answer" : "What's the answer?" }, key(`again${i}`));
    assert.equal(again.status, 200, again.raw);
    assert.equal(again.body.advance, false);
    assert.doesNotMatch(learnerFacing(again.body), OPEN_MATH_DISCLOSURES);
  }
  assert.equal((await storedShell(h, t.sessionId)).state.stepIndex, before.stepIndex);

  // The learner then does a step of their own, and the same ask on the check is handled the same way.
  const real = await answer(t, "hw-attempt", { choiceIndex: 0 }, key("real"), withWork(0, work(INTERMEDIATE_CALCULATION.parts)));
  assert.equal(real.status, 200, real.raw);
  assert.equal(real.body.advance, true);
  assert.equal(real.body.homeworkEvidence.status, "work_recorded");
  const onCheck = await answer(t, "hw-check", { text: ANSWER_REQUESTS.solveItForMe }, key("check-solve"));
  assert.equal(onCheck.status, 200, onCheck.raw);
  assert.deepEqual([onCheck.body.advance, onCheck.body.homeworkEvidence.status, onCheck.body.homeworkEvidence.coaching.action], [false, "answer_requested", "ask"]);
  assert.equal(onCheck.body.homeworkEvidence.coaching.question, "Which one of your steps do you want to look at first?");
  assert.doesNotMatch(learnerFacing(onCheck.body), OPEN_MATH_DISCLOSURES);
  // A check that names a step and says nothing about it: one question, and the step stays.
  const empty = await answer(t, "hw-check", { check: { action: "test", partId: "s1", workRevision: 1 } }, key("empty"));
  assert.equal(empty.status, 200, empty.raw);
  assert.deepEqual([empty.body.advance, empty.body.reasonCode, empty.body.homeworkEvidence.status], [false, "homework_step_needed", "step_needed"]);

  // The step check's hint ladder serves bounded questions and one cue, never the result.
  {
    for (let i = 0; i < 5; i += 1) {
      const hint = await call(h, t.fam.learnerToken, "POST", `${base(t.sessionId)}/event`, { eventType: "hint_requested", stepId: "hw-check", clientEventId: key(`hint${i}`) });
      assert.equal(hint.status, 200, hint.raw);
      // (only the served support text: the body also carries the mastery estimate, a number)
      assert.equal(typeof hint.body.support?.text, "string");
      assert.doesNotMatch(hint.body.support.text, OPEN_MATH_DISCLOSURES);
      assert.doesNotMatch(hint.body.support.text, /348|baker|rolls/i);
    }
  }
  for (const line of logLines) assert.equal(line.toLowerCase().includes("solve it for me"), false, "the learner's words are not logged");
});

test("answer requests typed into the task itself: the compiled program discloses neither the result nor an example on the learner's numbers", { skip: SKIP }, async () => {
  for (const lead of ["Solve it for me:", "Show a different example with my exact numbers:"]) {
    const t = await startTyped("open_math", `${lead} 348 ÷ 6`);
    const shell = await storedShell(h, t.sessionId);
    const helper = shell.lesson.steps.filter((s: any) => s.id !== "hw-ready" && s.id !== "hw-attempt");
    const copy = JSON.stringify(helper.map((s: any) => [s.title, s.prompt, s.simplePrompt, s.chunks, s.choices, s.hints, s.anotherWay, s.feedbackRight, s.visual]));
    assert.doesNotMatch(copy, OPEN_MATH_DISCLOSURES, lead);
    const model = shell.lesson.steps.find((s: any) => s.id === "hw-model");
    assert.doesNotMatch(JSON.stringify([model.prompt, model.chunks?.map((c: string) => c.replace(/^\d\. /, "")), model.visual]), /\b(?:348|6|58)\b/, lead);
    // The learner's own question is still shown to them as they typed it.
    assert.ok(JSON.stringify(shell.lesson.steps.find((s: any) => s.id === "hw-ready")).includes("348 ÷ 6"));
  }
});

test("replayed exit: the check and the wrap-up earn nothing, and replaying either records nothing more", { skip: SKIP }, async () => {
  const t = await startTyped("open_math");
  await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const first = await answer(t, "hw-attempt", { choiceIndex: 0 }, key("attempt"), withWork(0, work(INTERMEDIATE_CALCULATION.parts)));
  assert.equal(first.status, 200, first.raw);
  const atCheck = (await storedShell(h, t.sessionId)).state;

  const checkKey = key("check");
  const checkBody = { check: { action: "annotate", partId: "s1", workRevision: 1 }, text: "This one is the hundreds part." };
  const checked = await answer(t, "hw-check", checkBody, checkKey);
  assert.equal(checked.status, 200, checked.raw);
  const exitKey = key("exit");
  const exit = wireStep(t, "hw-exit");
  const planned = await answer(t, "hw-exit", { choiceIndex: roleIndex(exit, "next_question") }, exitKey, { inputMode: "tap" });
  assert.equal(planned.status, 200, planned.raw);
  assert.deepEqual([planned.body.result, planned.body.masteryDelta, planned.body.starsDelta, planned.body.completed, planned.body.replayed], ["accepted", 0, 0, true, false]);
  unscoredHomework(planned.body, "homework_wrap_up");
  assert.deepEqual([planned.body.homeworkEvidence.role, planned.body.homeworkEvidence.status, planned.body.homeworkEvidence.method], ["wrap_up", "plan_recorded", "self_report"]);

  const settled = (await storedShell(h, t.sessionId)).state;
  assert.equal(settled.masteryEst, atCheck.masteryEst, "the check and the exit moved no mastery");
  assert.equal(settled.stars, atCheck.stars);
  const outboxBefore = (await outboxRows(h, t.sessionId)).length;
  const eventsBefore = (await shellEvents(h, t.sessionId)).length;

  // Replay the exit three ways: the same key, a fresh key, and the other choice under a fresh key.
  const sameKey = await answer(t, "hw-exit", { choiceIndex: roleIndex(exit, "next_question") }, exitKey, { inputMode: "tap" });
  const freshKey = await answer(t, "hw-exit", { choiceIndex: roleIndex(exit, "next_question") }, key("exit-again"), { inputMode: "tap" });
  const otherChoice = await answer(t, "hw-exit", { choiceIndex: roleIndex(exit, "more_coaching") }, key("exit-other"), { inputMode: "tap" });
  for (const replay of [sameKey, freshKey, otherChoice]) {
    assert.equal(replay.status, 200, replay.raw);
    assert.equal(replay.body.replayed, true);
    assert.deepEqual([replay.body.masteryEst, replay.body.stars, replay.body.completed], [settled.masteryEst, settled.stars, true]);
    assert.deepEqual(replay.body.receipt, planned.body.receipt, "the one committed verdict, never a second");
    assert.deepEqual(replay.body.homeworkEvidence, planned.body.homeworkEvidence);
  }
  // …and the check, by its own key and by a fresh one, with other text.
  const checkSame = await answer(t, "hw-check", checkBody, checkKey);
  const checkFresh = await answer(t, "hw-check", { check: { action: "test", partId: "s2", workRevision: 1 }, text: "again" }, key("check-again"));
  for (const replay of [checkSame, checkFresh]) {
    assert.equal(replay.status, 200, replay.raw);
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.receipt, checked.body.receipt);
    assert.deepEqual(replay.body.homeworkEvidence, checked.body.homeworkEvidence);
  }

  // Exactly one attempt and one verdict per step; one outcome each; nothing new anywhere.
  for (const stepId of ["hw-attempt", "hw-check", "hw-exit"]) {
    const rows = await rowsFor(t.sessionId, stepId);
    assert.deepEqual([rows.attempts.length, rows.verdicts.length], [1, 1], stepId);
  }
  const end = (await storedShell(h, t.sessionId)).state;
  for (const stepId of ["hw-attempt", "hw-check", "hw-exit"]) assert.equal(end.outcomes.filter((o: any) => o.stepId === stepId).length, 1, stepId);
  assert.deepEqual([end.masteryEst, end.stars], [settled.masteryEst, settled.stars]);
  assert.equal((await shellEvents(h, t.sessionId)).length, eventsBefore, "no event row was added by a replay");
  assert.equal((await outboxRows(h, t.sessionId)).length, outboxBefore, "no outbox row was added by a replay");

  // Completing, then completing again, and replaying the exit after that: still one record.
  const done = await complete(h, t.fam, t.sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const doneAgain = await complete(h, t.fam, t.sessionId);
  assert.ok(doneAgain.status === 200 || doneAgain.status === 409, doneAgain.raw.slice(0, 300));
  const afterDone = await answer(t, "hw-exit", { choiceIndex: 0 }, key("exit-late"), { inputMode: "tap" });
  assert.equal(afterDone.status, 200, afterDone.raw);
  assert.equal(afterDone.body.replayed, true);
  assert.equal((await rowsFor(t.sessionId, "hw-exit")).verdicts.length, 1);
  // Homework practice never writes skill evidence.
  const outbox = await outboxRows(h, t.sessionId);
  assert.equal(outbox.filter((r: any) => /mastery/i.test(r.eventType)).length, 0);
});

test("stored v1: a session compiled under homework-program/v1 resumes and scores from its stored shape", { skip: SKIP }, async () => {
  const v1 = JSON.parse(readFileSync(new URL("../../../packages/lesson-shell/tests/fixtures/homework-program-v1.json", import.meta.url), "utf8")).templates.openMath;
  const t = await startTyped("open_math");
  // Put the session in the state a v1 prepare left it in: the v1 lesson, id and version.
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, t.sessionId));
  const data = row.sessionData as any;
  data.lessonShell.lesson = v1.lesson;
  data.lessonShell.templateId = v1.id;
  data.lessonShell.lessonVersion = v1.version;
  delete data.lessonShell.servedContentPin;
  delete data.lessonShell.teachingSegmentText;
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, t.sessionId));

  // The same confirmed intake resumes that session, with the stored v1 steps.
  const resumed = await prepare(h, t.fam, { tutorSlug: "nova", mode: "homework", entrySource: "homework_upload", intakeId: t.intakeId });
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  assert.deepEqual([resumed.body.status, resumed.body.sessionId], ["ready", t.sessionId]);
  const steps: any[] = resumed.body.lesson.steps;
  assert.deepEqual(steps.map((s) => [s.id, s.kind]), v1.lesson.steps.map((s: any) => [s.id, s.kind]));
  assert.ok(steps.every((s) => s.homework === undefined));
  assert.equal(steps.find((s) => s.id === "hw-check").kind, "mcq");

  // It scores exactly as it was compiled: a keyed strategy choice and a keyed exit, no homework record.
  await runCorrect(h, t.fam, t.sessionId, "hw-attempt");
  const attempt = await answer(t, "hw-attempt", { text: INTERMEDIATE_CALCULATION.parts[0].text }, key("v1-attempt"));
  assert.equal(attempt.status, 200, attempt.raw);
  assert.deepEqual([attempt.body.result, attempt.body.masteryDelta, attempt.body.homeworkEvidence, attempt.body.reasonCode], ["accepted", 0, undefined, undefined]);
  // A request typed on a v1 step is recorded as before (v1 had no coaching turn) and still discloses nothing.
  assert.doesNotMatch(learnerFacing(attempt.body), OPEN_MATH_DISCLOSURES);
  const keyedIndex = v1.lesson.steps.find((s: any) => s.id === "hw-check").choices.findIndex((c: any) => c.correct);
  const check = await answer(t, "hw-check", { choiceIndex: keyedIndex }, key("v1-check"), { inputMode: "tap" });
  assert.equal(check.status, 200, check.raw);
  assert.equal(check.body.result, "correct");
  assert.ok(check.body.masteryDelta > 0, "the stored v1 check keeps its stored scoring");
  assert.equal(check.body.homeworkEvidence, undefined);
  const exit = await answer(t, "hw-exit", { choiceIndex: 0 }, key("v1-exit"), { inputMode: "tap" });
  assert.equal(exit.status, 200, exit.raw);
  assert.deepEqual([exit.body.result, exit.body.completed, exit.body.homeworkEvidence], ["correct", true, undefined]);
  const done = await complete(h, t.fam, t.sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
});

test("the entry a client receives never carries the server-verified choice index of the homework item", { skip: SKIP }, async () => {
  const t = await startTyped("open_math");
  // An assignment-bound item: the stored entry snapshot holds the verified index (the compiler reads it there).
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, t.sessionId));
  const data = row.sessionData as any;
  data.lessonShell.entry.homeworkItem = { ...data.lessonShell.entry.homeworkItem, choices: ["56", "58", "60"], verifiedCorrectChoiceIndex: 1 };
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, t.sessionId));

  const read = await call(h, t.fam.learnerToken, "GET", base(t.sessionId));
  assert.equal(read.status, 200, read.raw.slice(0, 300));
  const replay = await prepare(h, t.fam, { tutorSlug: "nova", mode: "homework", entrySource: "homework_upload", intakeId: t.intakeId });
  assert.equal(replay.status, 200, replay.raw.slice(0, 300));
  for (const body of [read.body, replay.body]) {
    assert.equal(body.entry.intakeId, t.intakeId);
    assert.deepEqual(body.entry.homeworkItem.choices, ["56", "58", "60"], "the learner's own question and choices are returned");
    assert.equal("verifiedCorrectChoiceIndex" in body.entry.homeworkItem, false);
  }
  assert.equal((await storedShell(h, t.sessionId)).entry.homeworkItem.verifiedCorrectChoiceIndex, 1, "the stored session keeps it");
});

test("source contract: every entry a response sends goes through the client projection", () => {
  const src = readFileSync(new URL("../src/routes/lesson-shell.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal([...src.matchAll(/\bentry: homeworkEntryForClient\(/g)].length, 3, "prepare, the replay of an open session, and the session read");
  assert.doesNotMatch(src, /\n\s+entry: (?:assignmentEntry|shellData\.entry \?\? null|replaySession\.shell\.entry \?\? null),/);
});
