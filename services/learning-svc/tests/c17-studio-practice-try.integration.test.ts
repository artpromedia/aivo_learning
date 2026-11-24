/**
 * C17 with C16, end to end: an `aivo.studio-response.v1` response sent on
 * the independent try of a practice-only studio lesson (studio-practice/v1),
 * through the real prepare, draft and answer routes over migrated Postgres.
 * DB-gated like every learning-svc route suite (skips without DATABASE_URL,
 * REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * The try carries no studio task (a practice step never carries another
 * response contract), so a studio response names it by its step id and
 * version 1. The response is mapped onto the learner-work/v1 envelope by the
 * same adapter as on a generated studio task, and the envelope is read by
 * the practice turn's own reader. What this suite shows:
 *   - a studio response is read as the learner's own work, handed back, and
 *     stays practice: unscored, no mastery, receipt `unassessed`;
 *   - the practice turn's rules win on its step: the starter sent back, or
 *     strokes with nothing else, hold the learner on the try (a generated
 *     sketch task lets strokes-only work move on); an observation that was
 *     declined holds too;
 *   - an observation is an adult's record on both request shapes. From a
 *     learner token a studio `observe` response is refused with
 *     `adult_observer_required` (the studio path's code, on every step), and
 *     an envelope that records one is refused with
 *     `practice_observation_requires_adult` (the practice turn's code),
 *     whether it uses the observation surface or the `observation` part.
 *     Each is a 403, saves nothing and records no attempt.
 *
 * Synthetic identities and synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  STUDIO_PRACTICE_MANIFEST,
  STUDIO_PRACTICE_TURN_CUES,
  STUDIO_PRACTICE_TURN_STARTER,
  STUDIO_RESPONSE_CONTRACT,
  correctAnswerFor,
  learnerWorkReceiptSchema,
  learnerWorkToStudioResponse,
  studioDispositionOf,
  studioPracticeTemplateId,
  type Step,
  type StudioPracticeEntry,
  type StudioResponse,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { approveRevision, bootHarness, call, outboxRows, seedFamily, shellEvents, storedShell, type CallResult, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const TRY = "sp-try";
const FLAGS = ["AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", "AIVO_LESSON_SCRIPT_MODE", "AIVO_FEATURE_GENERATED_LESSONS"] as const;

let h: Harness;
let restoreLogger: () => void = () => {};
const savedEnv: Record<string, string | undefined> = {};
const realFetch = globalThis.fetch;
const logLines: string[] = [];

/** Text sent in this suite. None of it may reach a log line or the outbox. */
const SECRET = { own: "I tried it by counting on from the narwhal seven.", note: "Needed one ocelot reminder to start." };

const NOVA = STUDIO_PRACTICE_MANIFEST.find((entry) => entry.tutor === "nova" && !entry.pinnedStudio)!;
const gradeFor = (entry: StudioPracticeEntry) => (entry.gradeBand === "PRE_K" ? "K" : entry.gradeBand);

before(async () => {
  if (SKIP) return;
  for (const flag of FLAGS) savedEnv[flag] = process.env[flag];
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "true";
  h = await bootHarness();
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
  for (const flag of FLAGS) {
    if (savedEnv[flag] === undefined) delete process.env[flag];
    else process.env[flag] = savedEnv[flag];
  }
  if (SKIP) return;
  restoreLogger();
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
const key = (label: string) => `c17p-${label}-${randomUUID().slice(0, 8)}`;

/** A practice-only studio lesson, opened the way a learner reaches it, with the cursor on the independent try. */
async function atTheTry(label: string): Promise<{ fam: Family; sessionId: string; step: Step }> {
  const fam = await seedFamily(h, { grade: gradeFor(NOVA), label });
  await approveRevision(h, fam);
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: NOVA.tutor, mode: "lesson", objectiveGraphSkillId: NOVA.skillId });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  const opened = await storedShell(h, sessionId);
  assert.equal(opened.templateId, studioPracticeTemplateId(NOVA));
  assert.equal(opened.evidenceRole, "practice_only");
  for (let guard = 0; guard < 20; guard++) {
    const shell = await storedShell(h, sessionId);
    const step = shell.lesson.steps[shell.state.stepIndex] as Step;
    if (step.id === TRY) {
      // The try is a practice turn and carries no studio task.
      assert.equal(step.practiceTurn?.role, "independent_try");
      assert.equal(step.studioTask, undefined);
      return { fam, sessionId, step };
    }
    const r = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: key(step.id) });
    assert.equal(r.status, 200, `${step.id}: ${r.raw.slice(0, 300)}`);
  }
  assert.fail("never reached the independent try");
}

