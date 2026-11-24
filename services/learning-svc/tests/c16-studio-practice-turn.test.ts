/**
 * C16 (studio-practice-turn/v1): the runtime's side of a studio practice
 * step, without a database: what `resolveStudioPracticeTurn` returns for the
 * answer route to commit, the draft gate, and the replay helper.
 *
 * The routes themselves are driven against Postgres in
 * c16-studio-practice-turn-routes.test.ts. Pure: no DB, no app boot.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_PRACTICE_MANIFEST,
  STUDIO_PRACTICE_TURN_CUES,
  classifyLearnerWork,
  compileStudioPracticeTemplate,
  initShellState,
  learnerWorkSchema,
  type LearnerWork,
  type LearnerWorkVerdictFacts,
  type LessonShellState,
  type Step,
  type TaskDraftRecord,
} from "@aivo/lesson-shell";
import type { WorkCommit } from "../src/services/learner-work.js";
import { practiceTurnWithReturnedWork, resolveStudioPracticeTurn, studioPracticeDraftGate } from "../src/services/studio-practice-turn.js";

const template = compileStudioPracticeTemplate(STUDIO_PRACTICE_MANIFEST[0]!);
const stepOf = (id: string): Step => template.lesson.steps.find((step) => step.id === id)!;
const TRY = stepOf("sp-try");
const turnWork = TRY.practiceTurn!.work!;

const envelope = (parts: unknown[], over: Record<string, unknown> = {}): LearnerWork => learnerWorkSchema.parse({ contractVersion: "learner-work/v1", parts, ...over });
const typed = (id: string, text: string) => ({ kind: "typed_step", id, text });
const pick = (surfaceId: string, ids: string[]) => ({ kind: "selection", id: "pick", surfaceId, ids });

/** What `resolveWorkSubmission` hands the route for an attempt that carries (or settles) `work`. */
function commitOf(work: LearnerWork, revision = 1, submittedWithAttempt = true): WorkCommit {
  const record: TaskDraftRecord = {
    itemKey: null, itemVersion: null, planVersion: 0, revision, stage: null, draft: {}, savedAt: "2026-11-24T12:00:00.000Z",
    work, workDigest: "sha256:synthetic", submission: { attemptKey: "attempt-1", revision, workDigest: "sha256:synthetic", at: "2026-11-24T12:00:00.000Z" },
  } as TaskDraftRecord;
  return {
    record,
    attemptWork: {
      contractVersion: "learner-work/v1", revision, workDigest: "sha256:synthetic", stimulusDigest: null,
      binding: { itemKey: null, itemVersion: null, planVersion: 0 }, disposition: work.disposition, revisedFrom: null,
      ...(submittedWithAttempt ? { value: work } : {}),
    },
  };
}

const receiptOf = (turn: NonNullable<ReturnType<typeof resolveStudioPracticeTurn>>, disposition: "response" | "skipped" = "response") => {
  assert.equal(turn.kind, "recorded");
  if (turn.kind !== "recorded") throw new Error("unreachable");
  // The route lays these facts over a session's own; here the session claims the most it could.
  const claimed: Omit<LearnerWorkVerdictFacts, "disposition"> = {
    result: "correct", masteryDelta: 12, practice: "independent", validity: "valid", reasonCode: null, countsTowardMastery: true,
    hintsUsed: 0, priorAttempts: 0, answerExposed: false, practiceOnly: false,
  };
  return classifyLearnerWork({ ...claimed, ...turn.receiptFacts, disposition: turn.receiptFacts.skipReason ? "skipped" : disposition });
};

test("a step that is not a practice turn is left alone", () => {
  const plain = { ...TRY, practiceTurn: undefined } as Step;
  assert.equal(resolveStudioPracticeTurn({ step: plain, submitted: envelope([typed("why", "my own words")]), commit: null, submittedBy: "learner" }), null);
  assert.equal(resolveStudioPracticeTurn({ step: stepOf("sp-model"), submitted: null, commit: null, submittedBy: "learner" }), null);
  assert.equal(studioPracticeDraftGate(plain, envelope([pick(turnWork.observation.surfaceId, ["independent"])]), "learner"), null);
});

