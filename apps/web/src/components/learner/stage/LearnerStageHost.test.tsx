// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initialLearnerStageState, reduceLearnerStage } from "@aivo/stage-runtime/learner";
import { LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "@aivo/tutor-surface-protocol";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { LearnerStageHostFrame } from "./LearnerStageHost";
import { PreservedActivity } from "./PreservedActivity";
import { LearnerStageWorkspace } from "./LearnerStageWorkspace";

vi.mock("../lesson-shell/LessonShellClient", () => ({ LessonShellClient: () => null }));
vi.mock("@/lib/lesson-shell/useLearnerStageSession", () => ({ useLearnerStageSession: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@aivo/aac-bridge", () => ({ useAACTarget: () => ({ ref: () => {}, isHighlighted: false }) }));
afterEach(cleanup);
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
const preferences = { theme: "light" as const, band: "middle" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
const slots = { prompt: "Prompt", workspace: <input aria-label="Legacy draft" defaultValue="" />, exit: "Exit", actions: null, coach: <div>Agent hint</div> };
const ready = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
const migratedSlots = (view: ReturnType<typeof useLessonSession>) => ({ ...slots, workspace: <LearnerStageWorkspace authority={view} /> });
function authority(state = ready, eligible = true) {
  return { online: true, feedback: null, stagePresentation: { state, eligible, durable: true, updateDraft: vi.fn(), submit: vi.fn(), next: vi.fn(), recover: vi.fn(), dispatch: vi.fn() } } as unknown as ReturnType<typeof useLessonSession>;
}
describe("LearnerStageHost", () => {
  it("renders shared parity choices and submits once without replacing the workspace", async () => {
    const view = authority();
    const result = render(<LearnerStageHostFrame authority={view} preferences={preferences} slots={migratedSlots(view)} onEvent={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "2" })); });
    expect(view.stagePresentation?.updateDraft).toHaveBeenCalledWith({ kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["option:0"] });
    const draft = { kind: "selection" as const, surfaceId: snapshot.workspace.surfaceId, ids: ["option:0"] };
    const edited = reduceLearnerStage(ready, { type: "DRAFT_UPDATED", ref: snapshot.ref, draft });
    result.rerender(<LearnerStageHostFrame authority={authority(edited)} preferences={preferences} slots={migratedSlots(authority(edited))} onEvent={vi.fn()} />);
    const anchor = screen.getByTestId("learner-stage-runtime");
    expect(screen.getByRole("button", { name: "2" }).getAttribute("aria-pressed")).toBe("true");
    const submit = screen.getByRole("button", { name: "submit" }); submit.focus();
    const checking = reduceLearnerStage(edited, { type: "ATTEMPT_SUBMITTED", ref: snapshot.ref, commandId: "operation", evidence: draft });
    result.rerender(<LearnerStageHostFrame authority={authority(checking)} preferences={preferences} slots={migratedSlots(authority(checking))} onEvent={vi.fn()} />);
    expect(screen.getByTestId("learner-stage-runtime")).toBe(anchor);
    expect(document.activeElement).toBe(submit);
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByText("Agent hint")).toBeNull();
  });
  it("keeps compatible player when the renderer/capability is not eligible", () => {
    render(<LearnerStageHostFrame authority={authority(ready, false)} preferences={preferences} slots={slots} onEvent={vi.fn()} />);
    expect(screen.getByLabelText("Legacy draft")).toBeTruthy();
    expect(screen.queryByTestId("learner-stage-runtime")).toBeNull();
  });
  it.each([null, <aside key="hint">Hint</aside>, <p key="error" role="alert">Support unavailable</p>])("preserves mounted activity, focus and child draft through support %#", (support) => {
    const result = render(<PreservedActivity activity={<input aria-label="Child draft" />} support={null} />);
    const input = screen.getByLabelText("Child draft") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "My unfinished work" } }); input.focus();
    result.rerender(<PreservedActivity activity={<input aria-label="Child draft" />} support={support} />);
    expect(screen.getByLabelText("Child draft")).toBe(input);
    expect(input.value).toBe("My unfinished work"); expect(document.activeElement).toBe(input);
  });
});
