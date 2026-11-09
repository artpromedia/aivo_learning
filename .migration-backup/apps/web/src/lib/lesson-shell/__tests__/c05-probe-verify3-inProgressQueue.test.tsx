// @vitest-environment jsdom
/**
 * C05 verifier probe (verify-3) — a 202 `in_progress` on one receipt must
 * neither hammer the server before its `retryAfterMs` nor hold the NEXT
 * observation of the same session hostage to its poll loop.
 *
 * Today `deliverObservation` (useLessonSession.ts, the `in_progress` branch)
 * calls `defer()` WITHOUT the clamped delay (so the entry has no `notBefore`)
 * and sleeps inside the delivery. `observeForAgent` chains
 * `flushDeferredObservations().then(() => deliverObservation(next))`, and the
 * flush re-sends every entry that has no future `notBefore` at once. So when
 * the learner answers again while a receipt is in progress:
 *
 *   F2a the deferred receipt is re-delivered IMMEDIATELY (its 5 s hint is
 *       ignored — the server is polled early);
 *   F2b the learner's NEW receipt is delivered only after that poll loop
 *       ends (≤ 4 × 5 s + the final lease wait) — its decision arrives tens
 *       of seconds late, usually as stale_step.
 *
 * Both pins are the requirement (one durable effect AND one timely client
 * action per receipt; the server's back-off hint honoured). Same harness as
 * agentDecisionRetry.test.tsx (the REAL shared hook against a mocked
 * transport), with the clock and timers faked together so `notBefore`
 * arithmetic is deterministic. Expected RED until the 202 branch defers with
 * the clamped delay and re-delivers from a timer instead of sleeping inside
 * the per-session queue — see C05-verify-3.md F1.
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

const scaffold = (decisionId: string) =>
  ok({
    kind: "action",
    action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
    effect: "insert_beat",
    reason: null,
    rung: "full",
    seq: 1,
    latencyMs: 5,
    decisionId,
    replayed: false,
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
  api.answerLessonShellStep.mockResolvedValue(incorrectVerdict);
});

afterEach(() => {
  vi.useRealTimers();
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
    await Promise.resolve();
  });
}

const receiptOf = (call: unknown[]) =>
  (call[2] as { observation: { receipt: { clientEventId: string } } }).observation.receipt.clientEventId;

/** The server: the FIRST receipt it sees stays in progress (5 s hint, the
 *  poll ceiling); every other receipt decides at once. */
function serverWithStuckFirstReceipt() {
  let stuck: string | null = null;
  api.sendAgentObservation.mockImplementation(async (...call: unknown[]) => {
    const receipt = receiptOf(call);
    if (stuck === null) stuck = receipt;
    if (receipt === stuck) return inProgress("d-stuck", 5_000);
    return scaffold(`d-${receipt}`);
  });
  return () => stuck;
}

describe("useLessonSession — C05 verify-3 probe: a 202 on one receipt must not delay or hammer the session's other deliveries", () => {
  it("F2a the deferred receipt is NOT re-delivered before its retryAfterMs when the learner answers again", async () => {
    const stuck = serverWithStuckFirstReceipt();
    await mountAndPrepare();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    // Answer #1 → receipt R1 → 202 (retry after 5 s).
    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    const r1 = stuck()!;
    expect(r1).toBeTruthy();

    // 1 s later the learner tries the step again with a DIFFERENT response
    // (a new attempt key → a new receipt R2).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    await act(async () => {
      await view.answer({ choiceIndex: 2 }, "tap");
    });
    await flush();
    const r1Deliveries = api.sendAgentObservation.mock.calls.filter((c) => receiptOf(c) === r1).length;
    expect(r1Deliveries, "R1 was polled again only 1 s into its 5 s back-off hint").toBe(1);
  });

  it("F2b the learner's NEW receipt is delivered within the delivery floor, not after the stuck receipt's poll loop", async () => {
    const stuck = serverWithStuckFirstReceipt();
    await mountAndPrepare();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    await act(async () => {
      await view.answer({ choiceIndex: 0 }, "tap");
    });
    await flush();
    expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
    const r1 = stuck()!;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    await act(async () => {
      await view.answer({ choiceIndex: 2 }, "tap");
    });
    await flush();
    // Within the 250 ms delivery floor the new receipt must be on the wire.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    await flush();
    const receipts = api.sendAgentObservation.mock.calls.map(receiptOf);
    const others = receipts.filter((r) => r !== r1);
    expect(others.length, `only R1 (${r1}) was delivered; the new receipt is queued behind its poll loop: ${JSON.stringify(receipts)}`).toBe(1);
    // …and its decision was applied once, on the step it was made for.
    expect(view.revealedHints).toEqual(["Count up from 3."]);
    expect(view.agentStatus?.kind).toBe("insert_scaffold");
  });
});
