process.env.LESSON_CHOICE_SHUFFLE ??= "off";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { correctAnswerFor, independentMasteryEstimate } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  bootHarness,
  call,
  outboxRows,
  prepare,
  runCorrect,
  seedFamily,
  sessionRow,
  storedShell,
  type Family,
  type Harness,
} from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const EXPLAINER_FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";
const MASTERY_MODEL_FLAG = "AIVO_MASTERY_MODEL_ENABLED";
const FLAG_VALUES = new Map<string, string | undefined>();

let h: Harness | undefined;

function saveFlag(name: string, value: string): void {
  FLAG_VALUES.set(name, process.env[name]);
  process.env[name] = value;
}

function restoreFlags(): void {
  for (const [name, value] of FLAG_VALUES) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

function isKeyedIndependentCheck(step: any): boolean {
  if (step.purpose !== "independent_check" && step.isCheck !== true) return false;
  if (!Array.isArray(step.hints) || step.hints.length === 0) return false;
  if (step.choices?.some((choice: any) => choice.correct === true)) {
    return (!step.studioTask || step.studioTask.action === "mark") && step.choices.some((choice: any) => choice.correct !== true);
  }
  if (Array.isArray(step.answer) && step.answer.length > 1) {
    return step.studioTask?.action === "order" || (!step.studioTask && ["order", "pads", "game"].includes(step.kind));
  }
  return false;
}

async function prepareCheckSession(
  family: Family,
  match?: { kind: string; action: string | undefined },
  skillCode?: string,
): Promise<{ sessionId: string; check: any; explainer: any; skillCode: string }> {
  assert.ok(h);
  const prepared = await prepare(h, family, { tutorSlug: "nova", startFresh: true, ...(skillCode ? { skillCode } : {}) });
  assert.equal(prepared.status, 200, prepared.raw.slice(0, 500));
  assert.equal(prepared.body.status, "ready", JSON.stringify(prepared.body));
  const sessionId = prepared.body.sessionId as string;
  const original = await storedShell(h, sessionId);
  const narratedStepId = prepared.body.explainer?.script?.scenes?.find(
    (scene: any) => scene.narratedStepId,
  )?.narratedStepId;
  const check = original.lesson.steps.find(
    (step: any) =>
      isKeyedIndependentCheck(step) &&
      step.id !== narratedStepId &&
      (!match || (step.kind === match.kind && step.studioTask?.action === match.action)),
  );
  assert.ok(
    check,
    `served lesson has a keyed independent_check step with a supported deterministic response; steps: ${original.lesson.steps
      .map((step: any) => `${step.id}=${step.kind}/${step.purpose ?? "-"}/${step.isCheck ? "check" : "not-check"}/${step.studioTask?.action ?? "classic"}(${step.choices?.length ?? 0})`)
      .join(", ")}`,
  );
  assert.ok(check.purpose === "independent_check" || check.isCheck === true);
  await runCorrect(h, family, sessionId, check.id);
  const positioned = await storedShell(h, sessionId);
  assert.equal(positioned.lesson.steps[positioned.state.stepIndex]?.id, check.id);

  return { sessionId, check, explainer: prepared.body.explainer ?? null, skillCode: original.lesson.skillCode };
}

function keyedIndices(step: any): { correct: number; wrong: number } {
  if (step.choices?.length) {
    return {
      correct: step.choices.findIndex((choice: any) => choice.correct === true),
      wrong: step.choices.findIndex((choice: any) => choice.correct !== true),
    };
  }
  const order = step.answer as number[];
  return { correct: order[0] ?? 0, wrong: order.length > 1 ? order[1]! : 0 };
}

function studioResponse(step: any, correct: boolean, variant = 0): Record<string, unknown> {
  const task = step.studioTask;
  const { correct: correctIndex, wrong: wrongIndex } = keyedIndices(step);
  if (task?.action === "mark" || (!task && step.choices?.length)) {
    const correctId = task?.options?.find((option: any) => option.id === `option:${correctIndex}`)?.id ?? `option:${correctIndex}`;
    const wrongId = task?.options?.find((option: any) => option.id === `option:${wrongIndex}`)?.id ?? `option:${wrongIndex}`;
    if (correct) return { action: "mark", selectedIds: [correctId] };
    const variants = [
      [wrongId],
      [wrongId, correctId],
      [correctId, wrongId],
    ];
    return { action: "mark", selectedIds: variants[variant % variants.length]! };
  }
  const order = (step.answer as number[]).map((index) => `item:${index}`);
  if (correct) return { action: "order", orderedIds: order };
  const wrongOrder = [...order];
  if (wrongOrder.length > 1) [wrongOrder[0], wrongOrder[1]] = [wrongOrder[1]!, wrongOrder[0]!];
  const variants = [wrongOrder, wrongOrder.slice(1), wrongOrder.slice(0, 1)];
  return { action: "order", orderedIds: variants[variant % variants.length]! };
}

function learnerWork(step: any, response: Record<string, unknown>, responseMode: string): Record<string, unknown> {
  const surfaceId = step.activity?.responseBinding?.surfaceId ?? `${step.id}:studio`;
  if (response.action === "mark") {
    return {
      contractVersion: "learner-work/v1",
      responseMode,
      parts: [{ kind: "selection", id: "pick", surfaceId, ids: response.selectedIds }],
    };
  }
  return {
    contractVersion: "learner-work/v1",
    responseMode,
    parts: [{
      kind: "placement",
      id: "order",
      surfaceId,
      operations: [{ kind: "order", objectIds: response.orderedIds }],
    }],
  };
}

function workBinding(step: any): Record<string, unknown> {
  const itemRef = step.domainTask?.itemRef;
  return {
    planVersion: 0,
    ...(itemRef ? { itemKey: itemRef.itemKey, itemVersion: itemRef.version } : {}),
  };
}

function draftVariants(step: any): Array<Record<string, unknown>> {
  if (step.studioTask) {
    return [0, 1, 2].map((variant) => studioResponse(step, false, variant));
  }
  if (step.choices?.length) {
    const { correct, wrong } = keyedIndices(step);
    const wrongId = `option:${wrong}`;
    const correctId = `option:${correct}`;
    return [
      { action: "mark", selectedIds: [wrongId] },
      { action: "mark", selectedIds: [wrongId, correctId] },
      { action: "mark", selectedIds: [correctId, wrongId] },
    ];
  }
  const order = (step.answer as number[]).map((index) => `item:${index}`);
  const wrongOrder = [...order];
  if (wrongOrder.length > 1) [wrongOrder[0], wrongOrder[1]] = [wrongOrder[1]!, wrongOrder[0]!];
  return [
    { action: "order", orderedIds: wrongOrder },
    { action: "order", orderedIds: wrongOrder.slice(1) },
    { action: "order", orderedIds: wrongOrder.slice(0, 1) },
  ];
}

async function saveWrongDrafts(
  family: Family,
  sessionId: string,
  step: any,
  startingRevision = 0,
): Promise<number> {
  assert.ok(h);
  let baseRevision = startingRevision;
  for (const [index, response] of draftVariants(step).entries()) {
    const request: Record<string, any> = {
      stepId: step.id,
      binding: workBinding(step),
      baseRevision,
      draft: {},
    };
    if (step.studioTask) {
      request.studio = {
        contract: "aivo.studio-response.v1",
        taskId: step.studioTask.taskId,
        version: step.studioTask.version,
        response,
        inputMode: "tap",
      };
    } else {
      request.work = learnerWork(step, response, "tap");
    }
    const saved = await call(h, family.learnerToken, "PUT", `/api/learning/lesson-shell/${sessionId}/task-draft`, request);
    assert.equal(saved.status, 200, `draft ${index + 1}: ${saved.raw.slice(0, 400)}`);
    assert.equal(saved.body.revision, baseRevision + 1);
    baseRevision = saved.body.revision as number;
  }
  return baseRevision;
}

async function answerCheck(
  family: Family,
  sessionId: string,
  step: any,
  baseRevision: number,
  inputMode: "switch" | "tap",
  clientEventId: string,
): Promise<any> {
  assert.ok(h);
  const body: Record<string, any> = {
    stepId: step.id,
    response: correctAnswerFor(step),
    hintsUsed: 0,
    inputMode,
    clientEventId,
  };
  if (step.studioTask) {
    body.studio = {
      contract: "aivo.studio-response.v1",
      taskId: step.studioTask.taskId,
      version: step.studioTask.version,
      baseRevision,
      response: studioResponse(step, true),
      inputMode,
    };
  } else if (baseRevision > 0) {
    body.work = {
      binding: workBinding(step),
      baseRevision,
      value: learnerWork(step, studioResponse(step, true), inputMode),
    };
  }
  return call(h, family.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, body);
}

async function masteryEffectsForSession(learnerId: string, sessionId: string): Promise<{ observations: any[]; outbox: any[] }> {
  assert.ok(h);
  const observations = await h.db
    .select()
    .from(h.dbm.masteryObservations)
    .where(h.orm.eq(h.dbm.masteryObservations.learnerId, learnerId));
  const sessionObservations = observations.filter(
    (row: any) => typeof row.eventId === "string" && row.eventId.startsWith(`${sessionId}:`),
  );
  const allOutbox = await outboxRows(h, sessionId);
  return {
    observations: sessionObservations,
    outbox: allOutbox.filter((row: any) => row.eventType === "learning.mastery_observations"),
  };
}

async function postShellEvent(family: Family, sessionId: string, stepId: string, eventType: string, clientEventId: string, payload: Record<string, unknown> = {}): Promise<any> {
  assert.ok(h);
  const result = await call(h, family.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/event`, {
    eventType,
    stepId,
    clientEventId,
    payload,
  });
  assert.equal(result.status, 200, `${eventType}: ${result.raw.slice(0, 400)}`);
  return result;
}

function answerPlan(shell: any): Array<{ stepId: string; response: unknown }> {
  return shell.lesson.steps.map((step: any) => ({
    stepId: step.id,
    response: correctAnswerFor(step),
  }));
}

function comparableOutcomes(shell: any): Array<Record<string, unknown>> {
  return shell.state.outcomes.map((outcome: any) => ({
    stepId: outcome.stepId,
    result: outcome.result,
    attempts: outcome.attempts,
    hintsUsed: outcome.hintsUsed,
    masteryDelta: outcome.masteryDelta,
    practice: outcome.practice ?? null,
  }));
}

function masteryObservationSet(
  sessionId: string,
  effects: { outbox: any[] },
): Array<{ stepId: string; correct: unknown; supported: unknown }> {
  assert.equal(effects.outbox.length, 1);
  const emitted = (effects.outbox[0]!.payload as { observations: Array<Record<string, unknown>> }).observations;
  const prefix = `${sessionId}:step:`;
  return emitted
    .filter((observation) => typeof observation.event_id === "string" && observation.event_id.startsWith(prefix))
    .map((observation) => ({
      stepId: (observation.event_id as string).slice(prefix.length),
      correct: observation.correct,
      supported: observation.supported,
    }))
    .sort((left, right) => left.stepId.localeCompare(right.stepId));
}

function assertIndependentCheck(shell: any, step: any, answer: any): void {
  assert.equal(answer.body.result, "correct");
  assert.equal(answer.body.workReceipt.status, "independent");
  assert.notEqual(answer.body.practice, "guided");
  const outcome = shell.state.outcomes.find((candidate: any) => candidate.stepId === step.id);
  assert.equal(outcome?.attempts, 1);
  assert.equal(outcome?.hintsUsed, 0);
  assert.notEqual(outcome?.practice, "guided");
}

async function completeSession(family: Family, sessionId: string): Promise<{
  shell: any;
  row: any;
  effects: { observations: any[]; outbox: any[] };
  independent: number;
}> {
  assert.ok(h);
  await runCorrect(h, family, sessionId);
  const completed = await call(h, family.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(completed.status, 200, completed.raw.slice(0, 500));
  const shell = await storedShell(h, sessionId);
  const row = await sessionRow(h, sessionId);
  const effects = await masteryEffectsForSession(family.learnerId, sessionId);
  const evidenceKey = shell.graphSkillIds?.[0] ?? shell.lesson.skillCode;
  const independent = independentMasteryEstimate(shell.lesson, shell.state);
  assert.equal((row.masteryAfter as Record<string, number>)[evidenceKey], independent);
  assert.equal(effects.observations.length, 0, "the model sink is a transactional outbox, not direct inserts");
  assert.equal(effects.outbox.length, 1);
  return { shell, row, effects, independent };
}

test("D11 exploration and access do not change paired mastery evidence", { skip: SKIP }, async () => {
  assert.ok(h);
  const controlFamily = await seedFamily(h, { grade: "4", label: "d11-r7-control" });
  const exploratoryFamily = await seedFamily(h, { grade: "4", label: "d11-r7-exploratory" });
  const control = await prepareCheckSession(controlFamily);
  assert.equal(control.check.id, "n8");
  const exploration = await prepareCheckSession(
    exploratoryFamily,
    { kind: control.check.kind, action: control.check.studioTask?.action },
    control.skillCode,
  );
  assert.equal(exploration.check.id, "n8");
  assert.deepEqual([control.check.kind, control.check.studioTask?.action], [
    exploration.check.kind,
    exploration.check.studioTask?.action,
  ]);
  const controlBefore = await storedShell(h, control.sessionId);
  const exploreBefore = await storedShell(h, exploration.sessionId);
  assert.deepEqual(controlBefore.lesson.steps, exploreBefore.lesson.steps, "the paired sessions serve the same lesson");
  assert.deepEqual(answerPlan(controlBefore), answerPlan(exploreBefore), "the paired sessions use the same lesson answers");

  if (exploration.explainer?.explainerId) {
    for (const [index, [eventType, payload]] of [
      ["explainer_played", { positionBucket: 1, surface: "web" }],
      ["explainer_paused", { positionBucket: 2, surface: "web" }],
      ["explainer_completed", { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" }],
    ].entries()) {
      const recorded = await call(h, exploratoryFamily.learnerToken, "POST", `/api/learning/lesson-shell/${exploration.sessionId}/explainer/events`, {
        eventType,
        explainerId: exploration.explainer.explainerId,
        clientEventId: `d11r7-playback-${index}`,
        payload,
      });
      assert.equal(recorded.status, 200, `${eventType}: ${recorded.raw.slice(0, 400)}`);
    }
  }

  const r72DraftRevision = await saveWrongDrafts(exploratoryFamily, exploration.sessionId, exploration.check);
  for (const [index, [eventType, payload]] of ([
    ["stage_drag_start", { itemId: "draft-item" }],
    ["stage_drop", { itemId: "draft-item", zone: 0, order: [0] }],
    ["stage_tap_count", { itemId: "draft-item", count: 1 }],
    ["stage_ink_strokes", { strokeCount: 3 }],
    ["stage_idle", {}],
  ] as const).entries()) {
    await postShellEvent(exploratoryFamily, exploration.sessionId, exploration.check.id, eventType, `d11r7-stage-${index}`, payload);
  }
  const exploreAfterStage = await storedShell(h, exploration.sessionId);
  assert.equal(exploreAfterStage.state.outcomes.some((outcome: any) => outcome.stepId === exploration.check.id), false);
  assert.equal(exploreAfterStage.state.outcomes.find((outcome: any) => outcome.stepId === exploration.check.id)?.attempts ?? 0, 0);
  assert.equal(exploreAfterStage.state.masteryEst, exploreBefore.state.masteryEst);
  const stageEffects = await masteryEffectsForSession(exploratoryFamily.learnerId, exploration.sessionId);
  assert.equal(stageEffects.observations.length, 0);
  assert.equal(stageEffects.outbox.length, 0);

  const narratedStepId = exploration.explainer?.script?.scenes?.find((scene: any) => scene.narratedStepId)?.narratedStepId;
  assert.notEqual(narratedStepId, exploration.check.id, "the access-request check is not narrated");
  await postShellEvent(exploratoryFamily, exploration.sessionId, exploration.check.id, "support_opened", "d11r7-support-opened", { mode: "full" });
  await postShellEvent(exploratoryFamily, exploration.sessionId, exploration.check.id, "support_used", "d11r7-support-read-aloud", { id: "read_aloud" });
  const responseMethod = await call(h, exploratoryFamily.learnerToken, "POST", `/api/learning/lesson-shell/${exploration.sessionId}/response-method`, {
    method: "switch",
    clientEventId: "d11r7-response-method-switch",
  });
  assert.equal(responseMethod.status, 200, responseMethod.raw.slice(0, 400));
  await postShellEvent(exploratoryFamily, exploration.sessionId, exploration.check.id, "stage_help_request", "d11r7-stage-help", { rung: 0, served: false });
  await postShellEvent(exploratoryFamily, exploration.sessionId, exploration.check.id, "regulation_tool_used", "d11r7-regulation-tool", { tool: "breathing" });
  const exploreAfterAccess = await storedShell(h, exploration.sessionId);
  assert.equal(exploreAfterAccess.state.outcomes.some((outcome: any) => outcome.stepId === exploration.check.id), false);
  assert.equal(exploreAfterAccess.state.outcomes.find((outcome: any) => outcome.stepId === exploration.check.id)?.attempts ?? 0, 0);
  assert.equal(exploreAfterAccess.state.masteryEst, exploreBefore.state.masteryEst);
  const accessEffects = await masteryEffectsForSession(exploratoryFamily.learnerId, exploration.sessionId);
  assert.equal(accessEffects.observations.length, 0);
  assert.equal(accessEffects.outbox.length, 0);

  const draftRevision = await saveWrongDrafts(
    exploratoryFamily,
    exploration.sessionId,
    exploration.check,
    r72DraftRevision,
  );
  const exploreAfterSignals = await storedShell(h, exploration.sessionId);
  assert.equal(exploreAfterSignals.state.outcomes.some((outcome: any) => outcome.stepId === exploration.check.id), false);
  assert.equal(exploreAfterSignals.state.outcomes.find((outcome: any) => outcome.stepId === exploration.check.id)?.attempts ?? 0, 0);
  assert.equal(exploreAfterSignals.state.masteryEst, exploreBefore.state.masteryEst);
  const explorationEffects = await masteryEffectsForSession(exploratoryFamily.learnerId, exploration.sessionId);
  assert.equal(explorationEffects.observations.length, 0);
  assert.equal(explorationEffects.outbox.length, 0);

  const controlAnswer = await answerCheck(controlFamily, control.sessionId, control.check, 0, "switch", "d11r7-control-check");
  assert.equal(controlAnswer.status, 200, controlAnswer.raw.slice(0, 500));
  const exploratoryAnswer = await answerCheck(
    exploratoryFamily,
    exploration.sessionId,
    exploration.check,
    draftRevision,
    "switch",
    "d11r7-exploratory-check",
  );
  assert.equal(exploratoryAnswer.status, 200, exploratoryAnswer.raw.slice(0, 500));
  const controlAnswered = await storedShell(h, control.sessionId);
  const exploratoryAnswered = await storedShell(h, exploration.sessionId);
  assertIndependentCheck(controlAnswered, control.check, controlAnswer);
  assertIndependentCheck(exploratoryAnswered, exploration.check, exploratoryAnswer);
  const afterAnswerEffects = await masteryEffectsForSession(exploratoryFamily.learnerId, exploration.sessionId);
  assert.equal(afterAnswerEffects.observations.length, 0);
  assert.equal(afterAnswerEffects.outbox.length, 0);

  const controlCompletion = await completeSession(controlFamily, control.sessionId);
  const explorationCompletion = await completeSession(exploratoryFamily, exploration.sessionId);
  const controlObservations = masteryObservationSet(control.sessionId, controlCompletion.effects);
  const exploratoryObservations = masteryObservationSet(exploration.sessionId, explorationCompletion.effects);
  const controlCheckObservation = controlObservations.find((observation) => observation.stepId === "n8");
  const exploratoryCheckObservation = exploratoryObservations.find((observation) => observation.stepId === "n8");
  assert.deepEqual([controlCheckObservation?.correct, controlCheckObservation?.supported], [true, false]);
  assert.deepEqual([exploratoryCheckObservation?.correct, exploratoryCheckObservation?.supported], [true, false]);

  // Compare the full classic completion set; the broader unguided-practice
  // credit is the Gate B proposal in report-devin-wave2.md §2.
  assert.deepEqual(comparableOutcomes(controlCompletion.shell), comparableOutcomes(explorationCompletion.shell));
  assert.deepEqual(controlObservations, exploratoryObservations);
  assert.deepEqual(controlCompletion.row.masteryAfter, explorationCompletion.row.masteryAfter);
  assert.equal(controlCompletion.independent, explorationCompletion.independent);

  const hintedFamily = await seedFamily(h, { grade: "4", label: "d11-r7-hinted" });
  const hinted = await prepareCheckSession(hintedFamily, {
    kind: control.check.kind,
    action: control.check.studioTask?.action,
  }, control.skillCode);
  assert.equal(hinted.check.id, "n8");
  const hint = await postShellEvent(hintedFamily, hinted.sessionId, hinted.check.id, "hint_requested", "d11r7-real-hint");
  assert.ok(hint.body.support?.text, "the event route served a real hint");
  const hintedState = await storedShell(h, hinted.sessionId);
  assert.ok(hintedState.state.hintLevel > 0, "the real hint request charged the step's support rung");
  const supportedAnswer = await answerCheck(hintedFamily, hinted.sessionId, hinted.check, 0, "tap", "d11r7-supported-check");
  assert.equal(supportedAnswer.status, 200, supportedAnswer.raw.slice(0, 500));
  assert.equal(supportedAnswer.body.result, "correct");
  assert.equal(supportedAnswer.body.workReceipt.status, "supported");
  const supportedAfter = await storedShell(h, hinted.sessionId);
  const supportedOutcome = supportedAfter.state.outcomes.find((outcome: any) => outcome.stepId === hinted.check.id);
  assert.ok(supportedOutcome?.hintsUsed > 0);
});

before(async () => {
  if (SKIP) return;
  saveFlag(EXPLAINER_FLAG, "true");
  saveFlag(MASTERY_MODEL_FLAG, "true");
  h = await bootHarness();
});

after(async () => {
  if (h) await h.close();
  restoreFlags();
});
