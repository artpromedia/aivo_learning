// @vitest-environment jsdom
/**
 * P04 — the lesson COMPLETION recovers durably and honestly (the real hook,
 * a mocked transport).
 *
 * Nightly 35815707186 (android shard 1 job 107041748628, tablet job
 * 107051867848): the final Next led to "We couldn't save your lesson" and
 * the card stayed for 136 s / 15 min — the machine never retried by itself
 * on native, dropped the server's answer (only setErrorCode("save")), and
 * the screen promised a device save that did not exist. Pins:
 *
 *  1. a lost completion response while online is `retrying` (no device
 *     claim), the machine resends it by itself with back-off, and the
 *     server's replayed summary completes the lesson;
 *  2. with a durable intent store the intent is written BEFORE the request
 *     and read back → offline it is `queued`; nothing is resent while
 *     offline; the flip back online resends at once; the intent is cleared
 *     only after the server confirmed;
 *  3. "saved on this device" only from a read-back: a store that fails to
 *     hold the intent never yields `queued`;
 *  4. double tap / retry storm: "Try again" while a completion is on the
 *     wire joins it — ONE request;
 *  5. a retryable 409 session_changed is resent; a definitive 404 is
 *     `refused` and never auto-resent;
 *  6. the typed server failure's correlation id + SQLSTATE reach the view;
 *  7. `finishArmed` only from the server's completing verdict;
 *  8. after an app kill, the durable store's pending intent brings the
 *     finished lesson back — claimed again, never re-prepared over — and a
 *     definitive refusal drops the intent.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson, RenderProfile } from "@aivo/lesson-shell";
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
const lastIndex = lesson.steps.length - 1;
const lastStep = lesson.steps[lastIndex]!;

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
const notSaved = {
  status: "error" as const,
  error: {
    code: "SVC_500",
    message: "completion_not_saved",
    ref: "AIVO-LESSON-500",
    details: { error: "completion_not_saved", retryable: true, sessionId: "sess-1", correlationId: "3f1c9a52-7d7e-4c1b-9d1e-2b8f0a6c5e11", sqlstate: "23514" },
  },
};
const sessionChanged = {
  status: "error" as const,
  error: { code: "SVC_409", message: "session_changed", ref: "AIVO-LESSON-409", details: { error: "session_changed", retryable: true } },
};
const gone = { status: "error" as const, error: { code: "SVC_404", message: "Session not found", ref: "AIVO-LESSON-404", details: { error: "Session not found" } } };
const confirmed = ok({ sessionId: "sess-1", status: "COMPLETED", summary: { lesson: lesson.title, completed: true } as never });

const finalVerdict = async (_sessionId: string, input: { clientEventId: string }) =>
  ok({
    result: "correct",
    feedback: "Done!",
    revealHint: null,
    revealAnotherWay: null,
    masteryDelta: 5,
    starsDelta: 1,
    masteryEst: 60,
    stars: 3,
    advance: true,
    nextStepIndex: null,
    replacementSteps: null,
    completed: true,
    receipt: {
      kind: "lesson_shell_step" as const,
      receiptId: `row-${input.clientEventId}`,
      lessonSessionId: "sess-1",
      stepId: lastStep.id,
      attemptKey: input.clientEventId,
      clientEventId: `${input.clientEventId}:verdict`,
      eventType: "answer_correct",
      recordedAt: "2026-09-23T04:53:19.000Z",
    },
    replayed: false,
  });

type View = ReturnType<typeof useLessonSession>;
let view: View;
type IntentStore = { record: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn>; pending?: ReturnType<typeof vi.fn> };
let intentStore: IntentStore | undefined;

function Harness({ online }: { online: boolean }) {
  view = useLessonSession({
    learnerId: "l1",
    tutorSlug: "nova",
    connectivity: { online },
    ...(intentStore ? { completionIntentStore: intentStore as never } : {}),
  });
  return null;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  intentStore = undefined;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.sendAgentObservation.mockResolvedValue(ok({ kind: "deterministic", action: null, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 3 }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.answerLessonShellStep.mockImplementation(finalVerdict);
  api.prepareLessonShell.mockResolvedValue(
    ok({
      status: "ready",
      sessionId: "sess-1",
      lesson,
      stepIndex: lastIndex,
      renderProfile: rp,
      agentic: { available: true, sessionRoute: "/api/tutor/agent/session" },
    }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.useRealTimers();
  try {
    window.localStorage.clear();
  } catch {
    /* no storage in this environment */
  }
});

