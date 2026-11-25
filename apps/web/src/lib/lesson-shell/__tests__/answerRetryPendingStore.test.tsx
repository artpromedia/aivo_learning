// @vitest-environment jsdom
/**
 * C04 fix 3 — the attempt key survives an app restart on a runtime WITHOUT
 * window.localStorage (React Native / the mobile super-app, which consumes
 * this same module): the hook takes an injected `pendingAttemptStore`.
 *
 * The REAL hook against a mocked transport, with `window.localStorage`
 * removed for every test here. Pins:
 *  1. with an injected key-value store, a fresh hook instance after a lost
 *     response resends the SAME key (attempt #1, not #2) and the record is
 *     cleared once the verdict lands;
 *  2. without any store the hook still answers and never throws (the
 *     documented degrade: only the in-memory key covers the instance);
 *  3. a store whose reads/writes reject degrades the same way — the
 *     in-instance retry still reuses the key and the verdict lands.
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
import { PENDING_ATTEMPT_STORAGE_KEY, createKeyValuePendingAttemptStore, type PendingAttemptStore } from "../pendingAttemptStore";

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

function receiptFor(clientEventId: string) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: `row-${clientEventId}`,
    lessonSessionId: "sess-1",
    stepId: guided.id,
    attemptKey: clientEventId,
    clientEventId: `${clientEventId}:verdict`,
    eventType: "answer_correct",
    recordedAt: "2026-09-21T00:00:00.000Z",
  };
}

function serverVerdict() {
  return async (_sessionId: string, input: { clientEventId: string }) =>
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
}

/** The SecureStore-shaped device storage the mobile app injects (async, survives "process" restarts here as a Map). */
function deviceKv() {
  const map = new Map<string, string>();
  return {
    map,
    async getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    async setItem(k: string, v: string) {
      map.set(k, v);
    },
    async removeItem(k: string) {
      map.delete(k);
    },
  };
}

type View = ReturnType<typeof useLessonSession>;
let view: View;
let storeForHarness: PendingAttemptStore | undefined;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova", pendingAttemptStore: storeForHarness });
  return null;
}

let host: HTMLDivElement;
let root: Root;
let originalLocalStorage: PropertyDescriptor | undefined;

beforeEach(() => {
  // React Native: `window` exists, `window.localStorage` does not.
  originalLocalStorage = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", { configurable: true, value: undefined });
  expect(window.localStorage).toBeUndefined();

  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  storeForHarness = undefined;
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
  if (originalLocalStorage) Object.defineProperty(window, "localStorage", originalLocalStorage);
  else delete (window as unknown as { localStorage?: unknown }).localStorage;
});

