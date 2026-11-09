// @vitest-environment jsdom
/**
 * C04 — useLessonSession keeps ONE attempt key across transport retries and
 * cites the SERVER's receipt; deferred agent observations are retried
 * without duplicating actions.
 *
 * The REAL hook (shared by web and the mobile super-app) against a mocked
 * transport. Pins:
 *
 *  1. a lost answer response (transport error) followed by a resubmission
 *     of the SAME response sends the SAME clientEventId, so the server
 *     replays instead of scoring twice; the verdict then lands normally;
 *  2. a DIFFERENT response after the failure is a new attempt (new key);
 *     a resubmission after a landed verdict is a new attempt too;
 *  3. the server's 409 idempotency_key_reused rebinds: the next submission
 *     mints a fresh key;
 *  4. the observation cites the receipt the SERVER returned (including its
 *     canonical receiptId), never a client-constructed one when one exists;
 *     a runtime without receipts still gets `<key>:verdict`;
 *  5. an observation whose delivery dies on the network is retried before
 *     the next observation under the same receipt, and a decision replayed
 *     under the same decisionId is applied once.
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

import { clientTimingForStep, prepareResolverErrorAction, useLessonSession } from "../useLessonSession";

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

function answerCalls(): Array<{ clientEventId: string; stepId: string; response: Record<string, unknown> }> {
  return api.answerLessonShellStep.mock.calls.map((c) => c[1] as { clientEventId: string; stepId: string; response: Record<string, unknown> });
}

function observations(): Array<{ receipt: Record<string, unknown> }> {
  return api.sendAgentObservation.mock.calls.map((c) => (c[2] as { observation: { receipt: Record<string, unknown> } }).observation);
}

describe("useLessonSession — one attempt key per attempt across transport retries (C04)", () => {
  it("resends the SAME key when the same response is retried after a lost response, then lands the verdict", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict("correct"));
    await mount();

    const first = await answer({ choiceIndex: 1 });
    expect(first).toBeNull();
    expect(view.errorCode).toBe("answer");
    expect(view.phase).toBe("idle");

    const second = await answer({ choiceIndex: 1 });
    expect(second).not.toBeNull();
    expect(view.errorCode).toBeNull();
    expect(view.phase).toBe("right");

    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].stepId).toBe(guided.id);
  });

  it("a retry after an honest answer_not_saved failure (500) keeps the key; the server's replay is accepted like an original", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_500", message: "answer_not_saved", ref: "x", details: { error: "answer_not_saved", retryable: true } } })
      .mockImplementationOnce(serverVerdict("correct", true));
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const replayed = (await answer({ choiceIndex: 1 })) as { replayed?: boolean } | null;
    expect(replayed?.replayed).toBe(true);
    expect(view.phase).toBe("right");
    const calls = answerCalls();
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
  });

  it("a DIFFERENT response after the failure is a new attempt; a resubmission after a landed verdict is a new attempt", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(networkError)
      .mockImplementationOnce(serverVerdict("incorrect"))
      .mockImplementationOnce(serverVerdict("correct"));
    await mount();

    await answer({ choiceIndex: 0 });
    await answer({ choiceIndex: 2 }); // changed their mind: a new attempt
    expect(view.phase).toBe("wrong");
    await answer({ choiceIndex: 2 }); // same response, but AFTER a verdict: a new attempt
    expect(view.phase).toBe("right");

    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(3);
  });

  it("rebinds after the server refuses the key as already spent (409 idempotency_key_reused)", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_409", message: "idempotency_key_reused", ref: "x", details: { error: "idempotency_key_reused" } } })
      .mockImplementationOnce(serverVerdict("correct"));
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    expect(await answer({ choiceIndex: 1 })).not.toBeNull();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys[1]).not.toBe(keys[0]);
  });
});

describe("useLessonSession — live support feedback and answer timing", () => {
  it("does not send a second support request while one is pending", async () => {
    await mount();
    let resolveSupport!: (value: unknown) => void;
    api.sendLessonShellEvent.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSupport = resolve;
      }),
    );

    let firstRequest!: Promise<unknown>;
    await act(async () => {
      firstRequest = view.stuck();
      await Promise.resolve();
    });
    expect(view.supportPending).toBe("hint");

    let secondResult: unknown;
    await act(async () => {
      secondResult = await view.anotherWay();
    });
    expect(secondResult).toBeNull();
    expect(api.sendLessonShellEvent).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSupport(ok({ support: { kind: "hint", text: "Look at the first part." } }));
      await firstRequest;
    });
    expect(view.supportPending).toBeNull();
    expect(api.sendLessonShellEvent).toHaveBeenCalledTimes(1);
  });

  it("reports unavailable, failed, and offline support without claiming success", async () => {
    await mount();

    api.sendLessonShellEvent.mockResolvedValueOnce(ok({ support: null }));
    await act(async () => {
      await view.anotherWay();
    });
    expect(view.supportNotice).toEqual({ control: "another_way", kind: "none_available" });

    api.sendLessonShellEvent.mockResolvedValueOnce(networkError);
    await act(async () => {
      await view.stuck();
    });
    expect(view.supportNotice).toEqual({ control: "hint", kind: "failed" });

    await act(async () => {
      window.dispatchEvent(new Event("offline"));
    });
    api.sendLessonShellEvent.mockResolvedValueOnce(networkError);
    await act(async () => {
      await view.anotherWay();
    });
    expect(view.supportNotice).toEqual({ control: "another_way", kind: "offline" });
  });

  it("sends bounded integer clientMs only when the step-start timestamp exists", async () => {
    expect(clientTimingForStep(null, 10_000)).toEqual({});
    expect(clientTimingForStep(0, 4_000_000)).toEqual({ clientMs: 3_600_000 });
    expect(clientTimingForStep(2_000, 1_000)).toEqual({ clientMs: 0 });

    const originalNow = Date.now;
    try {
      Date.now = () => 10_000;
      api.answerLessonShellStep.mockImplementation(serverVerdict("correct"));
      await mount();
      Date.now = () => 12_345;
      await answer({ choiceIndex: 1 });
      expect(answerCalls()[0]).toMatchObject({ clientMs: 2_345 });
    } finally {
      Date.now = originalNow;
    }
  });
});

describe("prepare resolver error actions", () => {
  it.each([
    "assignment_not_found",
    "objective_unconfirmed",
    "not_in_cohort",
    "holiday_item_not_found",
    "holiday_plan_not_active",
    "content_quarantined",
  ] as const)("returns back for %s", (code) => {
    expect(prepareResolverErrorAction(code)).toBe("back");
  });

  it("returns retry only for lesson generation being unavailable", () => {
    expect(prepareResolverErrorAction("lesson_generation_unavailable")).toBe("retry");
    expect(prepareResolverErrorAction("prepare")).toBeNull();
  });
});

describe("useLessonSession — the observation cites the server's receipt (C04)", () => {
  it("uses the receipt the answer response carried, with its canonical receiptId", async () => {
    api.answerLessonShellStep.mockImplementation(serverVerdict("correct"));
    await mount();
    await answer({ choiceIndex: 1 });
    const key = answerCalls()[0].clientEventId;
    expect(observations()).toHaveLength(1);
    expect(observations()[0].receipt).toEqual({
      kind: "lesson_shell_step",
      lessonSessionId: "sess-1",
      stepId: guided.id,
      clientEventId: `${key}:verdict`,
      receiptId: `row-${key}`,
    });
  });

  it("a replayed verdict (lost response, then retry) yields ONE receipt cited by the observation", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict("correct", true));
    await mount();
    await answer({ choiceIndex: 1 });
    await answer({ choiceIndex: 1 });
    const key = answerCalls()[0].clientEventId;
    expect(observations()).toHaveLength(1);
    expect(observations()[0].receipt).toMatchObject({ receiptId: `row-${key}`, clientEventId: `${key}:verdict` });
  });

  it("falls back to <key>:verdict only when the runtime returned no receipt", async () => {
    api.answerLessonShellStep.mockResolvedValue(verdict("correct"));
    await mount();
    await answer({ choiceIndex: 1 });
    const key = answerCalls()[0].clientEventId;
    expect(observations()[0].receipt).toEqual({
      kind: "lesson_shell_step",
      lessonSessionId: "sess-1",
      stepId: guided.id,
      clientEventId: `${key}:verdict`,
    });
  });
});

describe("useLessonSession — deferred observation delivery (C04)", () => {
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

  it("retries a network-dead observation before the next one, under the same receipt, and applies the decision once", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect")).mockImplementationOnce(serverVerdict("correct"));
    // First delivery dies on the network; the retry (and the second step's own
    // observation) succeed. The server replays d-1 for the retried receipt.
    api.sendAgentObservation
      .mockResolvedValueOnce(networkError)
      .mockResolvedValueOnce(scaffold("d-1", true))
      .mockResolvedValueOnce(scaffold("d-2"));
    await mount();

    await answer({ choiceIndex: 0 });
    expect(view.phase).toBe("wrong");
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    const firstKey = answerCalls()[0].clientEventId;
    expect(view.agentStatus).toBeNull();

    await answer({ choiceIndex: 1 });
    await settle();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(3);
    const receipts = observations().map((o) => o.receipt.receiptId);
    // Delivery order: the deferred first observation is retried FIRST, then the new one.
    expect(receipts[0]).toBe(`row-${firstKey}`);
    expect(receipts[1]).toBe(`row-${firstKey}`);
    expect(receipts[2]).toBe(`row-${answerCalls()[1].clientEventId}`);
    // d-1 was requested for the guided step; when it lands the learner has
    // answered correctly but is still ON that step (awaiting Next), so the
    // scaffold decision applies once. d-2 is a distinct decision for the
    // same step and applies too — never the same decisionId twice.
    expect(view.agentStatus?.kind).toBe("insert_scaffold");
  });

  it("drops an observation the server refuses (non-network error) instead of retrying it forever", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect")).mockImplementationOnce(serverVerdict("correct"));
    api.sendAgentObservation
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_422", message: "unverified_observation", ref: "x" } })
      .mockResolvedValueOnce(deterministic);
    await mount();
    await answer({ choiceIndex: 0 });
    await answer({ choiceIndex: 1 });
    await settle();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    const receipts = observations().map((o) => o.receipt.receiptId);
    expect(new Set(receipts).size).toBe(2);
  });

  it("flushes deferred observations on reconnect", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect"));
    api.sendAgentObservation.mockResolvedValueOnce(networkError).mockResolvedValueOnce(deterministic);
    await mount();
    await answer({ choiceIndex: 0 });
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await settle();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    const receipts = observations().map((o) => o.receipt.receiptId);
    expect(receipts[1]).toBe(receipts[0]);
  });
});

describe("useLessonSession — C04 fix 1: the attempt key survives a client restart", () => {
  it("a fresh hook instance on the same session resends the key of the attempt whose response was lost, and clears it once the verdict lands", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError).mockImplementationOnce(serverVerdict("correct"));
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const lostKey = answerCalls()[0].clientEventId;

    // App restart: unmount, then a brand-new hook instance resumes the same
    // session (prepare returns "sess-1" again) on the same step. D01 fix 6:
    // the new instance re-presents the remembered attempt and, being online,
    // resends it ITSELF — the same key, so the server replays or commits ONE
    // attempt (the learner's own resubmission of the same work would bind to
    // the same key just the same).
    act(() => root.unmount());
    root = createRoot(host);
    await mount();
    await settle();

    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey); // the SAME attempt, not attempt #2
    expect(answerCalls()[1].response).toEqual({ choiceIndex: 1 });
    expect(view.attemptSync?.phase).toBe("committed");
    expect(window.localStorage.getItem(pendingAttemptStorageKey("l1"))).toBeNull(); // spent

    // A later attempt (verdict landed → next step) is a fresh key again.
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("correct"));
    act(() => view.next());
    await settle();
    await answer({ choiceIndex: 0 });
    expect(answerCalls()[2].clientEventId).not.toBe(lostKey);
  });

  it("after a restart a DIFFERENT response is a new attempt, and a key spent elsewhere (409) is dropped from the device", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(networkError);
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    const lostKey = answerCalls()[0].clientEventId;
    expect(JSON.parse(window.localStorage.getItem(pendingAttemptStorageKey("l1"))!)["sess-1"].clientEventId).toBe(lostKey);

    // D01 fix 6: the restarted instance resends the remembered key itself (queued before the mount).
    api.answerLessonShellStep.mockResolvedValueOnce({ status: "error" as const, error: { code: "SVC_409", message: "idempotency_key_reused", ref: "x", details: { error: "idempotency_key_reused" } } });
    act(() => root.unmount());
    root = createRoot(host);
    await mount();
    await settle();

    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(lostKey);
    expect(view.attemptSync?.phase).toBe("failed");
    expect(window.localStorage.getItem(pendingAttemptStorageKey("l1"))).toBeNull();

    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("correct"));
    await answer({ choiceIndex: 0 });
    expect(answerCalls()[2].clientEventId).not.toBe(lostKey);
  });

  it("a 409 attempt_key_collision (receipt slot pre-empted) rebinds like a reused key", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce({ status: "error" as const, error: { code: "attempt_key_collision", message: "collides", ref: "x", retryable: false } })
      .mockImplementationOnce(serverVerdict("correct"));
    await mount();
    expect(await answer({ choiceIndex: 1 })).toBeNull();
    await answer({ choiceIndex: 1 });
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).not.toBe(answerCalls()[0].clientEventId);
  });
});

describe("useLessonSession — C04 fix 1: deferred observations back off on a server retry hint", () => {
  it("a 429 carrying retryAfterMs is neither dropped nor retried before it is due, then flushes on reconnect under the same receipt", async () => {
    api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect")).mockImplementationOnce(serverVerdict("correct"));
    api.sendAgentObservation
      .mockResolvedValueOnce({ status: "error" as const, error: { code: "SVC_429", message: "rate_limited", ref: "x", details: { retryAfterMs: 60_000 } } })
      .mockResolvedValue(deterministic);
    await mount();

    await answer({ choiceIndex: 0 });
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    const first = observations()[0].receipt.receiptId;

    await answer({ choiceIndex: 1 });
    await settle();
    // Not due yet: only the NEW observation went out; the throttled one is kept.
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
    expect(observations()[1].receipt.receiptId).not.toBe(first);

    const realNow = Date.now;
    Date.now = () => realNow() + 61_000;
    try {
      await act(async () => {
        window.dispatchEvent(new Event("online"));
      });
      await settle();
    } finally {
      Date.now = realNow;
    }
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(3);
    expect(observations()[2].receipt.receiptId).toBe(first);
  });
});
