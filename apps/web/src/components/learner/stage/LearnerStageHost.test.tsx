// @vitest-environment jsdom
import * as React from "react";
import { FLOW_TRACES, fixtureEvidence, flowRecorder } from "../../../../../../packages/stage-runtime/src/__tests__/learner-flow-fixtures";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initialLearnerStageState, reduceLearnerStage } from "@aivo/stage-runtime/learner";
import { LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "@aivo/tutor-surface-protocol";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { LearnerStageHostFrame } from "./LearnerStageHost";
import { PreservedActivity } from "./PreservedActivity";
import { ExtensionSlots, LearnerStageWorkspace } from "./LearnerStageWorkspace";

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

it.each(Object.entries(FLOW_TRACES))("host replays the full %s semantic fixture trace", async (_name, trace) => {
  const recorder = flowRecorder();
  const expected = flowRecorder();
  for (const event of trace) expected.dispatch(event);
  let current = trace[0];
  const updateDraft = (draft: NonNullable<ReturnType<typeof recorder.getSnapshot>["draft"]>) => recorder.dispatch({ type: "DRAFT_UPDATED", ref: recorder.getSnapshot().snapshot!.ref, draft });
  const submit = () => {
    const state = recorder.getSnapshot();
    const evidence = fixtureEvidence(state.snapshot!, state.draft);
    if (current.type === "ATTEMPT_SUBMITTED" && evidence) recorder.dispatch({ type: "ATTEMPT_SUBMITTED", ref: state.snapshot!.ref, commandId: current.commandId, evidence });
  };
  function Harness() {
    const state = React.useSyncExternalStore(recorder.subscribe, recorder.getSnapshot, recorder.getSnapshot);
    const view = { online: true, feedback: null, stagePresentation: { state, eligible: true, durable: true, updateDraft, submit, dispatch: recorder.dispatch, next: () => { if (current.type === "COMPLETION_REQUESTED") recorder.dispatch(current); }, recover: () => {} } } as unknown as ReturnType<typeof useLessonSession>;
    const extension = (context: import("@aivo/stage-runtime/learner").LearnerStageRenderContext) => <div><button data-testid="fixture-draft" onClick={() => { if (current.type === "DRAFT_UPDATED") context.updateDraft(current.draft); }}>Fixture immutable input</button><button data-testid="fixture-submit" onClick={context.submit}>Fixture Submit</button></div>;
    const extensions = { workspaces: { ink: extension, spatial: extension } };
    return <ExtensionSlots.Provider value={extensions}><LearnerStageHostFrame authority={view} preferences={preferences} slots={migratedSlots(view)} onEvent={vi.fn()} /></ExtensionSlots.Provider>;
  }
  const result = render(<Harness />);
  for (const event of trace) {
    current = event;
    await act(async () => {
      if (event.type === "DRAFT_UPDATED") {
        fireEvent.click(result.getByTestId(event.draft.kind === "selection" ? "stage-choice-option:0" : "fixture-draft"));
      } else if (event.type === "ATTEMPT_SUBMITTED") {
        fireEvent.click(result.getByTestId(recorder.getSnapshot().draft?.kind === "ink" ? "fixture-submit" : "stage-submit"));
      } else if (event.type === "COMPLETION_REQUESTED") {
        fireEvent.click(result.getByTestId("stage-submit"));
      } else recorder.dispatch(event);
    });
  }
  expect(recorder.events).toEqual(trace);
  expect([...recorder.commands.values()]).toEqual([...expected.commands.values()]);
  expect(recorder.getSnapshot()).toEqual(expected.getSnapshot());
});

it("unknown Studio content keeps the supplied compatible player, without initializing an extension", () => {
  const view = authority();
  view.stagePresentation!.state = { ...view.stagePresentation!.state, snapshot: { ...snapshot, workspace: { kind: "registered-studio", surfaceId: "studio", rendererKey: "unknown", rendererVersion: 1 } } as unknown as typeof snapshot };
  const result = render(<LearnerStageHostFrame authority={view} preferences={preferences} slots={slots} onEvent={vi.fn()} />);
  expect(result.queryByTestId("learner-stage-runtime")).toBeNull();
  expect(result.getByLabelText("Legacy draft")).toBeTruthy();
});