test("the learner's own work: unscored practice, the work handed back in the response and named (not held) in the stored verdict", () => {
  const work = envelope([typed("why", "I counted the rows.")], { responseMode: "aac" });
  const commit = commitOf(work);
  const turn = resolveStudioPracticeTurn({ step: TRY, submitted: work, commit, submittedBy: "learner" });
  assert.equal(turn?.kind, "recorded");
  if (turn?.kind !== "recorded") return;
  assert.equal(turn.stay, false);
  assert.equal(turn.reading.status, "work_received");
  assert.deepEqual(turn.verdict.validity, "unscored");
  assert.equal(turn.verdict.reasonCode, "practice_work_received");
  assert.equal(turn.verdict.countsTowardMastery, false);
  assert.equal(turn.verdict.feedback, STUDIO_PRACTICE_TURN_CUES.work_received.text, "the one cue is what a client that reads only `feedback` shows");
  assert.deepEqual(turn.verdict.practiceTurn.feedbackCue, STUDIO_PRACTICE_TURN_CUES.work_received);
  // Stored: revision and digest. Returned: the same, with the work.
  assert.deepEqual(turn.verdict.practiceTurn.returnedWork, { revision: 1, workDigest: "sha256:synthetic" });
  assert.deepEqual(turn.returned.returnedWork, { revision: 1, workDigest: "sha256:synthetic", value: work });
  assert.doesNotMatch(JSON.stringify(turn.verdict), /I counted the rows/);
  assert.doesNotMatch(JSON.stringify(turn.log), /I counted the rows|sha256/);
  assert.deepEqual(turn.log, { role: "independent_try", status: "work_received", form: "explanation", observation: null, ownParts: 1, partKinds: { typed_step: 1 } });
  // Whatever the session's own facts claim, the receipt is unassessed and uncounted.
  assert.deepEqual(receiptOf(turn), { status: "unassessed", countsTowardMastery: false, reasonCode: "practice_work_received" });
});

test("the unchanged starter, and an observation that saw nothing, hold the learner on the step with no work kept", () => {
  for (const [work, by, status] of [
    [envelope(turnWork.starter.parts), "learner", "starter_unchanged"],
    [envelope([]), "learner", "starter_unchanged"],
    [envelope([pick(turnWork.observation.surfaceId, ["not_observed"])]), "adult", "not_observed"],
    [envelope([pick(turnWork.observation.surfaceId, ["declined"])]), "adult", "observation_declined"],
  ] as const) {
    const turn = resolveStudioPracticeTurn({ step: TRY, submitted: work, commit: commitOf(work), submittedBy: by });
    assert.equal(turn?.kind, "recorded", status);
    if (turn?.kind !== "recorded") continue;
    assert.equal(turn.stay, true, status);
    assert.equal(turn.reading.status, status);
    assert.equal(turn.verdict.practiceTurn.returnedWork, null, status);
    assert.equal(turn.returned.returnedWork, null, status);
    assert.equal(turn.verdict.feedback, STUDIO_PRACTICE_TURN_CUES[status].text, status);
    assert.equal(receiptOf(turn).status, "unassessed", status);
    assert.equal(receiptOf(turn).countsTowardMastery, false, status);
  }
});

test("the ways out, an adult's observation, and an older client's acknowledgement", () => {
  const offscreen = envelope([pick(turnWork.actions.surfaceId, ["practiced_offscreen"])]);
  const paper = resolveStudioPracticeTurn({ step: TRY, submitted: offscreen, commit: commitOf(offscreen), submittedBy: "learner" })!;
  assert.deepEqual(receiptOf(paper), { status: "unassessed", countsTowardMastery: false, reasonCode: "practice_offscreen_self_report" });
  assert.equal(paper.kind === "recorded" && paper.returned.returnedWork, null, "a say-so is not handed back as work");

  const skipped = envelope([], { disposition: "skipped" });
  const pass = resolveStudioPracticeTurn({ step: TRY, submitted: skipped, commit: commitOf(skipped), submittedBy: "learner" })!;
  assert.deepEqual(receiptOf(pass, "skipped"), { status: "skipped", countsTowardMastery: false, reasonCode: "practice_deferred" });

  const seen = envelope([pick(turnWork.observation.surfaceId, ["independent"])]);
  const observed = resolveStudioPracticeTurn({ step: TRY, submitted: seen, commit: commitOf(seen), submittedBy: "adult" })!;
  assert.deepEqual(receiptOf(observed), { status: "supported", countsTowardMastery: false, reasonCode: "practice_adult_observation" }, "an observation of an independent try is supported at most");
  assert.equal(observed.kind === "recorded" && observed.verdict.practiceTurn.disposition, "observed");

  // The learner's own token cannot record what an adult saw.
  const forged = resolveStudioPracticeTurn({ step: TRY, submitted: seen, commit: commitOf(seen), submittedBy: "learner" })!;
  assert.deepEqual(forged, { kind: "refused", status: 403, body: { error: "practice_observation_requires_adult", retryable: false, stepId: "sp-try" } });
  assert.deepEqual(studioPracticeDraftGate(TRY, seen, "learner"), { status: 403, body: { error: "practice_observation_requires_adult", retryable: false, stepId: "sp-try" } });
  assert.equal(studioPracticeDraftGate(TRY, seen, "adult"), null);
  assert.equal(studioPracticeDraftGate(TRY, envelope([typed("why", "mine")]), "learner"), null);

  // No envelope: an acknowledgement. With nothing saved it closes participation; with saved work it settles that work.
  const ack = resolveStudioPracticeTurn({ step: TRY, submitted: null, commit: null, submittedBy: "learner" })!;
  assert.deepEqual(receiptOf(ack), { status: "unassessed", countsTowardMastery: false, reasonCode: "practice_acknowledged" });
  const saved = envelope([typed("why", "saved earlier")]);
  const settled = resolveStudioPracticeTurn({ step: TRY, submitted: null, commit: commitOf(saved, 3, false), submittedBy: "learner" })!;
  assert.equal(settled.kind === "recorded" && settled.reading.status, "work_received");
  assert.deepEqual(settled.kind === "recorded" && settled.returned.returnedWork, { revision: 3, workDigest: "sha256:synthetic", value: saved });
});