/** A studio response for the try: named by its step id, version 1. */
const studio = (response: StudioResponse, over: Record<string, unknown> = {}) => ({ contract: STUDIO_RESPONSE_CONTRACT, taskId: TRY, version: 1, response, ...over });

const review = (token: string, sessionId: string, response: StudioResponse, baseRevision = 0, attemptKey = key("review")) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, { stepId: TRY, response: {}, hintsUsed: 0, inputMode: "tap", clientEventId: attemptKey, studio: studio(response, { baseRevision }) });

const saveDraft = (token: string, sessionId: string, baseRevision: number, response: StudioResponse) =>
  call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: TRY, binding: { planVersion: 0 }, baseRevision, studio: studio(response) });

const envelope = (token: string, sessionId: string, parts: unknown[], attemptKey = key("envelope")) =>
  call(h, token, "POST", `${base(sessionId)}/answer`, {
    stepId: TRY, response: { acknowledged: true }, hintsUsed: 0, clientEventId: attemptKey,
    work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", parts } },
  });

/** Everything a practice verdict must say, whatever was sent. */
function assertPractice(res: CallResult, where: string) {
  assert.equal(res.status, 200, `${where}: ${res.raw.slice(0, 400)}`);
  const body = res.body;
  assert.ok(body.result !== "correct" && body.result !== "incorrect", `${where}: a practice step returned a ${body.result} verdict`);
  assert.deepEqual([body.masteryDelta, body.starsDelta, body.validity, body.countsTowardMastery], [0, 0, "unscored", false], where);
  assert.match(body.reasonCode, /^practice_/, where);
  assert.equal(body.practiceTurn.evidence, "practice", where);
  assert.equal(body.practiceTurn.checked, false, where);
  const receipt = learnerWorkReceiptSchema.parse(body.workReceipt);
  assert.ok(["unassessed", "skipped", "supported"].includes(receipt.status), `${where}: receipt ${receipt.status}`);
  assert.equal(receipt.countsTowardMastery, false, where);
  assert.notEqual(studioDispositionOf(receipt), "independent", where);
  assert.notEqual(studioDispositionOf(receipt), "pending_review", where);
  // Nothing on a practice step is read against a criterion.
  assert.equal(receipt.evidence, undefined, where);
  assert.equal(body.workEvidence ?? null, null, where);
  return receipt;
}

async function nothingRecorded(sessionId: string, attemptKey: string, where: string) {
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.state.taskSupport?.drafts?.[TRY], undefined, `${where}: nothing was saved`);
  assert.equal(shell.lesson.steps[shell.state.stepIndex].id, TRY, `${where}: the learner is still on the try`);
  const events = await shellEvents(h, sessionId);
  assert.equal(events.filter((e) => e.clientEventId === attemptKey || e.clientEventId === `${attemptKey}:verdict`).length, 0, `${where}: no attempt was recorded`);
}

/* ---------------------------------- cases --------------------------------- */

