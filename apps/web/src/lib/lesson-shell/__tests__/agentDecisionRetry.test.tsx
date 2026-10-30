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
 *     (closed_session);
 *  4. (fix round 1) the server's 202 `in_progress` is not terminal: the
 *     observation stays deferred and is re-delivered after retryAfterMs
 *     under the SAME receipt, and the replay it then receives is applied
 *     exactly once;
 *  5. an observation the server keeps answering `in_progress` is retried
 *     within the deferred-observation attempt budget, then dropped;
 *  6. (fix round 3) a claim whose worker died is held for its WHOLE lease:
 *     the short polls exhaust the budget before the lease lapses, so the
 *     FINAL re-delivery waits out the server's lease remainder — it lands
 *     after the lease expired, recovers the claim and applies the decision
 *     it then receives exactly once.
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

const inProgress = (decisionId: string, retryAfterMs: number) =>
  ok({
    kind: "in_progress",
    action: null,
    effect: null,
    reason: null,
    rung: "full",
    seq: 0,
    latencyMs: 1,
    decisionId,
    retryAfterMs,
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
  api.pauseLessonShellSession.mockResolvedValue(ok({ accepted: true }));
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

  it("(4) a 202 in_progress keeps the observation deferred; it is re-delivered under the same receipt and the replay applies once", async () => {
    api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
    // Delivery #1 finds another delivery holding the claim (202, retry in
    // 10ms → clamped to the 250ms floor); delivery #2 receives the replay.
    api.sendAgentObservation
      .mockResolvedValueOnce(inProgress("d-4", 10))
      .mockResolvedValueOnce(scaffold("d-4", true));
    await mountAndPrepare();

    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    // Nothing applied on the in-progress state.
    expect(view.revealedHints).toEqual([]);
    expect(view.agentStatus).toBeNull();

    // The re-delivery lands after the clamped delay.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    const first = api.sendAgentObservation.mock.calls[0][2].observation.receipt;
    const second = api.sendAgentObservation.mock.calls[1][2].observation.receipt;
    expect(second).toEqual(first);
    expect(view.revealedHints).toEqual(["Count up from 3."]);
    expect(view.agentStatus?.kind).toBe("insert_scaffold");
    const appliedAt = view.agentStatus!.appliedAt;

    // A later duplicate of the same decision (e.g. a flush) applies nothing.
    api.sendAgentObservation.mockResolvedValueOnce(scaffold("d-4", true));
    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(view.revealedHints).toEqual(["Count up from 3."]);
    expect(view.agentStatus?.appliedAt).toBe(appliedAt);
  });

  it("(5) an observation the server keeps answering in_progress is retried within the attempt budget, then dropped", async () => {
    api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
    api.sendAgentObservation.mockResolvedValue(inProgress("d-5", 0));
    await mountAndPrepare();

    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    // 5 more attempts at the 250ms floor, then the poison guard drops it.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2_000));
    });
    await flush();
    // attempts 0..5 → six deliveries in total, never a seventh.
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(6);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(6);
    expect(view.revealedHints).toEqual([]);
    expect(view.agentStatus).toBeNull();
  });

  it("(6) a claim held for the whole 30s lease is recovered by the FINAL re-delivery, which waits out the lease remainder", async () => {
    api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
    // The holder died right after claiming: every delivery until the 30s
    // lease expires is answered 202 with the lease REMAINDER as the hint
    // (deliveries at 0, 5, 10, 15, 20s); the sixth, landing after 30s,
    // recovers the claim and serves the decision.
    api.sendAgentObservation
      .mockResolvedValueOnce(inProgress("d-6", 30_000))
      .mockResolvedValueOnce(inProgress("d-6", 25_000))
      .mockResolvedValueOnce(inProgress("d-6", 20_000))
      .mockResolvedValueOnce(inProgress("d-6", 15_000))
      .mockResolvedValueOnce(inProgress("d-6", 10_000))
      .mockResolvedValueOnce(scaffold("d-6"));
    await mountAndPrepare();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await act(async () => {
        await view.answer({ choiceIndex: 0 }, "tap");
      });
      await flush();
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
      // Four short polls at the 5s ceiling: deliveries 2..5 at 5, 10, 15, 20s.
      for (const expected of [2, 3, 4, 5]) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000);
        });
        expect(api.sendAgentObservation).toHaveBeenCalledTimes(expected);
      }
      expect(view.revealedHints).toEqual([]);
      // The final wait honours the 10s remainder (+ margin): nothing is
      // delivered at 25s, where the old budget would have ended.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9_000);
      });
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(5);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_500);
      });
      await flush();
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(6);
      const receipts = api.sendAgentObservation.mock.calls.map((c) => c[2].observation.receipt);
      expect(new Set(receipts.map((r) => JSON.stringify(r))).size).toBe(1);
      expect(view.revealedHints).toEqual(["Count up from 3."]);
      expect(view.agentStatus?.kind).toBe("insert_scaffold");
      // Nothing further: the entry was consumed by the served decision.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(6);
    } finally {
      vi.useRealTimers();
    }
  });
});