test("a self-rating and the closing preference are the learner's word, whatever is sent with them", () => {
  const loud = envelope([typed("why", "It worked, I am sure."), pick(turnWork.observation.surfaceId, ["independent"])]);
  for (const [id, status, reason] of [["sp-together", "self_rating_recorded", "practice_self_rating"], ["sp-show", "self_rating_recorded", "practice_self_rating"], ["sp-reflect", "preference_recorded", "practice_exit_preference"]] as const) {
    for (const by of ["learner", "adult"] as const) {
      const turn = resolveStudioPracticeTurn({ step: stepOf(id), submitted: loud, commit: commitOf(loud), submittedBy: by })!;
      assert.equal(turn.kind, "recorded", id);
      if (turn.kind !== "recorded") continue;
      assert.equal(turn.stay, false, id);
      assert.equal(turn.reading.status, status, id);
      assert.equal(turn.verdict.feedback, undefined, `${id}: the step keeps its own feedback line`);
      assert.equal(turn.verdict.practiceTurn.feedbackCue, null, id);
      assert.equal(turn.verdict.practiceTurn.returnedWork, null, id);
      assert.equal(turn.verdict.practiceTurn.checked, false, id);
      assert.deepEqual(receiptOf(turn), { status: "unassessed", countsTowardMastery: false, reasonCode: reason }, id);
    }
  }
});

test("a replayed verdict gets its work back from the attempt that submitted it, or from the saved record that attempt settled", () => {
  const work = envelope([typed("why", "I counted the rows.")]);
  const turn = resolveStudioPracticeTurn({ step: TRY, submitted: work, commit: commitOf(work), submittedBy: "learner" });
  assert.equal(turn?.kind, "recorded");
  if (turn?.kind !== "recorded") return;
  const stored = turn.verdict.practiceTurn;
  const state = initShellState({ now: new Date("2026-11-24T12:00:00Z"), mode: "lesson", masteryStart: 40 });
  const withRecord = (record: TaskDraftRecord): LessonShellState => ({ ...state, taskSupport: { drafts: { "sp-try": record }, assistance: {} } }) as unknown as LessonShellState;

  // From the attempt row.
  assert.deepEqual(practiceTurnWithReturnedWork(stored, { attemptPayload: { work: { value: work } }, state, stepId: "sp-try", attemptKey: "attempt-1" }), turn.returned);
  // From the saved record, while it is still the one this attempt settled.
  const record = commitOf(work).record;
  assert.deepEqual(practiceTurnWithReturnedWork(stored, { attemptPayload: { work: {} }, state: withRecord(record), stepId: "sp-try", attemptKey: "attempt-1" }), turn.returned);
  // Never from a record another attempt settled, or one edited since.
  assert.deepEqual(practiceTurnWithReturnedWork(stored, { attemptPayload: {}, state: withRecord(record), stepId: "sp-try", attemptKey: "another-attempt" }), stored);
  assert.deepEqual(practiceTurnWithReturnedWork(stored, { attemptPayload: null, state: withRecord({ ...record, revision: 2 }), stepId: "sp-try", attemptKey: "attempt-1" }), stored);
  // A verdict that kept no work has none to put back.
  const held = resolveStudioPracticeTurn({ step: TRY, submitted: envelope([]), commit: null, submittedBy: "learner" });
  assert.equal(held?.kind, "recorded");
  if (held?.kind !== "recorded") return;
  assert.deepEqual(practiceTurnWithReturnedWork(held.verdict.practiceTurn, { attemptPayload: { work: { value: work } }, state, stepId: "sp-try", attemptKey: "attempt-1" }), held.verdict.practiceTurn);
});
