// @vitest-environment jsdom
/**
 * C05 — useLessonSession applies a tutor-agent decision exactly once.
 *
 * The REAL hook runs against a mocked transport. Pins (agentDecisionIdempotency
 * wired into observeForAgent):
 *
 *  1. the server replays ONE decision (same stable decisionId) for a
 *     retried observation of the same step — the shell applies it ONCE:
 *     the status line's appliedAt does not move on the replay;
 *  2. a decision that lands after the learner already left the step it was
 *     requested for is dropped (stale_step): nothing revealed, nothing
 *     announced;
 *  3. a decision that lands after the agent session closed is dropped
 *     (closed_session).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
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
  setLessonShellResponseMethod: vi.fn(),
  pendingLessonShellEventCount: vi.fn(() => 0),
  subscribeLessonShellOutbox: vi.fn(() => () => {}),
}));
vi.mock("@/lib/api/lesson-shell", () => api);
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

import { useLessonSession } from "../useLessonSession";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);

const rp: RenderProfile = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  breakReminders: false,
  confidenceGoal: false,
  voiceSupport: false,
  extraWaitTime: false,
  reducedMotion: false,
  highContrast: false,
  switchScan: false,
  supports: [],
  brainLine: "",
};

const ok = <T,>(data: T) => ({ status: "success" as const, data });

const scaffold = (decisionId: string, replayed = false) =>
  ok({
    kind: "action",
    action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
    effect: "insert_beat",
    reason: null,
    rung: "full",
    seq: 1,
    latencyMs: 5,
    decisionId,
    replayed,
  });

const incorrectVerdict = ok({
  result: "incorrect",
  feedback: "Try again.",
  revealHint: null,
  revealAnotherWay: null,
  masteryDelta: 0,
  starsDelta: 0,
  masteryEst: 50,
  stars: 0,
  advance: false,
  nextStepIndex: guidedIndex,
  replacementSteps: null,
  completed: false,
});

const correctVerdict = ok({
  result: "correct",
  feedback: "Nice!",
  revealHint: null,
  revealAnotherWay: null,
  masteryDelta: 5,
  starsDelta: 1,
  masteryEst: 55,
  stars: 1,
  advance: true,
  nextStepIndex: guidedIndex + 1,
  replacementSteps: null,
  completed: false,
});

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;
let clock = 1_000_000;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  // A strictly increasing clock so a re-application would be visible as a
  // moved agentStatus.appliedAt.
  vi.spyOn(Date, "now").mockImplementation(() => (clock += 1_000));
  api.prepareLessonShell.mockResolvedValue(
    ok({
      status: "ready",
      sessionId: "sess-1",
      lesson,
      stepIndex: guidedIndex,
      renderProfile: rp,
      agentic: { available: true, sessionRoute: "/agent-sessions/nova" },
    }),
  );
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.pauseLessonShellSession.mockResolvedValue(ok({}));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.sendLessonShellEvent.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

async function mountAndPrepare() {
  await act(async () => {
    root.render(<Harness />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(guided.id);
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useLessonSession — C05 once-only decision application", () => {
  it("(1) a replayed decision under the SAME decisionId applies exactly once", async () => {
    api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
    // The server answers every observation of this step with ONE durable
    // decision: first as decided, then as its replay (lost response, retry).
    api.sendAgentObservation
      .mockResolvedValueOnce(scaffold("d-1"))
      .mockResolvedValueOnce(scaffold("d-1", true));
    await mountAndPrepare();

    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(view.step?.id).toBe(guided.id);
    expect(view.revealedHints).toEqual(["Count up from 3."]);
    expect(view.agentStatus?.kind).toBe("insert_scaffold");
    const firstAppliedAt = view.agentStatus!.appliedAt;

    // The same step is answered again (a retry): the server replays d-1.
    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    expect(view.revealedHints).toEqual(["Count up from 3."]);
    // Applied ONCE: the status line was not re-announced for the replay.
    expect(view.agentStatus?.appliedAt).toBe(firstAppliedAt);
  });

  it("(2) a decision that lands after the learner left the step is dropped (stale_step)", async () => {
    api.answerLessonShellStep.mockResolvedValue(correctVerdict);
    let resolveDecision!: (v: unknown) => void;
    api.sendAgentObservation.mockImplementation(
      () => new Promise((r) => (resolveDecision = r)),
    );
    await mountAndPrepare();

    await act(async () => {
      await view.answer({ choiceIndex: 1 }, "tap");
    });
    await flush();
    // The learner taps Next before the (slow) decision arrives.
    await act(async () => {
      view.next();
    });
    await flush();
    expect(view.stepIndex).toBe(guidedIndex + 1);

    await act(async () => {
      resolveDecision(scaffold("d-2"));
    });
    await flush();
    expect(view.revealedHints).toEqual([]);
    expect(view.agentStatus).toBeNull();
  });

  it("(3) a decision that lands after the agent session closed is dropped (closed_session)", async () => {
    api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
    let resolveDecision!: (v: unknown) => void;
    api.sendAgentObservation.mockImplementation(
      () => new Promise((r) => (resolveDecision = r)),
    );
    await mountAndPrepare();

    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    // Leaving mid-lesson closes the agent session ("abandoned").
    await act(async () => {
      await view.exitAndSave();
    });
    await flush();
    expect(api.closeAgentSession).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveDecision(scaffold("d-3"));
    });
    await flush();
    expect(view.revealedHints).toEqual([]);
    expect(view.agentStatus).toBeNull();
  });
});