test("a studio response on the practice try is read as the learner's own work, is handed back, and stays practice", { skip: SKIP }, async () => {
  const { fam, sessionId } = await atTheTry("c17p-work");
  const response: StudioResponse = { action: "compose", fields: { [STUDIO_PRACTICE_TURN_STARTER.id]: SECRET.own }, inputMode: "aac" };

  // Saved as a draft through the same store, then reviewed from that revision.
  const saved = await saveDraft(fam.learnerToken, sessionId, 0, response);
  assert.equal(saved.status, 200, saved.raw.slice(0, 300));
  assert.deepEqual([saved.body.revision, saved.body.receipt.status], [1, "draft"]);

  const attemptKey = key("own");
  const res = await review(fam.learnerToken, sessionId, response, 1, attemptKey);
  const receipt = assertPractice(res, "own work");
  assert.equal(res.body.practiceTurn.status, "work_received");
  assert.equal(res.body.practiceTurn.form, "explanation");
  assert.equal(res.body.practiceTurn.disposition, "practice");
  assert.deepEqual(res.body.practiceTurn.feedbackCue, STUDIO_PRACTICE_TURN_CUES.work_received);
  assert.equal(res.body.advance, true);
  assert.deepEqual([receipt.status, receipt.reasonCode, receipt.revision, receipt.inputMode], ["unassessed", "practice_work_received", 1, "aac"]);
  assert.equal(studioDispositionOf(receipt), "practice");
  // The learner's work is handed back, and it is the studio response that was sent.
  const returned = res.body.practiceTurn.returnedWork;
  assert.equal(returned.revision, 1);
  assert.deepEqual(learnerWorkToStudioResponse({ action: "compose", options: [] }, returned.value), response);
  // Practice only: the session row records no credit and no checked attempt for the step.
  const shell = await storedShell(h, sessionId);
  const outcome = shell.state.outcomes.find((o: any) => o.stepId === TRY);
  assert.deepEqual([outcome.masteryDelta, outcome.starsDelta], [0, 0]);
  assert.ok(outcome.result !== "correct" && outcome.result !== "incorrect");

  // A repeated request replays the one verdict.
  const again = await review(fam.learnerToken, sessionId, response, 1, attemptKey);
  assert.deepEqual([again.status, again.body.replayed, again.body.practiceTurn.status], [200, true, "work_received"]);
  assert.deepEqual(again.body.workReceipt, res.body.workReceipt);

  // A directed action (a mark) is the learner's work too.
  const second = await atTheTry("c17p-action");
  const action = await review(second.fam.learnerToken, second.sessionId, { action: "mark", selectedIds: ["piece-a", "piece-b"] });
  assertPractice(action, "a directed action");
  assert.deepEqual([action.body.practiceTurn.status, action.body.practiceTurn.form], ["work_received", "action"]);
});

test("the practice turn's rules win on its step: the starter sent back, and strokes with nothing else, hold the learner on the try", { skip: SKIP }, async () => {
  const { fam, sessionId } = await atTheTry("c17p-starter");
  const untouched = await review(fam.learnerToken, sessionId, { action: "compose", fields: { [STUDIO_PRACTICE_TURN_STARTER.id]: STUDIO_PRACTICE_TURN_STARTER.text }, inputMode: "typed" });
  assertPractice(untouched, "the starter sent back");
  assert.deepEqual([untouched.body.practiceTurn.status, untouched.body.advance, untouched.body.reasonCode], ["starter_unchanged", false, "practice_starter_unchanged"]);
  assert.equal(untouched.body.practiceTurn.returnedWork, null, "an unchanged starter is not kept as work");

  // On a generated sketch task strokes-only work is practice and moves on. Here the try's own rule holds: it is not work.
  const strokes = await review(fam.learnerToken, sessionId, { action: "sketch", strokeCount: 4000, placements: [], description: "  " });
  assertPractice(strokes, "strokes only");
  assert.deepEqual([strokes.body.practiceTurn.status, strokes.body.advance], ["starter_unchanged", false]);
  const shell = await storedShell(h, sessionId);
  assert.equal(shell.lesson.steps[shell.state.stepIndex].id, TRY);
  assert.equal(shell.state.attempts, 0, "neither was an attempt");

  // The learner can still add their own work and move on.
  const own = await review(fam.learnerToken, sessionId, { action: "sketch", strokeCount: 4000, placements: [], description: "A number line with a jump of three." });
  assertPractice(own, "own work after the holds");
  assert.deepEqual([own.body.practiceTurn.status, own.body.advance], ["work_received", true]);
});

