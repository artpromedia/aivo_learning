import * as React from "react";
import { Text } from "react-native";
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
