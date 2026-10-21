// @vitest-environment jsdom
/**
 * C04 verifier probes (round 1) — when the shared hook may and may not
 * reuse the pending attempt key.
 *
 *   1. Hint count is attempt METADATA, not scoped input: a learner who
 *      opens a hint between a lost response and the retry of the SAME
 *      response is still retrying attempt #1 — the same key goes out.
 *   2. A device-remembered attempt belongs to its step: when the app
 *      restarts and resume lands on a LATER step (the lost response had in
 *      fact committed server-side and advanced the cursor), the first
 *      answer on that step is a NEW attempt with a NEW key — the stale key
 *      must not be reused for a different step's input.
 *   3. A 409 step_out_of_order (the key is NOT spent) keeps the key, so the
 *      same resubmission after resync still replays, never re-scores.
 *
 * Same harness as answerRetryIdempotency.test.tsx (the REAL shared hook
 * against a mocked transport).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { pendingAttemptStorageKey } from "../pendingAttemptStore";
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
const afterGuided = lesson.steps[guidedIndex + 1]!;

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

function serverVerdict(result: "correct" | "incorrect", replayed = false) {
  return async (_sessionId: string, input: { clientEventId: string; stepId: string }) =>
    ok({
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
      receipt: {
        kind: "lesson_shell_step" as const,
        receiptId: `row-${input.clientEventId}`,
        lessonSessionId: "sess-1",
        stepId: input.stepId,
        attemptKey: input.clientEventId,
        clientEventId: `${input.clientEventId}:verdict`,
        eventType: result === "correct" ? "answer_correct" : "answer_incorrect",
        recordedAt: "2026-09-21T00:00:00.000Z",
      },
      replayed,
    });
}

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;

function prepared(stepIndex: number) {
  return ok({
    status: "ready",
    sessionId: "sess-1",
    lesson,
    stepIndex,
    renderProfile: rp,
    agentic: { available: true, sessionRoute: "/api/tutor/agent/session" },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.sendAgentObservation.mockResolvedValue(deterministic);
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.prepareLessonShell.mockResolvedValue(prepared(guidedIndex));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  window.localStorage.clear();
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function mount(expectStepId: string) {
  await act(async () => {
    root.render(<Harness />);
  });
  await settle();
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(expectStepId);
}

async function answer(response: Record<string, unknown>, opts?: { hintsUsed?: number }) {
  let out: unknown;
  await act(async () => {
    out = await view.answer(response, "tap", opts);
  });
  await settle();
  return out;
}

function answerCalls(): Array<{ clientEventId: string; stepId: string; hintsUsed: number; response: Record<string, unknown> }> {
  return api.answerLessonShellStep.mock.calls.map((c) => c[1] as { clientEventId: string; stepId: string; hintsUsed: number; response: Record<string, unknown> });
}

describe("useLessonSession — attempt key rebinding edges (C04 probe)", () => {
  it("a hint opened between a lost response and the retry of the same response does NOT rebind: same key, hint count travels as metadata", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict("correct", true));
    await mount(guided.id);
    expect(await answer({ choiceIndex: 1 }, { hintsUsed: 0 })).toBeNull();
    const landed = (await answer({ choiceIndex: 1 }, { hintsUsed: 1 })) as { replayed?: boolean } | null;
    expect(landed?.replayed).toBe(true);
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[0].hintsUsed).toBe(0);
    expect(calls[1].hintsUsed).toBe(1);
  });

  it("after a restart that resumes on a LATER step, the first answer there is a new attempt with a new key (the remembered key belongs to the earlier step)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(guided.id);
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const lostKey = answerCalls()[0].clientEventId;
    expect(JSON.parse(window.localStorage.getItem(pendingAttemptStorageKey("l1"))!)["sess-1"].clientEventId).toBe(lostKey);

    // The lost response had in fact committed: resume lands one step later.
    act(() => root.unmount());
    root = createRoot(host);
    api.prepareLessonShell.mockResolvedValue(prepared(guidedIndex + 1));
    await mount(afterGuided.id);

    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("correct"));
    await answer({ choiceIndex: 1 });
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].stepId).toBe(afterGuided.id);
    expect(calls[1].clientEventId).not.toBe(lostKey);
    // The stale record was replaced/cleared, never left pointing at the old step.
    const store = JSON.parse(window.localStorage.getItem(pendingAttemptStorageKey("l1")) ?? "{}");
    expect(store["sess-1"]?.clientEventId).not.toBe(lostKey);
  });

  it("a 409 step_out_of_order does not spend the key: the same resubmission later reuses it", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce({ status: "error" as const, error: { code: "SVC_409", message: "step_out_of_order", ref: "x", details: { error: "step_out_of_order" } } })
      .mockImplementationOnce(serverVerdict("correct"));
    await mount(guided.id);
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    expect(await answer({ choiceIndex: 1 })).not.toBeNull();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });
});