test("an observation is an adult's record on both request shapes: refused from a learner token, supported practice at most from an adult", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atTheTry("c17p-observe");
  const observed: StudioResponse = { action: "observe", observerRole: "adult", status: "independent", note: SECRET.note };
  const observationSurface = step.practiceTurn!.work!.observation.surfaceId;

  // 1. The studio path, from the learner's own token: refused before anything is read, on the review and on the draft.
  const studioKey = key("studio-forged");
  const studioForged = await review(fam.learnerToken, sessionId, observed, 0, studioKey);
  assert.deepEqual([studioForged.status, studioForged.body.error, studioForged.body.retryable], [403, "adult_observer_required", false]);
  await nothingRecorded(sessionId, studioKey, "studio observe from a learner");
  const studioDraft = await saveDraft(fam.learnerToken, sessionId, 0, observed);
  assert.deepEqual([studioDraft.status, studioDraft.body.error], [403, "adult_observer_required"]);

  // 2. The envelope path, from the learner's own token, in both forms an envelope can record an observation.
  const forms: Array<[string, unknown[]]> = [
    ["a selection on the observation surface", [{ kind: "selection", id: "seen", surfaceId: observationSurface, ids: ["independent"] }]],
    ["an observation part", [{ kind: "observation", id: "observation", observerRole: "adult", status: "independent" }]],
  ];
  for (const [where, parts] of forms) {
    const attemptKey = key("envelope-forged");
    const forged = await envelope(fam.learnerToken, sessionId, parts, attemptKey);
    assert.deepEqual([forged.status, forged.body.error, forged.body.retryable], [403, "practice_observation_requires_adult", false], where);
    await nothingRecorded(sessionId, attemptKey, where);
    const draft = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { stepId: TRY, binding: { planVersion: 0 }, baseRevision: 0, work: { contractVersion: "learner-work/v1", parts } });
    assert.deepEqual([draft.status, draft.body.error], [403, "practice_observation_requires_adult"], where);
  }
  await nothingRecorded(sessionId, "none", "after every refused request");

  // 3. An adult declines: nothing closes and nothing is a miss (the practice turn holds; a generated observe task moves on).
  const declined = await review(fam.parentToken, sessionId, { action: "observe", observerRole: "adult", status: "declined", note: SECRET.note });
  assertPractice(declined, "a declined observation");
  assert.deepEqual([declined.body.practiceTurn.status, declined.body.advance], ["observation_declined", false]);

  // 4. An adult records what they saw: an observation, supported practice at most, whatever level was chosen.
  const res = await review(fam.parentToken, sessionId, observed);
  const receipt = assertPractice(res, "an adult's observation");
  assert.deepEqual([res.body.practiceTurn.status, res.body.practiceTurn.disposition, res.body.practiceTurn.observation, res.body.advance], ["observed", "observed", "independent", true]);
  assert.deepEqual([receipt.status, receipt.reasonCode, receipt.assistance, receipt.countsTowardMastery], ["supported", "practice_adult_observation", "observation", false]);
  assert.equal(studioDispositionOf(receipt), "observed");

  // The observer's note is free text: in the kept work, and nowhere it could be read by someone else.
  const logs = logLines.join("\n");
  const outbox = JSON.stringify(await outboxRows(h, sessionId));
  assert.ok(logs.includes("lesson_shell.studio_practice_turn"), "the practice turn logged, so the scan is not vacuous");
  for (const word of ["narwhal", "ocelot"]) {
    assert.ok(!logs.includes(word), `log lines hold no free text (${word})`);
    assert.ok(!outbox.includes(word), `the outbox holds no free text (${word})`);
  }
});

test("a studio response for another task id, and one on a practice step that is not the try, are refused", { skip: SKIP }, async () => {
  const { fam, sessionId } = await atTheTry("c17p-stale");
  const response: StudioResponse = { action: "compose", fields: { [STUDIO_PRACTICE_TURN_STARTER.id]: "I tried it by drawing." }, inputMode: "typed" };
  const wrongTask = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: TRY, response: {}, clientEventId: key("stale"), studio: studio(response, { taskId: "sp-other", baseRevision: 0 }) });
  assert.deepEqual([wrongTask.status, wrongTask.body.error], [409, "stale_studio_task"]);
  assert.deepEqual(wrongTask.body.current, { taskId: TRY, version: 1 });
  const wrongVersion = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: TRY, response: {}, clientEventId: key("stale"), studio: studio(response, { version: 2, baseRevision: 0 }) });
  assert.deepEqual([wrongVersion.status, wrongVersion.body.error], [409, "stale_studio_task"]);

  // Move past the try; the self-rating after it takes no studio response.
  const moved = await review(fam.learnerToken, sessionId, response);
  assert.equal(moved.body.advance, true, moved.raw.slice(0, 300));
  const shell = await storedShell(h, sessionId);
  const next = shell.lesson.steps[shell.state.stepIndex] as Step;
  assert.equal(next.practiceTurn?.role, "self_rating");
  const notATry = await call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: next.id, response: {}, clientEventId: key("rating"), studio: { contract: STUDIO_RESPONSE_CONTRACT, taskId: next.id, version: 1, baseRevision: 0, response: { action: "mark", selectedIds: ["a"] } } });
  assert.deepEqual([notATry.status, notATry.body.error], [409, "not_a_studio_step"]);
});
