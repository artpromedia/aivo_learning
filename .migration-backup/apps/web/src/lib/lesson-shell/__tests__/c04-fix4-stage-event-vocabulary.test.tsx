// @vitest-environment jsdom
/**
 * C04 fix 4 (defence in depth, verify-4 F1) — the shared hook's learner-event
 * sink posts CLIENT-vocabulary shell events only.
 *
 * The `/event` routes of both runtimes accept `CLIENT_SHELL_EVENT_TYPES` and
 * answer 400 `invalid_event` for a runtime-owned type; the durable sender
 * queues only NETWORK failures, so such a post was a guaranteed, silently
 * dropped 400. `stageEvent` used to forward whatever a component emitted
 * (`eventType: type as never`). It now refuses a type the wire would refuse
 * (dev warning, nothing sent) and forwards a client type verbatim.
 *
 * Same harness as answerRetryIdempotency.test.tsx (the REAL shared hook
 * against a mocked transport).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  CLIENT_SHELL_EVENT_TYPES,
  RUNTIME_OWNED_SHELL_EVENT_TYPES,
  shellEventRequestSchema,
  type Lesson,
  type RenderProfile,
  type Step,
} from "@aivo/lesson-shell";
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
const deterministic = ok({ kind: "deterministic", action: null, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 3 });

type View = ReturnType<typeof useLessonSession>;
let view: View;

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova" });
  return null;
}

let host: HTMLDivElement;
let root: Root;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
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
  warn.mockRestore();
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

async function mount() {
  await act(async () => {
    root.render(<Harness />);
  });
  await settle();
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(guided.id);
}

/** Bodies `stageEvent` handed to the durable sender, in order. */
function sentBodies(): Array<{ eventType: string; stepId?: string; payload?: Record<string, unknown>; clientEventId: string }> {
  return api.sendLessonShellEventDurable.mock.calls.map((c) => c[1] as { eventType: string; stepId?: string; payload?: Record<string, unknown>; clientEventId: string });
}

describe("useLessonSession.stageEvent — client vocabulary only (C04 fix 4)", () => {
  it("forwards a client-postable learner event verbatim, on the current step, with a namespace-valid key the wire schema accepts", async () => {
    await mount();
    const payload = { sceneId: "band-fracline-eighths", rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" };
    act(() => view.stageEvent("stage_help_request", payload));
    await settle();

    const sent = sentBodies();
    expect(sent).toHaveLength(1);
    expect(sent[0].eventType).toBe("stage_help_request");
    expect(sent[0].stepId).toBe(guided.id);
    expect(sent[0].payload).toEqual(payload);
    expect(shellEventRequestSchema.safeParse(sent[0]).success).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("never posts a runtime-owned type (the /event routes would answer 400 and the void would drop it): refused before the transport, with a dev warning", async () => {
    await mount();
    for (const type of RUNTIME_OWNED_SHELL_EVENT_TYPES) {
      act(() => view.stageEvent(type, { sceneId: "s", rung: 0, reason: "wrong_drop_auto_hint" }));
    }
    act(() => view.stageEvent("not_a_shell_event", { sceneId: "s" }));
    await settle();

    expect(api.sendLessonShellEventDurable).not.toHaveBeenCalled();
    expect(api.sendLessonShellEvent).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(RUNTIME_OWNED_SHELL_EVENT_TYPES.length + 1);
    const warned = warn.mock.calls.map((c) => String(c[0]));
    for (const type of RUNTIME_OWNED_SHELL_EVENT_TYPES) expect(warned.some((m) => m.includes(`"${type}"`)), type).toBe(true);
    expect(warned.some((m) => m.includes('"not_a_shell_event"'))).toBe(true);
    // The learner is not lied to either: nothing is queued as "saved later".
    expect(api.queueLessonShellExplainerEvent).not.toHaveBeenCalled();
  });

  it("every type in the client vocabulary goes through — the guard partitions exactly along CLIENT_SHELL_EVENT_TYPES", async () => {
    await mount();
    for (const type of CLIENT_SHELL_EVENT_TYPES) {
      act(() => view.stageEvent(type, { sceneId: "s" }));
    }
    await settle();
    const sent = sentBodies();
    expect(sent.map((b) => b.eventType)).toEqual([...CLIENT_SHELL_EVENT_TYPES]);
    for (const body of sent) expect(shellEventRequestSchema.safeParse(body).success, body.eventType).toBe(true);
    expect(new Set(sent.map((b) => b.clientEventId)).size).toBe(sent.length);
    expect(warn).not.toHaveBeenCalled();
  });
});
