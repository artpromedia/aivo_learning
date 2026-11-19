// @vitest-environment jsdom
/**
 * useLessonSession — switch_modality / present_surface wiring end to end
 * (design: AIVO Learner Shell spec §2; GAP TAP-12).
 *
 * The REAL hook runs against a mocked transport. Pins:
 *
 *  1. an accepted auditory switch_modality re-presents the CURRENT step
 *     (presentation.autoReadAloud) and the EXISTING auto read-aloud effect
 *     — the exact mechanism renderProfile.readAloudAuto uses — speaks the
 *     step once (the `speak` option is the mocked TTS boundary; there is
 *     no second TTS path to trigger);
 *  2. agentStatus is set for the applied action (the status line's only
 *     source), and stays NULL for an engine refusal — a refused switch is
 *     never announced;
 *  3. an applied present_surface sets view.agentSurface; the unrenderable
 *     "partial" sets nothing and stays silent (nothing mounted = nothing
 *     announced).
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
  // RT D1 sync chip source: an empty queue and an inert subscription keep
  // the honest sync state at its resting "synced" for these suites.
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

function decision(action: Record<string, unknown>) {
  return ok({ kind: "action", action, effect: null, reason: null, rung: "policy", seq: 1, latencyMs: 5 });
}

const correctVerdict = ok({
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
});

type View = ReturnType<typeof useLessonSession>;
let view: View;
const speak = vi.fn();

function Harness() {
  view = useLessonSession({ learnerId: "l1", tutorSlug: "nova", speak });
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
  api.answerLessonShellStep.mockResolvedValue(correctVerdict);
  api.closeAgentSession.mockResolvedValue(ok({ status: "closed", sessionId: "agent-1" }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function mountAndPrepare() {
  await act(async () => {
    root.render(<Harness />);
  });
  // Flush prepare + agent open promise chains.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(view.status).toBe("inStep");
  expect(view.step?.id).toBe(guided.id);
}

async function answerAndDeliverDecision() {
  await act(async () => {
    await view.answer({ choiceIndex: 1 }, "tap");
  });
  // The fire-and-forget observation resolves and the decision applies.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useLessonSession — break and return synchronization", () => {
  it("reuses the event id on retry and reports queued and confirmed transitions", async () => {
    await mountAndPrepare();
    api.sendLessonShellEventDurable.mockReset();
    api.sendLessonShellEventDurable
      .mockResolvedValueOnce({ status: "error", error: { code: "NETWORK" } })
      .mockResolvedValueOnce(ok({ queued: true }))
      .mockResolvedValueOnce(ok({ accepted: true, queued: false }));
    expect(view.breakSync).toBeUndefined();
    await act(async () => { await view.startBreak(); });
    expect(view.breakSync).toBe("failed");
    await act(async () => { await view.startBreak(); });
    expect(view.breakSync).toBe("queued");
    expect(view.breaks).toBe(1);
    const first = api.sendLessonShellEventDurable.mock.calls[0][1];
    const retry = api.sendLessonShellEventDurable.mock.calls[1][1];
    expect(retry.clientEventId).toBe(first.clientEventId);
    expect(first.eventType).toBe("break_started");
    await act(async () => { await view.endBreak(); });
    expect(view.breakSync).toBe("confirmed");
    const end = api.sendLessonShellEventDurable.mock.calls[2][1];
    expect(end.eventType).toBe("break_ended");
    expect(end.clientEventId).not.toBe(first.clientEventId);
  });

  it("exposes an uncertain pause without closing the agent", async () => {
    await mountAndPrepare();
    api.closeAgentSession.mockClear();
    api.pauseLessonShellSession.mockResolvedValueOnce({ status: "error", error: { code: "NETWORK" } });
    let result: Awaited<ReturnType<View["exitAndSave"]>> | undefined;
    await act(async () => { result = await view.exitAndSave(); });
    expect(result).toEqual({ state: "uncertain" });
    expect(view.saveForReturn).toEqual({ state: "uncertain" });
    expect(api.closeAgentSession).not.toHaveBeenCalled();
  });
});

describe("useLessonSession — applied switch_modality (auditory)", () => {
  it("re-presents the step and the EXISTING auto read-aloud effect speaks it once", async () => {
    api.sendAgentObservation.mockResolvedValue(decision({ kind: "switch_modality", modality: "auditory" }));
    await mountAndPrepare();
    // No auto read-aloud before: the flag is off and nothing is presented.
    expect(speak).not.toHaveBeenCalled();

    await answerAndDeliverDecision();

    // The CURRENT step was swapped for the re-presented copy…
    expect(view.step?.id).toBe(guided.id);
    expect(view.step?.presentation).toEqual({ modality: "auditory", autoReadAloud: true });
    // …and the one existing read-aloud mechanism spoke it exactly once
    // (guided has no readAloud script, so the prompt itself is the text).
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(guided.prompt);
    expect(api.sendLessonShellEventDurable).not.toHaveBeenCalledWith("sess-1", expect.objectContaining({ eventType: "read_aloud_requested" }), expect.anything());
    // The status line announces the applied action (spec §2).
    expect(view.agentStatus?.kind).toBe("switch_modality");
  });

  it("stays silent on an engine refusal — no status, no re-presentation, no speech", async () => {
    api.sendAgentObservation.mockResolvedValue(decision({ kind: "switch_modality", modality: "kinesthetic" }));
    await mountAndPrepare();
    await answerAndDeliverDecision();

    expect(view.step?.presentation).toBeUndefined();
    expect(view.agentStatus).toBeNull();
    expect(speak).not.toHaveBeenCalled();
  });

  it("records an explicit unscoped read-aloud as a stimulus request", async () => {
    await mountAndPrepare();
    act(() => view.readAloud(guided.prompt));
    expect(speak).toHaveBeenCalledWith(guided.prompt, undefined);
    expect(api.sendLessonShellEventDurable).toHaveBeenCalledWith("sess-1", expect.objectContaining({
      eventType: "read_aloud_requested", stepId: guided.id, payload: { scope: "stimulus" },
    }), expect.anything());
  });
});

describe("useLessonSession — applied present_surface", () => {
  it("exposes the existing operation only for the identical pending answer", async () => {
    await mountAndPrepare();
    let release!: (value: typeof correctVerdict) => void;
    api.answerLessonShellStep.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    let sending!: ReturnType<View["answer"]>;
    await act(async () => {
      sending = view.answer({ choiceIndex: 0 }, "tap");
      await vi.waitFor(() => expect(api.answerLessonShellStep).toHaveBeenCalled());
    });
    const operation = api.answerLessonShellStep.mock.calls[0][1].clientEventId;
    expect(await view.pendingAttemptCommandId({ choiceIndex: 0 })).toBe(operation);
    expect(await view.pendingAttemptCommandId({ choiceIndex: 1 })).toBeNull();
    await act(async () => { release(correctVerdict); await sending; });
  });

  it("does not install an unscoped pilot verdict into the legacy score or feedback", async () => {
    await mountAndPrepare();
    const mastery = view.masteryEst;
    await act(async () => { await expect(view.answer({ choiceIndex: 0 }, "tap", { commandId: "pilot-operation" })).rejects.toThrow("conflict"); });
    expect(view.awaitingNext).toBe(false);
    expect(view.masteryEst).toBe(mastery);
    expect(view.feedback).toBeNull();
    expect(view.lastAnswer).toBeNull();
  });
  const spec = { prompt: "Pick one", choices: [{ id: "a", label: "A" }] };

  it("sets view.agentSurface and announces through agentStatus; dismiss returns to the step", async () => {
    api.sendAgentObservation.mockResolvedValue(
      decision({ kind: "present_surface", surface_type: "choice_grid", spec }),
    );
    await mountAndPrepare();
    await answerAndDeliverDecision();

    expect(view.agentSurface).toEqual({ surfaceType: "choice_grid", spec, binding: { sessionId: view.sessionId, problemId: guided.id, revision: view.planVersion ?? 0 } });
    expect(view.agentStatus?.kind).toBe("present_surface");

    // "Back to my step": the same untouched step is back on stage.
    act(() => view.dismissAgentSurface());
    expect(view.agentSurface).toBeNull();
    expect(view.step?.id).toBe(guided.id);
  });

  it("an unrenderable type mounts nothing and stays silent (partial, no announce)", async () => {
    api.sendAgentObservation.mockResolvedValue(
      decision({ kind: "present_surface", surface_type: "graph", spec: { prompt: "Look" } }),
    );
    await mountAndPrepare();
    await answerAndDeliverDecision();

    expect(view.agentSurface).toBeNull();
    expect(view.agentStatus).toBeNull();
  });

  it("a capture-type surface without recorded consent never mounts (consent_required, silent)", async () => {
    api.sendAgentObservation.mockResolvedValue(
      decision({ kind: "present_surface", surface_type: "voice_response", spec: { prompt: "Say it" } }),
    );
    await mountAndPrepare();
    await answerAndDeliverDecision();

    expect(view.agentSurface).toBeNull();
    expect(view.agentStatus).toBeNull();
  });
});
