// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  startLessonSession: vi.fn(),
  completeLessonStageSession: vi.fn(),
  advanceBeat: vi.fn(),
  tutorTurn: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

import { useBeatRunner, type UseBeatRunnerResult } from "../useBeatRunner";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let runner: UseBeatRunnerResult;

function Harness() {
  runner = useBeatRunner({ learnerId: "learner-1", tutorId: "tutor-1" });
  return null;
}

const beat = {
  id: "beat-1",
  type: "hologram_projector",
  narration: "Let's explore.",
  prompt: "What do you notice?",
} as never;

async function mount() {
  await act(async () => {
    root.render(<Harness />);
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.startLessonSession.mockReset();
  api.completeLessonStageSession.mockReset();
  api.advanceBeat.mockReset();
  api.tutorTurn.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("useBeatRunner withdrawn content", () => {
  it("withdraws on a quarantine start 409 and exposes replacement availability", async () => {
    api.startLessonSession.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "content_quarantined", details: { reasonCode: "CONTENT_QUARANTINED", incidentId: "incident-1", replacementRef: { id: "next" } } },
    });
    await mount();
    expect(runner.status).toBe("withdrawn");
    expect(runner.withdrawal).toMatchObject({ phase: "start", replacementAvailable: true });
    expect(runner.beats).toEqual([]);
  });

  it("withdraws a quarantined resumed session without installing its beats", async () => {
    api.startLessonSession.mockResolvedValue({
      status: "success",
      data: {
        sessionId: "session-1",
        learnerId: "learner-1",
        tutorSku: "tutor-1",
        stagePlan: { beats: [beat] },
        contentStatus: { serving: false, quarantined: true, incidentId: "incident-2", savedWorkPolicy: "review_required" },
      },
    });
    await mount();
    expect(runner.status).toBe("withdrawn");
    expect(runner.withdrawal).toMatchObject({ phase: "resume", savedWorkPolicy: "review_required", replacementAvailable: false });
    expect(runner.beats).toEqual([]);
    expect(runner.currentBeat).toBeNull();
  });

  it("marks a successful quarantined completion as withdrawn", async () => {
    api.startLessonSession.mockResolvedValue({
      status: "success",
      data: { sessionId: "session-1", learnerId: "learner-1", tutorSku: "tutor-1", stagePlan: { beats: [beat] } },
    });
    api.completeLessonStageSession.mockResolvedValue({
      status: "success",
      data: { sessionId: "session-1", status: "completed", observation: { quarantined: { incidentId: "incident-3", savedWorkPolicy: "keep_saved_work", replacementRef: { id: "next" } } } },
    });
    await mount();
    await act(async () => {
      runner.next();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(runner.status).toBe("withdrawn");
    expect(runner.withdrawal).toMatchObject({ phase: "complete", replacementAvailable: true });
  });

  it("keeps a non-quarantine 409 on the existing error path", async () => {
    api.startLessonSession.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "another conflict", details: { reasonCode: "STATE_CHANGED" } },
    });
    await mount();
    expect(runner.status).toBe("error");
    expect(runner.withdrawal).toBeNull();
  });
});