async function settle() {
  await act(async () => {
    await Promise.resolve();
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

async function answer(response: Record<string, unknown>, opts?: Parameters<View["answer"]>[2]) {
  let out: unknown;
  await act(async () => {
    out = await view.answer(response, "tap", opts);
  });
  await settle();
  return out;
}

function answerCalls(): Array<{ clientEventId: string }> {
  return api.answerLessonShellStep.mock.calls.map((c) => c[1] as { clientEventId: string });
}

function answerBodies(): Array<Record<string, unknown>> {
  return api.answerLessonShellStep.mock.calls.map((c) => c[1] as Record<string, unknown>);
}

/** App kill + relaunch: a brand-new hook instance over the SAME device storage. */
async function relaunch() {
  act(() => root.unmount());
  root = createRoot(host);
  await mount();
}

describe("useLessonSession — C04 fix 3: the attempt key survives an app restart without localStorage", () => {
  it("restores typed studio data on retry while the wire response stays empty", async () => {
    const kv = deviceKv();
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    const studio = {
      contract: "aivo.studio-response.v1" as const,
      taskId: "choose-answer.s1.hash",
      version: 1,
      baseRevision: 0,
      response: { action: "mark" as const, selectedIds: ["option:1"] },
    };
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict());
    await mount();

    expect(await answer({}, { studio })).toBeNull();
    expect(answerBodies()[0]?.response).toEqual({});
    expect(answerBodies()[0]?.studio).toEqual(studio);
    expect(Object.keys(answerBodies()[0]?.response as Record<string, unknown>).some((key) => key.startsWith("__"))).toBe(false);
    for (const body of answerBodies()) {
      expect(body).not.toHaveProperty("transfer");
      expect(body).not.toHaveProperty("hintLevel");
      expect(body).not.toHaveProperty("revisions");
    }
    const record = JSON.parse(kv.map.get(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)!) as Record<string, unknown>;
    expect(record.studio).toEqual(studio);
    expect(record.input).not.toContain("__studio");

    storeForHarness = createKeyValuePendingAttemptStore(kv);
    await relaunch();
    await settle();
    expect(answerBodies()[1]?.response).toEqual({});
    expect(answerBodies()[1]?.studio).toEqual(studio);
    expect(answerBodies()[1]?.clientEventId).toBe(answerBodies()[0]?.clientEventId);
    expect(JSON.stringify(answerBodies()[1])).not.toMatch(/__studio|__learnerWork/);
  });

  it("restores typed learner work on retry without encoding it in response", async () => {
    const kv = deviceKv();
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    const work = {
      binding: { planVersion: 0 },
      baseRevision: 1,
      value: {
        contractVersion: "learner-work/v1",
        disposition: "response",
        responseMode: "type",
        parts: [{ kind: "typed_step", id: "generated-line-1", text: "4" }],
        stimulus: null,
      },
    } as NonNullable<import("@aivo/lesson-shell/client").AnswerRequest["work"]>;
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict());
    await mount();

    expect(await answer({}, { work })).toBeNull();
    expect(answerBodies()[0]?.response).toEqual({});
    expect(answerBodies()[0]?.work).toEqual(work);
    expect(JSON.stringify(answerBodies()[0])).not.toMatch(/__studio|__learnerWork/);

    storeForHarness = createKeyValuePendingAttemptStore(kv);
    await relaunch();
    await settle();
    expect(answerBodies()[1]?.response).toEqual({});
    expect(answerBodies()[1]?.work).toEqual(work);
    expect(answerBodies()[1]?.clientEventId).toBe(answerBodies()[0]?.clientEventId);
  });

  it("with an injected key-value store, a fresh instance resends the key of the attempt whose response was lost, and clears it once the verdict lands", async () => {
    const kv = deviceKv();
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict());
    await mount();

    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const lostKey = answerCalls()[0].clientEventId;
    expect(lostKey).toMatch(/^[^\s:]{1,128}$/);
    // Remembered on the device BEFORE the request went out.
    expect(JSON.parse(kv.map.get(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)!).clientEventId).toBe(lostKey);

    // The process dies; a new hook instance (new store instance, same device storage) resumes on the same step.
    // D01 fix 6: the new instance re-presents the remembered attempt and, being online, resends it
    // ITSELF under the same key (the learner's own resubmission of the same work binds to it just the same).
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    await relaunch();
    await settle();
    await settle();

    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey); // the SAME attempt, not attempt #2
    expect(view.attemptSync?.phase).toBe("committed");
    await settle();
    expect(kv.map.has(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`)).toBe(false); // spent

    // After the verdict (next step) a new attempt mints a fresh key.
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict());
    act(() => view.next());
    await settle();
    await answer({ choiceIndex: 0 });
    expect(answerCalls()[2].clientEventId).not.toBe(lostKey);
  });

  it("after a relaunch a DIFFERENT response is a new attempt, and a key the server refuses (409) is dropped from the device", async () => {
    const kv = deviceKv();
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const lostKey = answerCalls()[0].clientEventId;

    // D01 fix 6: the relaunched instance resends the remembered key itself (queued before the relaunch).
    api.answerLessonShellStep.mockResolvedValueOnce({
      status: "error" as const,
      error: { code: "SVC_409", message: "idempotency_key_reused", ref: "x", details: { error: "idempotency_key_reused" } },
    });
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    await relaunch();
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey);
    expect(view.attemptSync?.phase).toBe("failed");
    await settle();
    expect(kv.map.size).toBe(0);

    api.answerLessonShellStep.mockImplementationOnce(serverVerdict());
    await answer({ choiceIndex: 0 });
    expect(answerCalls()[2].clientEventId).not.toBe(lostKey);

    // A relaunch with a different response is a new attempt, never the old key.
    storeForHarness = createKeyValuePendingAttemptStore(kv);
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await relaunch();
    expect(await answer({ choiceIndex: 2 })).toBeNull();
    expect(answerCalls()[3].clientEventId).not.toBe(lostKey);
  });

  it("without any store the hook still answers and never throws (only the in-memory key covers the instance)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict());
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const key = answerCalls()[0].clientEventId;
    // The in-instance retry still reuses the key.
    expect(await answer({ choiceIndex: 1 })).not.toBeNull();
    expect(answerCalls()[1].clientEventId).toBe(key);
  });

  it("a store whose reads and writes reject degrades to the in-memory key: the in-instance retry reuses it and the verdict lands", async () => {
    storeForHarness = {
      read: () => Promise.reject(new Error("native module unavailable")),
      write: () => Promise.reject(new Error("native module unavailable")),
    };
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict());
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const key = answerCalls()[0].clientEventId;
    expect(await answer({ choiceIndex: 1 })).not.toBeNull();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(key);
  });
});
