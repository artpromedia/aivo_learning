// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { initialLearnerStageState, reduceLearnerStage, type LearnerStageState, type StageEvent } from "@aivo/stage-runtime/learner";
import { LEARNER_FRACTION_SNAPSHOT, LEARNER_FRACTION_WALKTHROUGH, LEARNER_FRACTION_REPRESENTATION, type ScaffoldPatchV1 } from "@aivo/tutor-surface-protocol";
import en from "../../../../messages/en.json";
import { ScaffoldCoach } from "./ScaffoldCoach";

vi.mock("next-intl", () => ({ useTranslations: () => (key: keyof typeof en.learnerScaffold, values?: Record<string, number>) => Object.entries(values ?? {}).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), en.learnerScaffold[key]) }));
vi.mock("@aivo/aac-bridge", () => ({ useAACTarget: () => ({ ref: () => {}, isHighlighted: false }) }));
afterEach(cleanup);
const patch: ScaffoldPatchV1 = { ...LEARNER_FRACTION_WALKTHROUGH, baseRevision: 0, revision: 1, provenance: undefined, draftPolicy: "retain", workspace: undefined, walkthrough: [
  { id: "first", cue: { id: "cue-first", text: "Look at the equal wholes.", lang: "en" }, model: { kind: "fraction-bars", wholeId: "equal-whole", bars: [{ id: "left", den: 4, fill: 3 }, { id: "right", den: 3, fill: 2 }] } },
  { id: "second", cue: { id: "cue-second", text: "Compare the shaded portions.", lang: "en" } },
] };
const initial = reduceLearnerStage(reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot: LEARNER_FRACTION_SNAPSHOT }), { type: "PATCH_RECEIVED", patch });
const events = vi.fn();
function Harness({ reducedMotion = false, initialState = initial, supportTiming, onReplay }: { reducedMotion?: boolean; initialState?: LearnerStageState; supportTiming?: { visible: (id: string) => void; announced: (id: string) => void }; onReplay?: (cue: { id: string; text: string; lang: string }) => void }) {
  const [state, dispatch] = React.useReducer(reduceLearnerStage, initialState);
  const presentation = { state, eligible: true, durable: true, supportTiming, dispatch: (event: StageEvent) => { events(event); dispatch(event); }, updateDraft: vi.fn(), submit: vi.fn(), next: vi.fn(), recover: vi.fn(), submitSpeech: vi.fn(async () => false), requestSupport: vi.fn() };
  return <><div data-focus-anchor="workspace" tabIndex={-1}>My answer</div><ScaffoldCoach onReplay={onReplay} presentation={presentation} reducedMotion={reducedMotion} /></>;
}
it("shows one self-paced step, navigates with current cue IDs, and returns focus to the answer", () => {
  render(<Harness />);
  expect(screen.getByText("Look at the equal wholes.")).toBeTruthy();
  expect(screen.queryByText("Compare the shaded portions.")).toBeNull();
  expect(screen.getByText("3 of 4 equal parts shaded")).toBeTruthy();
  expect(screen.getByText("2 of 3 equal parts shaded")).toBeTruthy();
  expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "WALKTHROUGH_STEP_ADVANCED", cueId: "cue-first" }));
  expect(screen.queryByText("Look at the equal wholes.")).toBeNull();
  expect(screen.getByText("Compare the shaded portions.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "WALKTHROUGH_STEP_RETREATED", cueId: "cue-second" }));
  fireEvent.click(screen.getByRole("button", { name: "Return to my answer" }));
  expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ type: "PRACTICE_REQUESTED" }));
  expect(document.activeElement).toBe(screen.getByText("My answer"));
  expect(screen.queryByText("Look at the equal wholes.")).toBeNull();
  expect(screen.getByText("Try it on your own")).toBeTruthy();
});
it("has a reduced-motion class, stable model anchors, and replay without autoplay", () => {
  render(<Harness reducedMotion />);
  expect(screen.getByTestId("scaffold-coach").className).toContain("reducedMotion");
  expect(document.querySelector('[data-whole-id="equal-whole"] [data-anchor-id="left"]')).toBeTruthy();
  expect(document.querySelector("audio")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Replay" }));
  expect(screen.getAllByText("Look at the equal wholes.")).toHaveLength(2);
});
it("announces an approved patch once across unrelated rerenders", async () => {
  const mounted = render(<Harness />);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("A new support is ready.");
  const changed = vi.fn(); const observer = new MutationObserver(changed); observer.observe(status, { childList: true, subtree: true, characterData: true });
  mounted.rerender(<Harness reducedMotion />);
  await act(async () => {});
  expect(changed).not.toHaveBeenCalled(); observer.disconnect();
});
it("marks the committed first-step live region, not missing support, for timing", () => {
  const supportTiming = { visible: vi.fn(), announced: vi.fn() };
  const mounted = render(<Harness supportTiming={supportTiming} />);
  expect(screen.getByText("Look at the equal wholes.").getAttribute("aria-live")).toBe("polite");
  expect(supportTiming.visible).toHaveBeenCalledWith(patch.patchId);
  expect(supportTiming.announced).toHaveBeenCalledWith(patch.patchId);
  mounted.rerender(<Harness reducedMotion supportTiming={supportTiming} />);
  expect(supportTiming.announced).toHaveBeenCalledTimes(1);
  mounted.unmount();
  render(<Harness supportTiming={supportTiming} initialState={initialLearnerStageState()} />);
  expect(supportTiming.visible).toHaveBeenCalledTimes(1);
});
it("restores an accepted original view with focus and a single announcement", async () => {
  const replacement = { ...LEARNER_FRACTION_REPRESENTATION, originalViewRestorable: true };
  let state = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot: LEARNER_FRACTION_SNAPSHOT });
  state = reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft: { kind: "selection", surfaceId: state.snapshot!.workspace.surfaceId, ids: ["left"] } });
  state = reduceLearnerStage(state, { type: "PATCH_RECEIVED", patch: replacement });
  expect(state.originalView).toBeNull();
  state = reduceLearnerStage(state, { type: "REPRESENTATION_ACCEPTED", ref: state.snapshot!.ref, patchId: replacement.patchId });
  const mounted = render(<Harness initialState={state} />);
  fireEvent.click(screen.getByRole("button", { name: "Back to my original view" }));
  expect(events).toHaveBeenLastCalledWith({ type: "ORIGINAL_VIEW_RESTORED", ref: state.snapshot!.ref });
  expect(screen.queryByRole("button", { name: "Back to my original view" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByText("My answer"));
  expect(screen.getByRole("status").textContent).toBe("Your original view and answer are restored.");
  const changed = vi.fn(); const observer = new MutationObserver(changed); observer.observe(screen.getByRole("status"), { childList: true, subtree: true, characterData: true });
  mounted.rerender(<Harness initialState={state} reducedMotion />);
  await act(async () => {});
  expect(changed).not.toHaveBeenCalled(); observer.disconnect();
});
it("does not offer original-view restoration without server permission", () => {
  const state = reduceLearnerStage(reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot: LEARNER_FRACTION_SNAPSHOT }), { type: "PATCH_RECEIVED", patch: LEARNER_FRACTION_REPRESENTATION });
  render(<Harness initialState={state} />);
  expect(screen.queryByRole("button", { name: "Back to my original view" })).toBeNull();
});
it("truthfully labels unavailable required support without inventing a walkthrough", () => {
  render(<Harness initialState={{ ...initial, phase: "working", activePatch: null, walkthrough: [], support: { status: "unavailable", reason: "required-support-unmet", practiceOnly: true } }} />);
  expect(screen.getByText(/Practice only/).textContent).toContain("This support isn't available");
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  expect(document.querySelector('[data-whole-id]')).toBeNull();
});

it("Replay delegates to the stage audio owner without a second live utterance", () => {
  const onReplay = vi.fn();
  render(<Harness onReplay={onReplay} />);
  expect(onReplay).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Replay" }));
  expect(onReplay).toHaveBeenCalledWith(patch.walkthrough![0].cue);
  expect(screen.getAllByText("Look at the equal wholes.")).toHaveLength(1);
});
