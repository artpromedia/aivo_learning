// @vitest-environment jsdom
/**
 * D01 §1 fix round 6 (verify-5 F3) — the awaiting state survives a remount
 * of the shared hook, on the NATIVE device-record path (an async SecureStore-
 * shaped store injected through `pendingAttemptStore`, the injected
 * `connectivity` signal — the seam apps/mobile/TutorStage uses).
 *
 * The REAL hook against a mocked transport. Pins:
 *
 *  1. an attempt lost while offline, then an app restart (a fresh hook
 *     instance over the SAME device store, still offline): the new instance
 *     re-presents the attempt as `awaiting` (`savedOnDevice: true`) without
 *     sending anything; the flip back online resends the SAME key from the
 *     hook itself; the verdict lands; the record is spent;
 *  2. restarted ONLINE: the resend goes out at once (no flip needed), and a
 *     replayed verdict reads as committed + `replayed`;
 *  3. a record for ANOTHER step (the lesson moved on server-side) is not
 *     re-presented and nothing is sent;
 *  4. a record without the request metadata (written before fix 6) is not
 *     re-presented and nothing is sent on the learner's behalf — but their
 *     own resubmission of the same work still rebinds the SAME key (C04);
 *  5. a live tap that lands while the device record is still being read
 *     (real SecureStore latency) wins: the remembered attempt never
 *     overwrites the live one, and the key is still the same;
 *  6. (fix 7, verify-6 F1) the hydrated attempt carries `restored: true`
 *     (no renderer of the new instance holds its snapshot, so the card
 *     presents it whatever the scene's ownership); the mark survives the
 *     hook's OWN resends of the same key (the reconnect, `retryAnswer`) and
 *     is dropped the moment a renderer sends the same work itself — same
 *     key throughout (C04), never on a fresh attempt.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import {
  PENDING_ATTEMPT_STORAGE_KEY,
  createKeyValuePendingAttemptStore,
  type PendingAttemptKeyValueStore,
  type PendingAttemptStore,
} from "../pendingAttemptStore";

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

const serverCorrect =
  (replayed = false) =>
  async (_sessionId: string, input: { clientEventId: string }) =>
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
      replayed,
    });

/** A SecureStore-shaped async device store, with an optional gate on reads (real native latency). */
function deviceStore(): PendingAttemptKeyValueStore & { map: Map<string, string>; readGate: Promise<void> | null } {
  const map = new Map<string, string>();
  const kv = {
    map,
    readGate: null as Promise<void> | null,
    async getItem(k: string) {
      if (kv.readGate) await kv.readGate;
      return map.has(k) ? map.get(k)! : null;
    },
    async setItem(k: string, v: string) {
      map.set(k, v);
    },
    async removeItem(k: string) {
      map.delete(k);
    },
  };
  return kv;
}

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness({ online, store }: { online: boolean; store: PendingAttemptStore }) {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova", connectivity: { online }, pendingAttemptStore: store });
  return null;
}

let host: HTMLDivElement;
let root: Root;
let device: ReturnType<typeof deviceStore>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  device = deviceStore();
  api.answerLessonShellStep.mockReset();
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.sendAgentObservation.mockResolvedValue(deterministic);
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: rp }));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

async function render(online: boolean) {
  const store = createKeyValuePendingAttemptStore(device);
  await act(async () => {
    root.render(<Harness online={online} store={store} />);
  });
  await settle();
}

async function mount(online: boolean) {
  await render(online);
  await settle();
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(guided.id);
}

/** App restart: a brand-new hook instance over the SAME device store. */
async function restart(online: boolean) {
  act(() => root.unmount());
  root = createRoot(host);
  await mount(online);
}

async function answer(response: Record<string, unknown>) {
  let out: unknown;
  await act(async () => {
    out = await view.answer(response, "voice", { hintsUsed: 1 });
  });
  await settle();
  return out;
}

type Call = { clientEventId: string; stepId: string; response: Record<string, unknown>; inputMode: string; hintsUsed: number };
const answerCalls = (): Call[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as Call);
const deviceRecord = () => device.map.get(`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`) ?? null;

