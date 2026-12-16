import * as React from "react";
import { FLOW_TRACES, fixtureEvidence, flowRecorder } from "../../../../../packages/stage-runtime/src/__tests__/learner-flow-fixtures";
import { Text, View, Pressable } from "react-native";
import { render, fireEvent, act } from "@testing-library/react-native";
import { initialLearnerStageState, reduceLearnerStage } from "../../../../../packages/stage-runtime/src/learner/index";
import { LEARNER_STAGE_PARITY_SNAPSHOT as snapshot } from "@aivo/tutor-surface-protocol";
import { LearnerStageHost, LearnerStageWorkspace } from "@mobile/components/learner-stage/LearnerStageHost.native";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";

const preferences = { theme: "light" as const, band: "middle" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
const slots = { prompt: <Text>Prompt</Text>, workspace: <Text>Compatible activity</Text>, actions: null, exit: <Text>Exit</Text> };
function authority(eligible = true) {
  return { online: true, feedback: null, stagePresentation: { state: reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot }), eligible, durable: true, submit: jest.fn(), updateDraft: jest.fn(), next: jest.fn(), recover: jest.fn(), dispatch: jest.fn() } } as unknown as ReturnType<typeof useLessonSession>;
}
test("native consumes the exact shared public fixture and semantic selection", async () => {
  const view = authority(); const result = render(<LearnerStageHost authority={view} preferences={preferences} slots={{ ...slots, workspace: <LearnerStageWorkspace authority={view} preferences={preferences} /> }} onEvent={jest.fn()} />);
  expect(result.getByTestId("learner-stage-runtime")).toBeTruthy();
  await act(async () => { await fireEvent.press(result.getByRole("button", { name: "2" })); });
  expect(view.stagePresentation?.updateDraft).toHaveBeenCalledWith({ kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["option:0"] });
  expect(result.getByRole("button", { name: "3" })).toBeTruthy();
});
test("unnegotiated native activity stays on compatible player", () => {
  const result = render(<LearnerStageHost authority={authority(false)} preferences={preferences} slots={slots} onEvent={jest.fn()} />);
  expect(result.getByText("Compatible activity")).toBeTruthy(); expect(result.queryByTestId("learner-stage-runtime")).toBeNull();
});

test.each(Object.entries(FLOW_TRACES))("host replays the full %s semantic fixture trace", async (_name, trace) => {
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
    const extension = (context: import("@aivo/stage-runtime/learner").LearnerStageRenderContext) => <View><Pressable testID="fixture-draft" onPress={() => { if (current.type === "DRAFT_UPDATED") context.updateDraft(current.draft); }}><Text>Fixture immutable input</Text></Pressable><Pressable testID="fixture-submit" onPress={context.submit}><Text>Fixture Submit</Text></Pressable></View>;
    const extensions = { workspaces: { ink: extension, spatial: extension } };
    return <LearnerStageHost authority={view} preferences={preferences} extensions={extensions} slots={{ ...slots, workspace: <LearnerStageWorkspace authority={view} preferences={preferences} /> }} onEvent={jest.fn()} />;
  }
  const result = render(<Harness />);
  for (const event of trace) {
    current = event;
    await act(async () => {
      if (event.type === "DRAFT_UPDATED") {
        fireEvent.press(result.getByTestId(event.draft.kind === "selection" ? "stage-choice-option:0" : "fixture-draft"));
      } else if (event.type === "ATTEMPT_SUBMITTED") {
        fireEvent.press(result.getByTestId(recorder.getSnapshot().draft?.kind === "ink" ? "fixture-submit" : "stage-submit"));
      } else if (event.type === "COMPLETION_REQUESTED") {
        fireEvent.press(result.getByTestId("stage-submit"));
      } else recorder.dispatch(event);
    });
  }
  expect(recorder.events).toEqual(trace);
  expect([...recorder.commands.values()]).toEqual([...expected.commands.values()]);
  expect(recorder.getSnapshot()).toEqual(expected.getSnapshot());
});

test("unknown Studio content keeps the supplied compatible player, without initializing an extension", () => {
  const view = authority();
  view.stagePresentation!.state = { ...view.stagePresentation!.state, snapshot: { ...snapshot, workspace: { kind: "registered-studio", surfaceId: "studio", rendererKey: "unknown", rendererVersion: 1 } } };
  const result = render(<LearnerStageHost authority={view} preferences={preferences} slots={slots} onEvent={jest.fn()} />);
  expect(result.queryByTestId("learner-stage-runtime")).toBeNull();
  expect(result.getByText("Compatible activity")).toBeTruthy();
});

test("G5.1: lesson-finish-armed wraps stage-submit only when advance && finishArmed without adding a screen-reader stop", () => {
  const unarmed = authority();
  const res1 = render(<LearnerStageHost authority={unarmed} preferences={preferences} slots={slots} onEvent={jest.fn()} />);
  expect(res1.queryByTestId("lesson-finish-armed")).toBeNull();
  expect(res1.getByTestId("stage-submit")).toBeTruthy();
  res1.unmount();

  const armed = authority() as unknown as Record<string, unknown>;
  armed.finishArmed = true;
  const pres = armed.stagePresentation as { state: Record<string, unknown> };
  pres.state = { ...pres.state, outcome: { verdict: "correct", advance: true, attemptId: "a1" } };

  const res2 = render(
    <LearnerStageHost
      authority={armed as unknown as ReturnType<typeof useLessonSession>}
      preferences={preferences}
      slots={slots}
      onEvent={jest.fn()}
    />,
  );
  const wrapper = res2.getByTestId("lesson-finish-armed");
  expect(wrapper.props.accessible).not.toBe(true);
  expect(wrapper.props.importantForAccessibility).toBe("no");
  expect(res2.getByTestId("stage-submit")).toBeTruthy();
});
