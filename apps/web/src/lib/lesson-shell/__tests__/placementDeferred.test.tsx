// @vitest-environment jsdom
/**
 * Onboarding decision 5 — a `placement_deferred` prepare SERVES the lesson.
 *
 * The REAL useLessonSession against a mocked transport (the same harness as
 * lessonContinuity.test.tsx). Pins:
 *   1. `placement_deferred` starts the lesson exactly like `ready` (status
 *      inStep, no gate card) — the web and mobile shells share this hook, so
 *      a gate card here would rebuild the dead end the state removes;
 *   2. the hook opts into the status (`acceptsStatuses`), and the server's
 *      `placementDeferral` block reaches the view verbatim — on
 *      `placement_deferred` or on the `ready` fallback a server sends a
 *      client that did not opt in — so a screen can say honestly that the
 *      level is not measured yet;
 *   3. an ordinary `ready` carries no deferral, and `baseline_required` is
 *      still a gate.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson } from "@aivo/lesson-shell";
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
  getLessonShellTaskSupportState: vi.fn(),
  dual: vi.fn(),
  pendingLessonShellEventCount: vi.fn(),
  subscribeLessonShellOutbox: vi.fn(),
}));
vi.mock("@/lib/api/lesson-shell", () => api);
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

import { useLessonSession } from "../useLessonSession";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const ok = <T,>(data: T) => ({ status: "success" as const, data });

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;

const DEFERRAL = {
  state: "deferred",
  reason: "bank_cannot_measure_grade",
  enrolledGrade: "Grade 9",
  entryLevel: "9",
  retry: "when_bank_covers_grade",
  deferredAt: "2026-11-05T10:00:00.000Z",
} as const;

const SERVED = { sessionId: "sess-1", lesson, stepIndex: 0, renderProfile: null };

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.getLessonShellTaskSupportState.mockResolvedValue(ok({}));
  api.dual.mockResolvedValue({ status: "error", error: { code: "unavailable" } });
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.openAgentSession.mockResolvedValue(ok({ sessionId: "agent-1", tutorKey: "nova" }));
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue({ sent: 0, kept: 0 });
  api.pendingLessonShellEventCount.mockImplementation(() => 0);
  api.subscribeLessonShellOutbox.mockImplementation(() => () => {});
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function mount() {
  await act(async () => {
    root.render(<Harness />);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useLessonSession — placement_deferred serves the lesson", () => {
  it("opts into the status, then starts the served lesson like ready with the deferral block, no gate card", async () => {
    api.prepareLessonShell.mockResolvedValue(ok({ status: "placement_deferred", ...SERVED, placementDeferral: DEFERRAL }));
    await mount();
    expect(api.prepareLessonShell.mock.calls[0]![0]).toMatchObject({ acceptsStatuses: ["placement_deferred", "resume_unavailable"] });
    expect(view.status).toBe("inStep");
    expect(view.systemState).toBeNull();
    expect(view.step?.id).toBe(lesson.steps[0].id);
    expect(view.placementDeferral).toEqual(DEFERRAL);
  });

  it("opts into resume_unavailable and exposes the server's refusal reason", async () => {
    const refusal = {
      requestedSessionId: "old-session",
      reason: "expired",
      recovery: { action: "start_fresh" },
    } as const;
    api.prepareLessonShell.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { code: "resume_unavailable", resumeUnavailable: refusal } },
    });
    await mount();
    expect(api.prepareLessonShell.mock.calls[0]![0]).toMatchObject({
      acceptsStatuses: ["placement_deferred", "resume_unavailable"],
    });
    expect(view.status).toBe("error");
    expect(view.resumeUnavailable).toEqual(refusal);
  });

  it("keeps the not-resumed outcome from a ready fallback", async () => {
    const resumeOutcome = { requestedSessionId: "old-session", status: "not_resumed", reason: "expired" } as const;
    api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", ...SERVED, resumeOutcome }));
    await mount();
    expect(view.resumeOutcome).toEqual(resumeOutcome);
  });

  it("starts fresh without resending the refused resume id", async () => {
    api.prepareLessonShell
      .mockResolvedValueOnce({
        status: "error",
        error: {
          code: "SVC_409",
          details: {
            code: "resume_unavailable",
            resumeUnavailable: {
              requestedSessionId: "old-session",
              reason: "not_found",
              recovery: { action: "start_fresh" },
            },
          },
        },
      })
      .mockResolvedValueOnce(ok({ status: "ready", ...SERVED }));
    await mount();
    await act(async () => {
      view.start({ startFresh: true });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.prepareLessonShell).toHaveBeenCalledTimes(2);
    expect(api.prepareLessonShell.mock.calls[1]![0]).toMatchObject({ startFresh: true });
    expect(api.prepareLessonShell.mock.calls[1]![0].resumeSessionId).toBeUndefined();
    expect(view.status).toBe("inStep");
  });

  it("an ordinary ready serve carries no deferral; a ready serve WITH the block keeps it; baseline_required stays a gate", async () => {
    api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", ...SERVED }));
    await mount();
    expect(view.status).toBe("inStep");
    expect(view.placementDeferral).toBeNull();

    // The server's fallback for a client that did not opt in: same block on `ready`.
    act(() => root.unmount());
    root = createRoot(host);
    api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", ...SERVED, placementDeferral: DEFERRAL }));
    await mount();
    expect(view.status).toBe("inStep");
    expect(view.placementDeferral).toEqual(DEFERRAL);

    act(() => root.unmount());
    root = createRoot(host);
    api.prepareLessonShell.mockResolvedValue(ok({ status: "baseline_required", stateContext: { subject: "Math" } }));
    await mount();
    expect(view.status).toBe("systemState");
    expect(view.systemState).toBe("baseline_required");
    expect(view.placementDeferral).toBeNull();
  });
});