async function settle() {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

async function render(online: boolean) {
  await act(async () => {
    root.render(<Harness online={online} />);
  });
  await settle();
}

/** Prepare on the final step, answer it (server says completed), tap Next. */
async function finishOnLastStep(online: boolean) {
  await render(online);
  expect(view.status).toBe("inStep");
  expect(view.finishArmed).toBe(false);
  await act(async () => {
    await view.answer({ choiceIndex: 0 }, "tap");
  });
  await settle();
  expect(view.awaitingNext).toBe(true);
  expect(view.finishArmed, "armed only by the server's completing verdict").toBe(true);
  await act(async () => {
    view.next();
  });
  await settle();
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  await settle();
}

const completeCalls = () => api.completeLessonShellSession.mock.calls.length;

describe("useLessonSession — durable completion recovery (P04)", () => {
  it("a lost completion response while online is 'retrying' (no device claim) and the machine's own resend completes it", async () => {
    api.completeLessonShellSession.mockResolvedValueOnce(networkError).mockResolvedValue(confirmed);
    await finishOnLastStep(true);

    expect(view.status).toBe("completeError");
    expect(view.summary, "never a celebration before the server confirms").toBeNull();
    expect(view.completionSync).toMatchObject({ phase: "retrying", code: "NETWORK", retryable: true, savedOnDevice: false, attempts: 1 });
    expect(view.errorCode).toBe("save");
    expect(completeCalls()).toBe(1);

    await advance(1_999);
    expect(completeCalls(), "back-off: nothing before 2 s").toBe(1);
    await advance(10);
    expect(completeCalls()).toBe(2);
    expect(view.status).toBe("complete");
    expect(view.summary).toMatchObject({ completed: true });
    expect(view.completionSync).toBeNull();
    expect(view.errorCode).toBeNull();
  });

  it("offline with a durable intent: written BEFORE the request, 'queued', nothing resent offline, resent at once on reconnect, cleared after confirmation", async () => {
    intentStore = { record: vi.fn(async () => true), clear: vi.fn(async () => {}) };
    api.completeLessonShellSession.mockResolvedValueOnce(networkError).mockResolvedValue(confirmed);
    await finishOnLastStep(false);

    expect(intentStore.record).toHaveBeenCalledWith("sess-1");
    expect(intentStore.record.mock.invocationCallOrder[0]!).toBeLessThan(
      api.completeLessonShellSession.mock.invocationCallOrder[0]!,
    );
    expect(view.status).toBe("completeError");
    expect(view.completionSync).toMatchObject({ phase: "queued", savedOnDevice: true, retryable: true });
    expect(intentStore.clear).not.toHaveBeenCalled();

    await advance(5 * 60_000);
    expect(completeCalls(), "never resent while offline — the durable intent carries it").toBe(1);

    await render(true);
    await advance(1); // the next tick — no back-off after a reconnect
    expect(completeCalls(), "the flip back online resends at once").toBe(2);
    expect(view.status).toBe("complete");
    expect(intentStore.record).toHaveBeenCalledTimes(1);
    expect(intentStore.clear).toHaveBeenCalledWith("sess-1");
  });

  it("'saved on this device' only from a read-back: a store that cannot hold the intent never yields 'queued'", async () => {
    intentStore = { record: vi.fn(async () => false), clear: vi.fn(async () => {}) };
    api.completeLessonShellSession.mockResolvedValue(networkError);
    await finishOnLastStep(false);
    expect(view.completionSync).toMatchObject({ phase: "retrying", savedOnDevice: false });
  });

  it("a store that THROWS (the pre-fix SecureStore key refusal) degrades to no device claim, never a crash", async () => {
    intentStore = {
      record: vi.fn(async () => {
        throw new Error("Invalid key provided to SecureStore.");
      }),
      clear: vi.fn(async () => {}),
    };
    api.completeLessonShellSession.mockResolvedValueOnce(networkError).mockResolvedValue(confirmed);
    await finishOnLastStep(false);
    expect(view.completionSync).toMatchObject({ phase: "retrying", savedOnDevice: false });
    await render(true);
    await advance(1);
    expect(view.status).toBe("complete");
  });

  it("a double tap / retry storm while a completion is on the wire joins it — ONE request", async () => {
    let release: (v: unknown) => void = () => {};
    api.completeLessonShellSession
      .mockResolvedValueOnce(notSaved)
      .mockImplementationOnce(() => new Promise((r) => (release = r)));
    await finishOnLastStep(true);
    expect(view.completionSync).toMatchObject({ phase: "retrying", code: "SVC_500" });

    await advance(2_000); // the machine's own retry is now on the wire
    expect(completeCalls()).toBe(2);
    expect(view.completionSync?.inFlight).toBe(true);

    await act(async () => {
      view.retryCompletion();
      view.retryCompletion();
      view.retryCompletion();
    });
    await settle();
    expect(completeCalls(), "the taps joined the in-flight request").toBe(2);
    expect(view.status).toBe("saving");

    await act(async () => {
      release(confirmed);
    });
    await settle();
    expect(view.status).toBe("complete");
    expect(completeCalls()).toBe(2);
  });

  it("a retryable 409 session_changed is resent; a definitive 404 is 'refused' and never auto-resent", async () => {
    api.completeLessonShellSession.mockResolvedValueOnce(sessionChanged).mockResolvedValueOnce(gone);
    await finishOnLastStep(true);
    expect(view.completionSync).toMatchObject({ phase: "retrying", code: "SVC_409", reason: "session_changed" });

    await advance(2_000);
    expect(completeCalls()).toBe(2);
    expect(view.completionSync).toMatchObject({ phase: "refused", code: "SVC_404", retryable: false });

    await advance(10 * 60_000);
    expect(completeCalls(), "a refusal is never auto-resent").toBe(2);
    expect(view.status).toBe("completeError");
  });

  it("the typed server failure's correlation id and SQLSTATE reach the view (the first actual error, capturable)", async () => {
    api.completeLessonShellSession.mockResolvedValue(notSaved);
    await finishOnLastStep(true);
    expect(view.completionSync).toMatchObject({
      phase: "retrying",
      code: "SVC_500",
      reason: "completion_not_saved",
      correlationId: "3f1c9a52-7d7e-4c1b-9d1e-2b8f0a6c5e11",
      sqlstate: "23514",
    });
  });

  it("after an app kill, a lesson finished but never confirmed comes back — claimed again, never re-prepared, celebrated only from the server", async () => {
    // A fresh hook instance (the relaunched app) whose durable store still
    // holds the finished lesson's intent from before the kill.
    intentStore = {
      record: vi.fn(async () => true),
      clear: vi.fn(async () => {}),
      pending: vi.fn(async () => "sess-before-kill"),
    } as IntentStore;
    api.completeLessonShellSession.mockResolvedValueOnce(networkError).mockResolvedValue(
      ok({ sessionId: "sess-before-kill", status: "COMPLETED", summary: { lesson: lesson.title, completed: true } as never }),
    );
    await render(false); // relaunched while still offline

    expect(api.prepareLessonShell, "a finished lesson is never re-prepared over").not.toHaveBeenCalled();
    expect(api.completeLessonShellSession).toHaveBeenCalledWith("sess-before-kill");
    expect(view.sessionId).toBe("sess-before-kill");
    expect(view.status).toBe("completeError");
    expect(view.summary).toBeNull();
    expect(view.completionSync).toMatchObject({ phase: "queued", savedOnDevice: true, sessionId: "sess-before-kill" });

    await render(true); // connectivity returns
    await advance(1);
    expect(view.status).toBe("complete");
    expect(view.summary).toMatchObject({ completed: true });
    expect(intentStore.clear).toHaveBeenCalledWith("sess-before-kill");
    expect(completeCalls()).toBe(2);
  });

  it("no pending lesson → prepares as always; a refused completion drops its durable intent (it can never succeed)", async () => {
    intentStore = {
      record: vi.fn(async () => true),
      clear: vi.fn(async () => {}),
      pending: vi.fn(async () => null),
    } as IntentStore;
    api.completeLessonShellSession.mockResolvedValue(gone);
    await finishOnLastStep(true);
    expect(api.prepareLessonShell).toHaveBeenCalledTimes(1);
    expect(view.completionSync).toMatchObject({ phase: "refused", code: "SVC_404" });
    expect(intentStore.clear).toHaveBeenCalledWith("sess-1");
  });
});
