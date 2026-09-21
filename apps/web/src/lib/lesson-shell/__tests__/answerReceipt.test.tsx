// @vitest-environment jsdom
/**
 * useLessonSession — the verdict receipt and the server reveal (audit A06).
 *
 * The REAL hook against a mocked transport. Pins:
 *
 *  1. after an answer verdict on a guided beat, the agent observation carries
 *     the durable-verdict RECEIPT for the SAME clientEventId the answer call
 *     sent (`<id>:verdict`, the row the server wrote) and none of the
 *     client-scored keys the server now rejects (isCorrect / hintsUsed /
 *     attemptsOnBeat / recentMissStreak);
 *  2. every submission mints its own id, so two verdicts cite two receipts;
 *  3. `view.reveal` is exactly what the server attached to the verdict
 *     (present on support, null otherwise) and clears on advance;
 *  4. a non-observable beat (welcome) sends no observation at all.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

const api = vi.hoisted(() => ({
  prepareLessonShell: vi.fn(),
  listLessonShellTutors: vi.fn(),
  openAgentSession: vi.fn(),
  sendAgentObservation: vi.fn(),
  closeAgentSession: vi.fn(),
  answerLessonShellStep: vi.fn(),
  completeLessonShellSession: vi.fn(),
  pauseLessonShellSession: vi.fn(),
  sendLessonShellEvent: vi.fn(),
  sendLessonShellEventDurable: vi.fn(),
  flushLessonShellEventOutbox: vi.fn(),
  sendLessonShellExplainerEvent: vi.fn(),
  queueLessonShellExplainerEvent: vi.fn(),
  pendingLessonShellEventCount: vi.fn(() => 0),
  subscribeLessonShellOutbox: vi.fn(() => () => {}),
}));
vi.mock("@/lib/api/lesson-shell", () => api);
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

import { useLessonSession } from "../useLessonSession";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);

const ok = <T,>(data: T) => ({ status: "success" as const, data });
const deterministic = ok({ kind: "deterministic", action: null, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 3 });

function verdict(result: "correct" | "incorrect" | "support", extra: Record<string, unknown> = {}) {
  return ok({
    result,
    feedback: "Let's look together.",
    revealHint: result === "incorrect" ? "Compare the tops." : null,
    revealAnotherWay: null,
    masteryDelta: result === "correct" ? 5 : 0,
    starsDelta: result === "correct" ? 1 : 0,
    masteryEst: 55,
    stars: 1,
    advance: result !== "incorrect",
    nextStepIndex: guidedIndex + 1,
    replacementSteps: null,
    completed: false,
    ...extra,
  });
}

/** The keys the tutor-svc turn route rejects with 400 client_scored_observation_rejected. */
const REJECTED_KEYS = ["isCorrect", "correct", "score", "hintsUsed", "scaffoldsUsed", "attemptsOnBeat", "recentMissStreak", "expectedAnswer"];

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.sendAgentObservation.mockResolvedValue(deterministic);
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function mountAndPrepare(stepIndex: number) {
  api.prepareLessonShell.mockResolvedValue(
    ok({
      status: "ready",
      sessionId: "sess-1",
      lesson,
      stepIndex,
      renderProfile: null,
      agentic: { available: true, sessionRoute: "/api/tutor/agent/session" },
    }),
  );
  await act(async () => {
    root.render(<Harness />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(view.status).toBe("inStep");
}

async function answer(response: Record<string, unknown>) {
  await act(async () => {
    await view.answer(response, "tap");
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function lastAnswerCall(): { clientEventId: string; stepId: string } {
  const calls = api.answerLessonShellStep.mock.calls;
  return calls[calls.length - 1][1] as { clientEventId: string; stepId: string };
}

function lastObservation(): Record<string, unknown> {
  const calls = api.sendAgentObservation.mock.calls;
  const [, , body] = calls[calls.length - 1] as [string, string, { learnerId: string; observation: Record<string, unknown> }];
  return body.observation;
}

describe("useLessonSession — the observation carries the verdict receipt, never the verdict", () => {
  it("cites <answer clientEventId>:verdict for the SAME id the answer call sent, with no client-scored key", async () => {
    api.answerLessonShellStep.mockResolvedValue(verdict("correct"));
    await mountAndPrepare(guidedIndex);
    expect(view.step?.id).toBe(guided.id);

    await answer({ choiceIndex: 1 });

    expect(api.answerLessonShellStep).toHaveBeenCalledTimes(1);
    const sent = lastAnswerCall();
    expect(sent.stepId).toBe(guided.id);
    expect(sent.clientEventId).toMatch(/\S/);

    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    const [route, agentSessionId, body] = api.sendAgentObservation.mock.calls[0] as [string, string, Record<string, unknown>];
    expect(route).toBe("/api/tutor/agent/session");
    expect(agentSessionId).toBe("agent-1");
    expect(body.learnerId).toBe("l1");
    const observation = lastObservation();
    expect(observation.receipt).toEqual({
      kind: "lesson_shell_step",
      lessonSessionId: "sess-1",
      stepId: guided.id,
      clientEventId: `${sent.clientEventId}:verdict`,
    });
    expect(observation).toMatchObject({
      beatIndex: guidedIndex,
      totalBeats: lesson.steps.length,
      beatKind: "guided",
      prompt: guided.prompt,
      learnerResponse: JSON.stringify({ choiceIndex: 1 }),
    });
    expect(typeof observation.secondsOnBeat).toBe("number");
    for (const key of REJECTED_KEYS) expect(observation, key).not.toHaveProperty(key);
    expect(Object.keys(observation).sort()).toEqual(
      ["beatIndex", "beatKind", "learnerResponse", "prompt", "receipt", "secondsOnBeat", "totalBeats"],
    );
  });

  it("mints a fresh id per submission: wrong #1 and the retry cite two different receipts", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(verdict("incorrect")).mockResolvedValueOnce(verdict("correct"));
    await mountAndPrepare(guidedIndex);

    await answer({ choiceIndex: 0 });
    const first = lastAnswerCall().clientEventId;
    expect(view.phase).toBe("wrong");
    expect(lastObservation().receipt).toMatchObject({ clientEventId: `${first}:verdict` });

    await answer({ choiceIndex: 1 });
    const second = lastAnswerCall().clientEventId;
    expect(second).not.toBe(first);
    expect(view.phase).toBe("right");
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    expect(lastObservation().receipt).toMatchObject({ stepId: guided.id, clientEventId: `${second}:verdict` });
  });

  it("sends no observation for a non-observable beat (welcome), by construction", async () => {
    api.answerLessonShellStep.mockResolvedValue(verdict("correct", { result: "accepted", nextStepIndex: 1 }));
    await mountAndPrepare(0);
    expect(view.step?.kind).toBe("welcome");
    await answer({ acknowledged: true });
    expect(api.answerLessonShellStep).toHaveBeenCalledTimes(1);
    expect(api.sendAgentObservation).not.toHaveBeenCalled();
  });
});

describe("useLessonSession — the server reveal is the only answer source", () => {
  it("holds the reveal the support verdict carried and clears it on advance", async () => {
    api.answerLessonShellStep.mockResolvedValue(verdict("support", { reveal: { choiceIndexes: [1] } }));
    await mountAndPrepare(guidedIndex);

    await answer({ choiceIndex: 0 });
    expect(view.phase).toBe("support");
    expect(view.reveal).toEqual({ choiceIndexes: [1] });
    expect(view.awaitingNext).toBe(true);

    act(() => view.next());
    expect(view.reveal).toBeNull();
    expect(view.phase).toBe("idle");
    expect(view.stepIndex).toBe(guidedIndex + 1);
  });

  it("is null on a correct verdict, on wrong #1, and on a verdict without the field", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(verdict("incorrect", { reveal: null }))
      .mockResolvedValueOnce(verdict("correct"));
    await mountAndPrepare(guidedIndex);

    await answer({ choiceIndex: 0 });
    expect(view.phase).toBe("wrong");
    expect(view.reveal).toBeNull();

    // An older runtime's verdict omits `reveal` entirely: still null, never a highlight.
    await answer({ choiceIndex: 1 });
    expect(view.phase).toBe("right");
    expect(view.reveal).toBeNull();
  });
});
