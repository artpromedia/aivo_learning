// @vitest-environment jsdom
/**
 * HW-DV1-1 — useLessonSession sends the scratch-pad turn-in receipt and the
 * work-turn-in record as TOP-LEVEL answer fields, where learning-svc reads
 * them (answerRequestSchema `scratchPad`, `workTurnIn`), never nested in
 * `response`. The REAL hook against a mocked transport. Pins:
 *
 *  1. a pad answer whose response carries `scratchPad` and `workTurnIn` is
 *     sent with both at the top level and a response without them;
 *  2. a retry after a lost response resends the same top-level receipt
 *     under the same attempt key;
 *  3. an answer without them sends neither field.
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
const networkError = { status: "error" as const, error: { code: "NETWORK", message: "Network error", ref: "AIVO-LESSON-NETWORK" } };
const deterministic = ok({ kind: "deterministic", action: null, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 3 });

function receiptFor(clientEventId: string, id = `row-${clientEventId}`) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: id,
    lessonSessionId: "sess-1",
    stepId: guided.id,
    attemptKey: clientEventId,
    clientEventId: `${clientEventId}:verdict`,
    eventType: "answer_correct",
    recordedAt: "2026-09-21T00:00:00.000Z",
  };
}

function verdict(result: "correct" | "incorrect" | "support", extra: Record<string, unknown> = {}) {
  return ok({
    result,
    feedback: result === "incorrect" ? "Try again." : "Nice!",
    revealHint: result === "incorrect" ? "Compare the tops." : null,
    revealAnotherWay: null,
    masteryDelta: result === "correct" ? 5 : 0,
    starsDelta: result === "correct" ? 1 : 0,
    masteryEst: 55,
    stars: 1,
    advance: result !== "incorrect",
    nextStepIndex: result === "incorrect" ? guidedIndex : guidedIndex + 1,
    replacementSteps: null,
    completed: false,
    ...extra,
  });
}

/** A server that returns the canonical receipt for whatever key the client sent. */
function serverVerdict(result: "correct" | "incorrect" | "support", replayed = false) {
  return async (_sessionId: string, input: { clientEventId: string }) =>
    verdict(result, { receipt: receiptFor(input.clientEventId), replayed });
}

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // D01 fix 6: a remembered attempt is re-presented and resent on mount, so
  // each case starts on a clean device (no record from the previous case).
  try {
    window.localStorage.clear();
  } catch {
    /* no storage in this environment */
  }
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.sendAgentObservation.mockResolvedValue(deterministic);
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.prepareLessonShell.mockResolvedValue(
    ok({
      status: "ready",
      sessionId: "sess-1",
      lesson,
      stepIndex: guidedIndex,
      renderProfile: rp,
      agentic: { available: true, sessionRoute: "/api/tutor/agent/session" },
    }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mount() {
  await act(async () => {
    root.render(<Harness />);
  });
  await settle();
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(guided.id);
}

async function answer(response: Record<string, unknown>) {
  let out: unknown;
  await act(async () => {
    out = await view.answer(response, "tap");
  });
  await settle();
  return out;
}



describe("useLessonSession — the turn-in receipt travels at the top level of the answer (HW-DV1-1)", () => {
  const receipt = {
    scratchPadSessionId: "sp-1",
    recognitionId: "rec-1",
    artifactRevision: 2,
    receiptDigest: "a".repeat(64),
  };
  const workTurnIn = {
    contract: "work-turn-in/1",
    workMode: "show_work",
    strokesRef: { scratchPadSessionId: "sp-1", artifactRevision: 2 },
    confirmedAnswer: { value: "5/8", inputMode: "number_pad" },
    supported: true,
  };

  it("lifts scratchPad and workTurnIn out of the response onto the request", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("correct"));
    await mount();
    await answer({ text: "5/8", scratchPad: receipt, workTurnIn });
    const calls = api.answerLessonShellStep.mock.calls.map((c) => c[1] as Record<string, unknown>);
    expect(calls).toHaveLength(1);
    expect(calls[0].scratchPad).toEqual(receipt);
    expect(calls[0].workTurnIn).toEqual(workTurnIn);
    expect(calls[0].response).toEqual({ text: "5/8" });
  });

  it("a retry after a lost response resends the same receipt under the same attempt key", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict("correct"));
    await mount();
    expect(await answer({ text: "5/8", scratchPad: receipt })).toBeNull();
    expect(await answer({ text: "5/8", scratchPad: receipt })).not.toBeNull();
    const calls = api.answerLessonShellStep.mock.calls.map((c) => c[1] as Record<string, unknown>);
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].scratchPad).toEqual(receipt);
    expect(calls[1].response).toEqual({ text: "5/8" });
  });

  it("an answer without a turn-in sends neither field", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("correct"));
    await mount();
    await answer({ choiceIndex: 1 });
    const call = api.answerLessonShellStep.mock.calls[0][1] as Record<string, unknown>;
    expect(call).not.toHaveProperty("scratchPad");
    expect(call).not.toHaveProperty("workTurnIn");
    expect(call.response).toEqual({ choiceIndex: 1 });
  });
});
