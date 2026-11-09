// @vitest-environment jsdom
/**
 * D01 §1 fix round 1 (verify-0 F6) — the shared hook's injected connectivity
 * seam (`options.connectivity`, C04's contract note for native).
 *
 * The REAL hook against a mocked transport. Pins:
 *
 *  1. with the injected signal reading offline, a lost answer response is
 *     "awaiting verification" (never the online failure), and the flip back
 *     online resends the SAME attempt key from the hook itself — the server
 *     then lands the verdict; exactly two sends, one key;
 *  2. with the injected signal reading online, the same loss is the
 *     retryable failure that waits for the learner (no auto resend);
 *  3. a definitive refusal (404) is never auto-resent by a connectivity flip;
 *  4. the injected signal replaces the window `online` / `offline` events
 *     entirely (the native runtime has no such events; a web build that
 *     injects one must not read two sources).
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
// learning-svc through the BFF: the session is gone for good.
const bff404 = {
  status: "error" as const,
  error: { code: "SVC_404", message: "Not found", ref: "AIVO-LESSON-404", details: { error: "session_not_found" } },
};
const deterministic = ok({ kind: "deterministic", action: null, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 3 });

function receiptFor(clientEventId: string) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: `row-${clientEventId}`,
    lessonSessionId: "sess-1",
    stepId: guided.id,
    attemptKey: clientEventId,
    clientEventId: `${clientEventId}:verdict`,
    eventType: "answer_correct",
    recordedAt: "2026-09-22T00:00:00.000Z",
  };
}

const serverCorrect = async (_sessionId: string, input: { clientEventId: string }) =>
  ok({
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
    receipt: receiptFor(input.clientEventId),
    replayed: false,
  });

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness({ online }: { online: boolean }) {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova", connectivity: { online } });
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
  try {
    window.localStorage.clear();
  } catch {
    /* no storage in this environment */
  }
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function render(online: boolean) {
  await act(async () => {
    root.render(<Harness online={online} />);
  });
  await settle();
}

async function mount(online: boolean) {
  await render(online);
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

function answerCalls(): Array<{ clientEventId: string; stepId: string }> {
  return api.answerLessonShellStep.mock.calls.map((c) => c[1] as { clientEventId: string; stepId: string });
}

describe("useLessonSession — injected connectivity (D01 §1 F6, the native seam)", () => {
  it("offline by the injected signal: a lost response is 'awaiting', and the flip back online resends the SAME key from the hook itself", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementation(serverCorrect);
    await mount(false);
    expect(view.online).toBe(false);

    const first = await answer({ choiceIndex: 1 });
    expect(first).toBeNull();
    expect(view.attemptSync?.phase, "F6: with the injected signal reading offline the loss is awaiting, never the online failure").toBe("awaiting");
    expect(answerCalls()).toHaveLength(1);

    await render(true);
    await settle();
    expect(view.online).toBe(true);
    const calls = answerCalls();
    expect(calls, "the hook's own reconnect effect resends the waiting attempt").toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].stepId).toBe(guided.id);
    expect(view.attemptSync?.phase).toBe("committed");
    expect(view.attemptSync && view.attemptSync.phase === "committed" ? view.attemptSync.receiptId : null).toBe(`row-${calls[0].clientEventId}`);
    expect(view.errorCode).toBeNull();
  });

  it("online by the injected signal: the same loss is the retryable failure that waits for the learner (no auto resend)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementation(serverCorrect);
    await mount(true);
    await answer({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("failed");
    expect(view.attemptSync && view.attemptSync.phase === "failed" ? view.attemptSync.retryable : null).toBe(true);

    // A re-render with the signal unchanged resends nothing.
    await render(true);
    await settle();
    expect(answerCalls()).toHaveLength(1);

    // The learner's own "Try again" resends the SAME key.
    await act(async () => {
      await view.retryAnswer();
    });
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(view.attemptSync?.phase).toBe("committed");
  });

  it("a definitive refusal (404 session gone) is never auto-resent by a connectivity flip", async () => {
    api.answerLessonShellStep.mockResolvedValue(bff404);
    await mount(true);
    await answer({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("failed");
    expect(view.attemptSync && view.attemptSync.phase === "failed" ? view.attemptSync.retryable : null).toBe(false);

    await render(false);
    await settle();
    await render(true);
    await settle();
    expect(answerCalls(), "no same-key loop from the reconnect for a refusal the server will give again").toHaveLength(1);
  });

  it("the injected signal replaces the window online/offline events entirely", async () => {
    await mount(true);
    await act(async () => {
      window.dispatchEvent(new Event("offline"));
    });
    await settle();
    expect(view.online, "a window 'offline' event must not override the injected signal").toBe(true);

    await render(false);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await settle();
    expect(view.online, "a window 'online' event must not override the injected signal").toBe(false);
  });

  // Fix 2 (verify-1 R1): the reconnect rule is ONE rule in the hook for both surfaces — a retryable
  // loss that landed while online (the native outbox was still empty: the failure itself was the first
  // sign) is resent with the SAME key once the signal has flipped offline and back, exactly as a
  // waiting attempt is. The native screen keeps no second copy of this rule.
  it("R1 (injected signal): an online retryable loss → signal offline → signal online: the hook resends the SAME key and the verdict lands", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementation(serverCorrect);
    await mount(true);
    await answer({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("failed");
    expect(view.attemptSync && view.attemptSync.phase === "failed" ? view.attemptSync.retryable : null).toBe(true);
    expect(answerCalls()).toHaveLength(1);

    await render(false);
    await settle();
    expect(view.online).toBe(false);
    expect(answerCalls(), "going offline sends nothing").toHaveLength(1);

    await render(true);
    await settle();
    const calls = answerCalls();
    expect(calls, "the flip back online resends the retryable loss from the hook itself").toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(view.attemptSync?.phase).toBe("committed");
    expect(view.attemptSync && view.attemptSync.phase === "committed" ? view.attemptSync.receiptId : null).toBe(`row-${calls[0].clientEventId}`);
    expect(view.errorCode).toBeNull();
  });

  it("R1 guard: a 409 key refusal (the hook dropped the key) is never auto-resent by a connectivity flip", async () => {
    api.answerLessonShellStep.mockResolvedValue({
      status: "error" as const,
      error: {
        code: "SVC_409",
        message: "Conflict",
        ref: "AIVO-LESSON-409",
        details: { error: "attempt_key_collision", retryable: false, attemptKey: "k-spent" },
      },
    });
    await mount(true);
    await answer({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("failed");
    expect(view.attemptSync && view.attemptSync.phase === "failed" ? view.attemptSync.code : null).toBe("attempt_key_collision");

    await render(false);
    await settle();
    await render(true);
    await settle();
    expect(answerCalls(), "the fresh-key retry is the learner's own tap, never the reconnect's").toHaveLength(1);
  });
});
