// @vitest-environment jsdom
/**
 * KStageClient (contract K2 stage mounting): open → step → answer → next →
 * complete, driven only by the server's verdicts and `nextStepId`; a 409
 * SURFACE_TASK_CHANGED reloads the steps; the completion screen says
 * "saved" only once the receipt reports every hop delivered. The API client
 * is mocked; nothing here holds a key.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import type { KStep } from "./kModel";

const api = vi.hoisted(() => ({
  openKLesson: vi.fn(),
  reportKStepSupportEvidence: vi.fn(),
  getKLessonSteps: vi.fn(),
  answerKStep: vi.fn(),
  skipKStep: vi.fn(),
  completeKLesson: vi.fn(),
  getKLessonReceipt: vi.fn(),
  getKLessonEligibility: vi.fn(),
}));
vi.mock("@/lib/api/k-lessons", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/k-lessons")>("@/lib/api/k-lessons");
  return { ...actual, ...api };
});
vi.mock("@/lib/api/baseline-access-modes", () => ({
  getBaselineAccessModes: vi.fn(async () => ({ status: "success", data: { modes: [{ mode: "speech", state: "unavailable" }] } })),
}));
vi.mock("@/lib/api/k-observations", () => ({ recordKObservation: vi.fn(async () => ({ status: "success", data: { recorded: 1 } })) }));
vi.mock("@/lib/useSpeech", () => ({ useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }) }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/learner/stage/InkLayer", () => ({ InkLayer: () => null }));
vi.mock("@/components/learner/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => <div data-testid="discovery-hold-screen">Discovery hold</div>,
}));

import { KStageClient } from "./KStageClient";

const step = (id: string, over: Partial<KStep> = {}): KStep => ({
  stepId: `seg-${id}:act-${id}`, taskId: `act-${id}`, taskVersion: 1, phase: "independent_practice", interaction: "multiple_choice",
  functioningLevel: "STANDARD", prompt: `Question ${id}`, supports: [], assets: [],
  choices: [{ id: "c1", label: "4" }, { id: "c2", label: "5" }], ...over,
});

function session(steps: KStep[], over: Record<string, unknown> = {}) {
  return {
    contract: "k-lesson/1", sessionId: "sess-1", planId: "plan-1", planVersion: steps[0]?.taskVersion ?? 1, tutorKey: "nova", tutorName: "Nova",
    functioningLevel: "STANDARD", planningBand: "K", skill: { skillId: "ccss-math.K.CC.B.5", title: "Count up to 20 objects" },
    firstStepId: steps[0]?.stepId ?? null, steps, ...over,
  };
}

let r: IntlRender | null = null;
const q = (id: string) => r!.container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;
const click = async (id: string) => act(async () => q(id)!.click());
const flush = async () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  push.mockReset();
});
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("KStageClient", () => {
  it("replaces the blocked K lesson with the Discovery hold surface", async () => {
    api.openKLesson.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.querySelector('[data-testid="discovery-hold-screen"]')).not.toBeNull();
    expect(r.container.querySelector("[data-k-step]")).toBeNull();
  });

  it("shows the unavailable notice for an unrecognized authored support", async () => {
    const first = step("first", { supports: ["Unrecognized support"] });
    api.openKLesson.mockResolvedValue({ status: "success", data: session([first]) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.textContent).toContain("This support isn't ready here");
    expect(api.reportKStepSupportEvidence).toHaveBeenCalledWith("sess-1", first.stepId, first.taskVersion, {
      requested: [], applied: [], used: [], unavailable: [], unresolvedCount: 1,
    });
  });

  it("applies the adult support floor and reports the rendered step's available and unavailable supports", async () => {
    const first = step("first");
    api.openKLesson.mockResolvedValue({ status: "success", data: session([first], {
      supportProfile: { required: ["large_text", "switch_scan"], unavailableRequiredCount: 1 },
    }) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" />);
    await flush();
    expect(r.container.textContent).toContain("This support isn't ready here");
    expect(api.reportKStepSupportEvidence).toHaveBeenCalledWith("sess-1", first.stepId, first.taskVersion, {
      requested: ["large_text", "switch_scan"], applied: ["large_text"], used: [], unavailable: ["switch_scan"], unresolvedCount: 1,
    });
  });
  it("opens the session, serves the first step, follows the server's nextStepId and completes; saved only once delivered", async () => {
    const steps = [step("1", { phase: "instruction", interaction: "narration", choices: [] }), step("2"), step("3", { phase: "summative" })];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(steps) });
    api.answerKStep
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: steps[1]!.stepId } }) // narration
      .mockResolvedValueOnce({ ok: true, data: { result: "incorrect", nextStepId: steps[2]!.stepId } }) // step 2 miss (no reteach in plan)
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: null } }); // summative: last step
    api.completeKLesson.mockResolvedValue({
      status: "success",
      data: {
        status: "completed",
        outcomes: [
          { stepId: steps[0]!.stepId, phase: "instruction", result: "correct", supported: false },
          { stepId: steps[1]!.stepId, phase: "independent_practice", result: "incorrect", supported: false },
          { stepId: steps[2]!.stepId, phase: "summative", result: "correct", supported: false },
        ],
        delivery: { state: "pending", rows: 1, delivered: 0, pending: 1, retrying: 0, deadLetter: 0 },
        outcomeRecordId: "rec-1",
      },
    });
    api.getKLessonReceipt.mockResolvedValue({
      status: "success",
      data: { sessionId: "sess-1", status: "completed", outcomes: [], delivery: { state: "delivered", rows: 1, delivered: 1, pending: 0, retrying: 0, deadLetter: 0 } },
    });

    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    expect(api.openKLesson).toHaveBeenCalledWith({ learnerId: "learner-1", tutorKey: "nova" });
    expect(q("k-lesson-step")).not.toBeNull();
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[0]!.stepId);
    // The narration's "I'm ready" asks the server for the next step (narration is correct by definition).
    const buttons = () => Array.from(r!.container.querySelectorAll("button")) as HTMLButtonElement[];
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(api.answerKStep).toHaveBeenCalledWith("sess-1", expect.objectContaining({ stepId: steps[0]!.stepId, taskId: "act-1", taskVersion: 1 }));
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[1]!.stepId);
    // Step 2: choose, check, see the server's feedback (never "wrong"), continue where the server says.
    await click("k-choice-c1");
    await click("k-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenLastCalledWith("sess-1", expect.objectContaining({ stepId: steps[1]!.stepId, choiceId: "c1" }));
    expect(JSON.stringify(api.answerKStep.mock.calls)).not.toMatch(/"correct"/);
    expect(q("k-feedback-tryTogether")).not.toBeNull();
    expect(r.container.textContent?.toLowerCase()).not.toMatch(/wrong|incorrect/);
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[2]!.stepId);
    // Summative: no reveal, then the last step completes the lesson.
    await click("k-choice-c2");
    await click("k-submit");
    await flush();
    expect(q("k-feedback-teacherWillCheck")).not.toBeNull();
    await act(async () => buttons()[buttons().length - 1]!.click());
    await flush();
    expect(api.completeKLesson).toHaveBeenCalledWith("sess-1");
    expect(q("k-lesson-complete")).not.toBeNull();
    // Pending delivery → "saving"; the receipt poll flips it to saved.
    expect(q("k-save-saving")).not.toBeNull();
    expect(r.container.textContent).toContain("You did 1 on your own");
    await act(async () => { await new Promise((res) => setTimeout(res, 30)); });
    await flush();
    expect(api.getKLessonReceipt).toHaveBeenCalledWith("sess-1");
    expect(q("k-save-saved")).not.toBeNull();
    expect(r.intlErrors).toEqual([]);
  });

  it("forwards assignmentId and assignmentVersion to openKLesson when launched from a teacher assignment", async () => {
    const steps = [step("1")];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(steps) });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" assignmentId="assign-7" assignmentVersion={3} pollMs={5} />);
    await flush();
    expect(api.openKLesson).toHaveBeenCalledWith({
      learnerId: "learner-1",
      tutorKey: "nova",
      assignmentId: "assign-7",
      assignmentVersion: 3,
    });
  });

  it("reloads the steps on 409 SURFACE_TASK_CHANGED and serves the new task version", async () => {
    const v1 = [step("1"), step("2")];
    const v2 = [step("1", { taskVersion: 2, prompt: "Question 1 (new)" }), step("2", { taskVersion: 2 })];
    api.openKLesson.mockResolvedValue({ status: "success", data: session(v1) });
    api.answerKStep
      .mockResolvedValueOnce({ ok: false, status: 409, error: "SURFACE_TASK_CHANGED" })
      .mockResolvedValueOnce({ ok: true, data: { result: "correct", nextStepId: v2[1]!.stepId } });
    api.getKLessonSteps.mockResolvedValue({ status: "success", data: session(v2, { planVersion: 2 }) });

    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    await click("k-choice-c1");
    await click("k-submit");
    await flush();
    expect(api.getKLessonSteps).toHaveBeenCalledWith("sess-1");
    await flush();
    // Same step, new version: the prompt is the reloaded one and the next answer carries taskVersion 2.
    expect(r.container.textContent).toContain("Question 1 (new)");
    expect(q("k-notice-taskChanged")).toBeNull();
    await click("k-choice-c2");
    await click("k-submit");
    await flush();
    expect(api.answerKStep).toHaveBeenLastCalledWith("sess-1", expect.objectContaining({ stepId: v2[0]!.stepId, taskVersion: 2, choiceId: "c2" }));
    expect(q("k-feedback-celebrate")).not.toBeNull();
    expect(r.intlErrors).toEqual([]);
  });

  it("skips a voice-only step through the server and shows an honest retry when the open fails", async () => {
    const steps = [step("1", { interaction: "voice", choices: [] }), step("2")];
    api.openKLesson
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503", message: "down" } })
      .mockResolvedValueOnce({ status: "success", data: session(steps) });
    api.skipKStep.mockResolvedValue({ ok: true, data: { nextStepId: steps[1]!.stepId } });
    r = await renderWithIntl(<KStageClient learnerId="learner-1" tutorKey="nova" pollMs={5} />);
    await flush();
    expect(q("k-stage-error")).not.toBeNull();
    await click("k-stage-retry");
    await flush();
    expect(q("k-voice-only")).not.toBeNull();
    await click("k-skip");
    await flush();
    expect(api.skipKStep).toHaveBeenCalledWith("sess-1", steps[0]!.stepId);
    expect(r.container.querySelector("[data-k-step]")!.getAttribute("data-k-step")).toBe(steps[1]!.stepId);
    expect(r.intlErrors).toEqual([]);
  });
});
