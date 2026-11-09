// @vitest-environment jsdom
/**
 * C04 verifier probe — deferred observation delivery must cover every
 * TRANSIENT failure class, not only a thrown fetch.
 *
 * The transport maps an HTTP failure to `SVC_<status>` (lib/api/lesson-shell
 * jsonCall) and a thrown fetch to `NETWORK`. A tutor-svc 5xx (the service
 * restarting, its own write failing, a gateway 502/504) and a 429 are as
 * transient as a dead socket: the observation carries a receipt the server
 * dedupes on, so re-delivery is safe and dropping it loses the agent
 * observation — the audit's "silently ignores the failed agent observation".
 * A definitive 4xx refusal (403, 404, 422 unverified_observation) must still
 * be dropped, not retried forever.
 *
 * Same harness as answerRetryIdempotency.test.tsx (the REAL shared hook
 * against a mocked transport).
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
const svcError = (code: string, message = code) => ({ status: "error" as const, error: { code, message, ref: `AIVO-LESSON-${code}` } });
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

function serverVerdict(result: "correct" | "incorrect") {
  return async (_sessionId: string, input: { clientEventId: string }) =>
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
      receipt: receiptFor(input.clientEventId),
      replayed: false,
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
}

async function answer(response: Record<string, unknown>) {
  await act(async () => {
    await view.answer(response, "tap");
  });
  await settle();
}

function receipts(): string[] {
  return api.sendAgentObservation.mock.calls.map((c) => (c[2] as { observation: { receipt: { receiptId: string } } }).observation.receipt.receiptId);
}

describe("useLessonSession — deferred observation delivery covers transient HTTP failures (C04 probe)", () => {
  for (const code of ["SVC_500", "SVC_502", "SVC_503", "SVC_504", "SVC_429"]) {
    it(`retries an observation whose delivery failed with ${code} before the next observation, under the same receipt`, async () => {
      api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect")).mockImplementationOnce(serverVerdict("correct"));
      api.sendAgentObservation.mockResolvedValueOnce(svcError(code)).mockResolvedValue(deterministic);
      await mount();

      await answer({ choiceIndex: 0 });
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(1);
      const firstReceipt = receipts()[0];

      await answer({ choiceIndex: 1 });
      await settle();
      const seen = receipts();
      expect(seen.length, `deliveries after a ${code}: ${JSON.stringify(seen)}`).toBe(3);
      expect(seen[1]).toBe(firstReceipt); // the deferred one is retried first…
      expect(seen[2]).not.toBe(firstReceipt); // …then the new observation
    });
  }

  for (const code of ["SVC_403", "SVC_404", "SVC_422"]) {
    it(`drops an observation the server definitively refused (${code})`, async () => {
      api.answerLessonShellStep.mockImplementationOnce(serverVerdict("incorrect")).mockImplementationOnce(serverVerdict("correct"));
      api.sendAgentObservation.mockResolvedValueOnce(svcError(code)).mockResolvedValue(deterministic);
      await mount();
      await answer({ choiceIndex: 0 });
      await answer({ choiceIndex: 1 });
      await settle();
      expect(api.sendAgentObservation).toHaveBeenCalledTimes(2);
      expect(new Set(receipts()).size).toBe(2);
    });
  }
});