describe("useLessonSession — fix 6: the awaiting attempt survives an app restart (native device-record path)", () => {
  it("lost offline → restart (still offline) → re-presented as awaiting, nothing sent → online → the hook resends the SAME key itself → committed, record spent", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(false);
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    expect(view.attemptSync?.phase).toBe("awaiting");
    const lostKey = answerCalls()[0].clientEventId;
    // The device record carries the request metadata (not part of the key's binding).
    const record = JSON.parse(deviceRecord()!) as { clientEventId: string; inputMode: string; hintsUsed: number };
    expect(record).toMatchObject({ clientEventId: lostKey, inputMode: "voice", hintsUsed: 1 });

    await restart(false);
    expect(view.attemptSync, "the new instance re-presents the remembered attempt, honestly").toMatchObject({
      phase: "awaiting",
      attemptKey: lostKey,
      stepId: guided.id,
      savedOnDevice: true,
    });
    expect(answerCalls(), "offline: nothing is sent").toHaveLength(1);
    expect(view.errorCode).toBeNull();

    api.answerLessonShellStep.mockImplementation(serverCorrect());
    await render(true);
    await settle();
    const calls = answerCalls();
    expect(calls, "the reconnect effect resends the remembered attempt").toHaveLength(2);
    expect(calls[1].clientEventId).toBe(lostKey);
    expect(calls[1].stepId).toBe(guided.id);
    expect(calls[1].response).toEqual({ choiceIndex: 1 });
    expect(calls[1].inputMode, "the same input mode the learner used").toBe("voice");
    expect(calls[1].hintsUsed).toBe(1);
    expect(view.attemptSync?.phase).toBe("committed");
    expect(view.attemptSync && view.attemptSync.phase === "committed" ? view.attemptSync.receiptId : null).toBe(`row-${lostKey}`);
    expect(deviceRecord(), "the record is spent once the verdict lands").toBeNull();
  });

  it("restarted ONLINE: the resend goes out at once (no flip), and a verdict the server already committed replays as 'already saved'", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(false);
    await answer({ choiceIndex: 1 });
    const lostKey = answerCalls()[0].clientEventId;

    api.answerLessonShellStep.mockImplementation(serverCorrect(true));
    await restart(true);
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(lostKey);
    expect(view.attemptSync).toMatchObject({ phase: "committed", attemptKey: lostKey, replayed: true });
    expect(new Set(calls.map((c) => c.clientEventId)).size, "one attempt key, never a second attempt").toBe(1);
  });

  it("a record for another step is left alone: nothing re-presented, nothing sent", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(false);
    await answer({ choiceIndex: 1 });
    expect(deviceRecord()).not.toBeNull();

    // The lesson moved on elsewhere: the session resumes on the NEXT step.
    api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex + 1, renderProfile: rp }));
    act(() => root.unmount());
    root = createRoot(host);
    await render(true);
    await settle();
    expect(view.status).toBe("inStep");
    expect(view.step?.id).toBe(lesson.steps[guidedIndex + 1].id);
    expect(view.attemptSync).toBeNull();
    expect(answerCalls()).toHaveLength(1);
  });

  it("a record without the request metadata (pre-fix-6) is not resent on the learner's behalf, but their own resubmission still rebinds the SAME key (C04)", async () => {
    const lostKey = "k-legacy";
    device.map.set(
      `${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`,
      JSON.stringify({ stepId: guided.id, input: `{"response":{"choiceIndex":1},"stepId":"${guided.id}"}`, clientEventId: lostKey, savedAt: Date.now() }),
    );
    api.answerLessonShellStep.mockImplementation(serverCorrect());
    await mount(true);
    await settle();
    expect(view.attemptSync, "nothing is claimed about an attempt the device cannot describe").toBeNull();
    expect(answerCalls()).toHaveLength(0);

    await answer({ choiceIndex: 1 });
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].clientEventId).toBe(lostKey);
    expect(view.attemptSync?.phase).toBe("committed");
  });

  it("a DEFINITIVE refusal (409 step_out_of_order) marks the record refused: a restart re-presents nothing and resends nothing, yet the key stays bound for the learner's own resubmission (C04)", async () => {
    const bff409 = {
      status: "error" as const,
      error: { code: "SVC_409", message: "Conflict", ref: "AIVO-LESSON-409", details: { error: "step_out_of_order" } },
    };
    api.answerLessonShellStep.mockResolvedValueOnce(bff409);
    await mount(true);
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    expect(view.attemptSync).toMatchObject({ phase: "failed", retryable: false });
    const lostKey = answerCalls()[0].clientEventId;
    await settle();
    const record = JSON.parse(deviceRecord()!) as { clientEventId: string; refused?: boolean };
    expect(record.clientEventId, "the key stays bound (C04: a 409 step_out_of_order does not spend it)").toBe(lostKey);
    expect(record.refused, "…but the record remembers the definitive refusal").toBe(true);

    api.answerLessonShellStep.mockImplementation(serverCorrect());
    await restart(true);
    await settle();
    expect(view.attemptSync, "a refused attempt is never re-presented as awaiting").toBeNull();
    expect(answerCalls(), "nothing resent by itself").toHaveLength(1);

    // The learner's own resubmission of the same work is still attempt #1 (the same key).
    await answer({ choiceIndex: 1 });
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey);
    expect(view.attemptSync?.phase).toBe("committed");
    expect(deviceRecord()).toBeNull();
  });

  it("a live tap that lands while the device record is still being read wins: the remembered attempt never overwrites it, and the key is the same", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(false);
    await answer({ choiceIndex: 1 });
    const lostKey = answerCalls()[0].clientEventId;

    // Restart with the device read held open (real SecureStore latency).
    let releaseRead: () => void = () => {};
    device.readGate = new Promise<void>((r) => {
      releaseRead = r;
    });
    act(() => root.unmount());
    root = createRoot(host);
    api.answerLessonShellStep.mockImplementation(serverCorrect());
    await render(true);
    expect(view.status).toBe("inStep");
    expect(view.attemptSync, "the record has not been read yet").toBeNull();

    // The learner taps the same answer before the read resolves (the tap's own
    // read of the record is queued behind the gate too — C04 rebind).
    const tap = act(async () => {
      await view.answer({ choiceIndex: 1 }, "voice", { hintsUsed: 1 });
    });
    device.readGate = null;
    releaseRead();
    await tap;
    await settle();
    await settle();
    const calls = answerCalls();
    // The lost send before the restart, then exactly ONE more: the tap's — the
    // remembered attempt was not resent on top of it.
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId, "the tap rebound the SAME key (C04)").toBe(lostKey);
    expect(calls[1].response).toEqual({ choiceIndex: 1 });
    expect(view.attemptSync).toMatchObject({ phase: "committed", attemptKey: lostKey });
    expect(deviceRecord()).toBeNull();
    // Nothing follows: no late hydration re-presents or resends the spent attempt.
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(view.attemptSync?.phase).toBe("committed");
  });

  it("fix 7: the hydrated attempt is marked `restored`; the hook's own resends keep the mark, a renderer's own send of the same work drops it — one key throughout", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount(false);
    await answer({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("awaiting");
    expect(view.attemptSync, "an ordinary attempt never carries the mark").not.toHaveProperty("restored");
    const lostKey = answerCalls()[0].clientEventId;

    // Restart still offline: re-presented as awaiting AND marked restored.
    await restart(false);
    expect(view.attemptSync).toMatchObject({ phase: "awaiting", attemptKey: lostKey, savedOnDevice: true, restored: true });
    expect(answerCalls()).toHaveLength(1);

    // The flip online: the hook's own resend (the reconnect) — lost again while online → failed, still restored.
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await render(true);
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey);
    expect(view.attemptSync).toMatchObject({ phase: "failed", attemptKey: lostKey, retries: 1, retryable: true, restored: true });

    // The card's "Try again" (`retryAnswer`) is the hook's own resend too: the mark stays.
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await act(async () => {
      await view.retryAnswer();
    });
    await settle();
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId).toBe(lostKey);
    expect(view.attemptSync).toMatchObject({ phase: "failed", retries: 2, restored: true });

    // A renderer sending the SAME work itself holds the snapshot again: same key (C04), mark dropped.
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await answer({ choiceIndex: 1 });
    expect(answerCalls()).toHaveLength(4);
    expect(answerCalls()[3].clientEventId, "the same work is still the same attempt").toBe(lostKey);
    expect(view.attemptSync).toMatchObject({ phase: "failed", attemptKey: lostKey, retries: 3 });
    expect(view.attemptSync, "the renderer owns its own snapshot again").not.toHaveProperty("restored");

    // And the mark never comes back on its own: the next hook resend of that key is unmarked, and the verdict commits once.
    api.answerLessonShellStep.mockImplementation(serverCorrect());
    await act(async () => {
      await view.retryAnswer();
    });
    await settle();
    expect(answerCalls()).toHaveLength(5);
    expect(new Set(answerCalls().map((c) => c.clientEventId)).size, "one attempt key across the restart, three losses and the commit").toBe(1);
    expect(view.attemptSync).toMatchObject({ phase: "committed", attemptKey: lostKey });
    expect(view.attemptSync).not.toHaveProperty("restored");
    expect(deviceRecord()).toBeNull();
  });
});
