/**
 * today-resume/v1: the pure derivation (no database).
 *
 * What Today is told about a session's current step is built from the
 * stored step and the saved record's SHAPE. These cases pin the rules that
 * keep learner content and answer keys out of it:
 *   - the summary is kinds and counts, never a part's text, an
 *     interpretation, an artifact reference or a selected id;
 *   - a step's own total is quoted only for an ordering step;
 *   - whole-learner and private-reflection steps describe no work at all;
 *   - the question is the stored step's own prompt, and a step that asks
 *     nothing has none;
 *   - instructional help counts, an accommodation does not.
 * Synthetic steps and synthetic work only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { LearnerWork, LessonShellState, Step, TaskDraftRecord } from "@aivo/lesson-shell";
import { TodayResumeSchema } from "@aivo/tutor-surface-protocol";
import {
  deriveTodayResume,
  isWholeLearnerResumeStep,
  outstandingQuestionOf,
  resumeSummaryWithheld,
  savedWorkShape,
  stepHelpUsed,
} from "../src/services/today-resume.js";

const V = "learner-work/v1" as const;
const SECRET = ["zebra-typed-line-7711", "zebra-edit-text-7722", "zebra-ink-reading-7733", "zebra-source-7744"];
const REFS = ["pad-11111111", "art-22222222", "rec-33333333", "0f0f0f0f-aaaa-4bbb-8ccc-121212121212"];

const mcq = (over: Record<string, unknown> = {}): Step =>
  ({
    id: "tr-mcq",
    stage: "practice",
    kind: "mcq",
    prompt: "Which days were warmer than 16°C?",
    choices: [{ t: "Tuesday", correct: true }, { t: "Monday" }, { t: "Sunday" }],
    hints: ["Look for bars above the 16 line."],
    anotherWay: "Compare each bar with the line at 16.",
    feedbackRight: "Yes: Tuesday was 18°C.",
    masteryDelta: 8,
    ...over,
  }) as unknown as Step;

const work = (parts: unknown[], over: Record<string, unknown> = {}): LearnerWork =>
  ({ contractVersion: V, disposition: "response", parts, stimulus: null, ...over }) as unknown as LearnerWork;

const record = (value: LearnerWork | undefined, over: Partial<TaskDraftRecord> = {}): TaskDraftRecord => ({
  itemKey: null,
  itemVersion: null,
  planVersion: 0,
  revision: 3,
  stage: null,
  draft: {},
  savedAt: "2026-11-20T10:15:00.000Z",
  ...(value ? { work: value } : {}),
  ...over,
});

const state = (over: Partial<LessonShellState> = {}): LessonShellState =>
  ({
    version: 1,
    mode: "lesson",
    stepIndex: 1,
    phase: "idle",
    attempts: 0,
    hintLevel: 0,
    hintsUsed: 0,
    stars: 0,
    masteryStart: 40,
    masteryEst: 40,
    breaks: 0,
    paused: false,
    pausedAt: null,
    activeMs: 0,
    clockAt: "2026-11-20T10:00:00.000Z",
    confidenceStart: null,
    confidenceEnd: null,
    outcomes: [],
    applied: {},
    startedAt: "2026-11-20T09:50:00.000Z",
    completedAt: null,
    ...over,
  }) as LessonShellState;

const welcome = { id: "tr-welcome", stage: "ready", kind: "welcome", prompt: "Welcome back.", hints: [] } as unknown as Step;

test("the summary is kinds and counts, and holds no learner text or artifact reference", () => {
  const saved = record(
    work(
      [
        { kind: "typed_step", id: "s1", text: SECRET[0] },
        { kind: "typed_step", id: "s2", text: "second line" },
        { kind: "edit", id: "e1", targetId: "s1", text: SECRET[1] },
        { kind: "placement", id: "p1", surfaceId: "graph", operations: [
          { kind: "place", objectId: "mark-mon", targetId: "bar-mon" },
          { kind: "place", objectId: "mark-tue", targetId: "bar-tue" },
          { kind: "remove", objectId: "mark-mon" },
          { kind: "set-value", objectId: "slider", value: 18 },
        ] },
        { kind: "selection", id: "c1", surfaceId: "choices", ids: ["choice-0", "choice-2"] },
        { kind: "artifact", id: "a1", ref: { kind: "ink", scratchPadSessionId: REFS[0], artifactId: REFS[1], artifactRevision: 1, recognitionId: REFS[2] }, interpretation: { status: "confirmed", text: SECRET[2] } },
        { kind: "artifact", id: "a2", ref: { kind: "voice", attemptId: REFS[3], digest: "b".repeat(64) }, interpretation: { status: "unconfirmed", text: null } },
        { kind: "artifact", id: "a3", ref: { kind: "photo", artifactId: REFS[3] }, interpretation: { status: "confirmed", text: null } },
        { kind: "capture_denied", id: "d1", mode: "voice", reason: "permission_denied" },
      ],
      { stimulus: { revision: 1, ref: null, interpretation: { status: "confirmed", text: SECRET[3] } } },
    ),
  );
  const shape = savedWorkShape(mcq(), saved);
  assert.deepEqual(shape.parts, [
    { kind: "typed_step", count: 2 },
    { kind: "edit", count: 1 },
    { kind: "placement", count: 2 },
    { kind: "selection", count: 2 },
    { kind: "ink", count: 1 },
    { kind: "voice", count: 1 },
    { kind: "photo", count: 1 },
  ]);
  assert.equal(
    shape.summary,
    "Saved work: 2 typed lines, 1 edit, 2 items placed, 2 choices selected, 1 written or drawn page, 1 voice recording and 1 photo.",
  );
  const wire = JSON.stringify(shape);
  for (const text of [...SECRET, ...REFS, "second line", "choice-0", "mark-tue", "bar-tue", "Tuesday", "18"]) {
    assert.ok(!wire.includes(text), `the description must not carry "${text}"`);
  }
});

test("a step's own total is quoted for an ordering step only, and never beyond it", () => {
  const order = { id: "tr-order", stage: "practice", kind: "order", prompt: "Put the steps in order.", items: [{ t: "a" }, { t: "b" }, { t: "c" }], answer: [2, 0, 1], hints: [] } as unknown as Step;
  const two = record(work([{ kind: "placement", id: "p1", surfaceId: "order", operations: [{ kind: "order", objectIds: ["i0", "i2"] }] }]));
  assert.deepEqual(savedWorkShape(order, two), { parts: [{ kind: "placement", count: 2, of: 3 }], summary: "Saved work: 2 of 3 items placed in order." });
  // More placed objects than the step has items: the total is not claimed.
  const four = record(work([{ kind: "placement", id: "p1", surfaceId: "order", operations: [{ kind: "order", objectIds: ["i0", "i1", "i2", "i3"] }] }]));
  assert.deepEqual(savedWorkShape(order, four).parts, [{ kind: "placement", count: 4 }]);
  // A manipulative's target count is a key: the same work on another step kind states no total.
  const scene = mcq({ kind: "manipulate" });
  assert.deepEqual(savedWorkShape(scene, two), { parts: [{ kind: "placement", count: 2 }], summary: "Saved work: 2 items placed." });
  assert.equal(savedWorkShape(scene, record(work([{ kind: "typed_step", id: "s1", text: "x" }]))).summary, "Saved work: 1 typed line.");
});

test("a workspace saved before the work envelope keeps a text summary; a denied capture alone has none", () => {
  const legacy = record(undefined, { draft: { understand: { asked: SECRET[0] } }, stage: null });
  const shape = savedWorkShape(mcq(), legacy);
  assert.deepEqual(shape, { parts: [{ kind: "workspace", count: 1 }], summary: "Saved work in progress on this step." });
  assert.ok(!JSON.stringify(shape).includes(SECRET[0]));
  const denied = record(work([{ kind: "capture_denied", id: "d1", mode: "ink", reason: "unsupported" }], { disposition: "capture_denied" }));
  assert.deepEqual(savedWorkShape(mcq(), denied), { parts: [], summary: null });
  assert.deepEqual(savedWorkShape(mcq(), record(work([]))), { parts: [], summary: null });
});

test("whole-learner and private-reflection steps describe no saved work", () => {
  const reflect = { id: "tr-reflect", stage: "reflect", kind: "reflect", prompt: "What did you notice?", hints: [] } as unknown as Step;
  const checkin = { id: "tr-checkin", stage: "ready", kind: "checkin", prompt: "How ready do you feel?", choices: [{ t: "Ready" }, { t: "Not sure" }], hints: [] } as unknown as Step;
  const exitInReflect = mcq({ id: "tr-exit", stage: "reflect", kind: "exit" });
  const wholeLearner = mcq({ id: "tr-har", domainTask: { schema: "HAR-CHECK@v1", construct: "sel.checkin", scored: false, payload: {} } });
  const vigor = mcq({ id: "tr-vig", domainTask: { schema: "VIG-FEEL@v1", construct: "pe.feel", scored: false, payload: {} } });
  for (const step of [reflect, checkin, exitInReflect, wholeLearner, vigor]) {
    assert.equal(resumeSummaryWithheld(step, "nova"), true, step.id);
  }
  assert.equal(resumeSummaryWithheld(mcq(), "nova"), false);
  // Every step of a whole-learner or unscored reflective tutor.
  for (const tutor of ["harmony", "vigor", "muse"]) assert.equal(resumeSummaryWithheld(mcq(), tutor), true, tutor);

  assert.equal(isWholeLearnerResumeStep(wholeLearner), true);
  assert.equal(isWholeLearnerResumeStep(reflect), false);
  // A gated whole-learner task shows no question either; a reflection's own prompt is authored copy.
  assert.equal(outstandingQuestionOf(wholeLearner), null);
  assert.equal(outstandingQuestionOf(reflect), "What did you notice?");

  const saved = record(work([{ kind: "typed_step", id: "s1", text: SECRET[0] }]));
  const resume = deriveTodayResume({
    sessionId: "session-1",
    tutorSlug: "nova",
    lesson: { steps: [welcome, reflect] },
    state: state({ taskSupport: { drafts: { [reflect.id]: saved }, assistance: {} } }),
    receipt: { status: "draft" },
    contentWithdrawn: false,
    fallbackSavedAt: "2026-11-20T09:50:00.000Z",
  });
  assert.ok(resume);
  assert.equal(resume.workRevision, 3, "the revision is still stated");
  assert.equal(resume.artifactSummary, null);
  assert.deepEqual(resume.artifactParts, []);
  assert.equal(resume.outstandingQuestion, "What did you notice?");
  assert.ok(!JSON.stringify(resume).includes(SECRET[0]));

  const gated = deriveTodayResume({
    sessionId: "session-1",
    tutorSlug: "harmony",
    lesson: { steps: [welcome, wholeLearner] },
    state: state({ taskSupport: { drafts: { [wholeLearner.id]: record(undefined, { draft: { feeling: SECRET[1] } }) }, assistance: {} } }),
    receipt: null,
    contentWithdrawn: false,
    fallbackSavedAt: "2026-11-20T09:50:00.000Z",
  });
  assert.ok(gated);
  assert.equal(gated.artifactSummary, null);
  assert.deepEqual(gated.artifactParts, []);
  assert.equal("outstandingQuestion" in gated, false);
});

test("the question is the stored step's prompt and nothing that restates the key", () => {
  const step = mcq();
  assert.equal(outstandingQuestionOf(step), "Which days were warmer than 16°C?");
  assert.equal(outstandingQuestionOf({ ...step, prompt: "   " } as Step), null);
  for (const kind of ["welcome", "teach", "intake"]) assert.equal(outstandingQuestionOf({ ...step, kind } as Step), null, kind);
  const resume = deriveTodayResume({
    sessionId: "session-1",
    tutorSlug: "nova",
    lesson: { steps: [welcome, step] },
    state: state({ taskSupport: { drafts: { [step.id]: record(work([{ kind: "selection", id: "c1", surfaceId: "choices", ids: ["choice-1"] }])) }, assistance: {} } }),
    receipt: { status: "draft" },
    contentWithdrawn: false,
    fallbackSavedAt: "2026-11-20T09:50:00.000Z",
  });
  assert.ok(resume);
  assert.deepEqual(TodayResumeSchema.parse(resume), resume);
  assert.equal(resume.outstandingQuestion, "Which days were warmer than 16°C?");
  assert.equal(resume.artifactSummary, "Saved work: 1 choice selected.");
  const wire = JSON.stringify(resume);
  for (const held of ["Tuesday", "Monday", "Look for bars", "Compare each bar", "18°C", "correct", "choice-1"]) {
    assert.ok(!wire.includes(held), `resume must not carry "${held}"`);
  }
});

test("any step that saves through the work store is described the same way: a generated studio task, an unknown task schema, a plain step", () => {
  // The practice-only studio's "your turn" step: a `teach` step with a working purpose and a mounted studio.
  const studioTry = { id: "sp-try", stage: "practice", kind: "teach", purpose: "practice", objectiveRole: "target", title: "Your turn, your way", prompt: "Now try it once more, your own way.", chunks: ["Build the array."], hints: [] } as unknown as Step;
  // A studio's modelled step, and an ordinary teach card: material, not a task.
  const studioModel = { ...studioTry, id: "sp-model", stage: "learn", purpose: "teaching", prompt: "Watch Nova work one through." } as unknown as Step;
  const teachCard = { id: "n4", stage: "learn", kind: "teach", prompt: "Here's the big idea for today.", chunks: ["Same whole."], hints: [] } as unknown as Step;
  // A task whose schema no registry here knows (a generator added later).
  const unknownSchema = mcq({ id: "gen-1", kind: "manipulate", prompt: "Build a 3 by 4 array.", domainTask: { schema: "GEN-STUDIO-ARRAY@v7", construct: "math.arrays", scored: false, payload: { rows: 3, columns: 4 } } });

  assert.equal(outstandingQuestionOf(studioTry), "Now try it once more, your own way.", "a working purpose makes the step a task before anything is saved");
  assert.equal(outstandingQuestionOf(studioModel), null);
  assert.equal(outstandingQuestionOf(teachCard), null);
  assert.equal(outstandingQuestionOf(studioModel, true), "Watch Nova work one through.", "work saved on a step makes its prompt what is outstanding");
  assert.equal(outstandingQuestionOf(unknownSchema), "Build a 3 by 4 array.");

  const studioWork = work([
    { kind: "placement", id: "p1", surfaceId: "studio:array-builder", operations: [{ kind: "place", objectId: "counter-1", targetId: "cell-1-1" }, { kind: "place", objectId: "counter-2", targetId: "cell-1-2" }, { kind: "set-value", objectId: "rows", value: 3 }] },
    { kind: "typed_step", id: "s1", text: SECRET[0] },
  ]);
  for (const step of [studioTry, studioModel, teachCard, unknownSchema]) {
    const resume = deriveTodayResume({
      sessionId: "session-1",
      tutorSlug: "nova",
      lesson: { steps: [welcome, step] },
      state: state({ taskSupport: { drafts: { [step.id]: record(studioWork, { revision: 6 }) }, assistance: {} } }),
      receipt: { status: "draft" },
      contentWithdrawn: false,
      fallbackSavedAt: "2026-11-20T09:50:00.000Z",
    });
    assert.ok(resume, step.id);
    assert.equal(resume.stepId, step.id);
    assert.equal(resume.workRevision, 6, step.id);
    assert.equal(resume.artifactSummary, "Saved work: 1 typed line and 3 items placed.", step.id);
    assert.deepEqual(resume.artifactParts, [{ kind: "typed_step", count: 1 }, { kind: "placement", count: 3 }], step.id);
    assert.equal(resume.outstandingQuestion, step.prompt, step.id);
    assert.equal(resume.savedAt, "2026-11-20T10:15:00.000Z");
    assert.ok(!JSON.stringify(resume).includes(SECRET[0]));
  }
  // Workspace state saved in the record's `draft` (no parts) is still named, whatever keys it holds.
  const stateOnly = deriveTodayResume({
    sessionId: "session-1",
    tutorSlug: "nova",
    lesson: { steps: [welcome, studioTry] },
    state: state({ taskSupport: { drafts: { [studioTry.id]: record(undefined, { draft: { studio: { cells: [[1, 1]], note: SECRET[1] } }, revision: 2 }) }, assistance: {} } }),
    receipt: { status: "draft" },
    contentWithdrawn: false,
    fallbackSavedAt: "2026-11-20T09:50:00.000Z",
  });
  assert.equal(stateOnly?.workRevision, 2);
  assert.equal(stateOnly?.artifactSummary, "Saved work in progress on this step.");
  assert.deepEqual(stateOnly?.artifactParts, [{ kind: "workspace", count: 1 }]);
  assert.ok(!JSON.stringify(stateOnly).includes(SECRET[1]));
  // Help in a studio's guided turn (a hint on the guided attempt) is help on that step.
  const guided = state({ teaching: { variant: null, cursor: null, assistance: { [studioTry.id]: { beatsViewed: 3, guidedAttempts: 2, guidedCorrect: 1, maxGuidedHintIndex: 1, misconceptionAnswered: 0, reteachViewed: 0, skipped: false, speakModelRevealed: false } } } as any });
  assert.equal(stepHelpUsed(guided, studioTry), true);
});

test("help used: a hint, a modelled answer, a served support or a teaching hint counts; an accommodation does not", () => {
  const step = mcq();
  assert.equal(stepHelpUsed(state(), step), false);
  assert.equal(stepHelpUsed(state({ hintLevel: 1 }), step), true);
  assert.equal(stepHelpUsed(state({ adaptive: { planVersion: 1, exposedItemIds: [step.id], items: {}, reteachesInSession: 0, lastAction: null } }), step), true);
  const support = (kind: string) => ({ requestId: `r-${kind}`, supportId: "s", category: null, kind, affects: "all", planVersion: 0, at: "2026-11-20T10:05:00.000Z", source: "task_support" });
  assert.equal(stepHelpUsed(state({ taskSupport: { drafts: {}, assistance: { [step.id]: [support("accommodation")] } } as any }), step), false);
  assert.equal(stepHelpUsed(state({ taskSupport: { drafts: {}, assistance: { [step.id]: [support("accommodation"), support("strategy_prompt")] } } as any }), step), true);
  // Help on another step is not help on this one.
  assert.equal(stepHelpUsed(state({ taskSupport: { drafts: {}, assistance: { "other-step": [support("answer_reveal")] } } as any }), step), false);
  const teaching = (over: Record<string, unknown>) => ({ variant: null, cursor: null, assistance: { [step.id]: { beatsViewed: 2, guidedAttempts: 1, guidedCorrect: 1, maxGuidedHintIndex: null, misconceptionAnswered: 0, reteachViewed: 0, skipped: false, speakModelRevealed: false, ...over } } });
  assert.equal(stepHelpUsed(state({ teaching: teaching({}) as any }), step), false, "watching the demonstration is not help on the step");
  assert.equal(stepHelpUsed(state({ teaching: teaching({ maxGuidedHintIndex: 0 }) as any }), step), true);
  assert.equal(stepHelpUsed(state({ teaching: teaching({ speakModelRevealed: true }) as any }), step), true);
});

test("no step, a finished session, changed content and the saved time", () => {
  const step = mcq();
  const base = { sessionId: "session-1", tutorSlug: "nova", lesson: { steps: [welcome, step] }, receipt: null, contentWithdrawn: false, fallbackSavedAt: "2026-11-20T09:50:00.000Z" };
  assert.equal(deriveTodayResume({ ...base, state: state({ completedAt: "2026-11-20T10:30:00.000Z" }) }), null);
  assert.equal(deriveTodayResume({ ...base, state: state({ stepIndex: 7 }) }), null);

  // No saved work on the step: the position is what was saved.
  const none = deriveTodayResume({ ...base, state: state({ paused: true, pausedAt: "2026-11-20T10:20:00.000Z" }) });
  assert.ok(none);
  assert.equal(none.workRevision, 0);
  assert.equal(none.artifactSummary, null);
  assert.deepEqual(none.artifactParts, []);
  assert.equal(none.savedAt, "2026-11-20T10:20:00.000Z");
  assert.equal(none.confirmed, true);
  assert.equal(none.contentChanged, false);
  assert.equal(deriveTodayResume({ ...base, state: state() })?.savedAt, "2026-11-20T10:00:00.000Z", "an unpaused session falls back to its last clock advance");

  // Saved work: its own save time, whatever the session clock says.
  const drafts = { [step.id]: record(work([{ kind: "typed_step", id: "s1", text: "x" }])) };
  const saved = deriveTodayResume({ ...base, receipt: { status: "draft" }, state: state({ taskSupport: { drafts, assistance: {} } }) });
  assert.equal(saved?.savedAt, "2026-11-20T10:15:00.000Z");
  assert.equal(saved?.contentChanged, false);
  // A conflict receipt, or content withdrawn for correction, is said.
  assert.equal(deriveTodayResume({ ...base, receipt: { status: "conflict" }, state: state({ taskSupport: { drafts, assistance: {} } }) })?.contentChanged, true);
  assert.equal(deriveTodayResume({ ...base, contentWithdrawn: true, state: state({ taskSupport: { drafts, assistance: {} } }) })?.contentChanged, true);
});
