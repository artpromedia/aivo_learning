import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { EchoTeachingStudio } from "../index";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/echo";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
it.each(["aivo.speech.k.two-symbol-messages", "ccss.ela.k.sl.3", "asha.speech.k.vocabulary", "asha.speech.1.grammar", "ccss.ela.2.sl.2", "asha.school.prag.repair", "asha.school.narr.story", "aivo.speech.k.produce-k-g-f", "aivo.speech.5.vary-pitch-loudness", "aivo.speech.12.maintenance-plan"])("renders and guides %s through a fresh unscored turn", async skillId => {
  const row = ECHO_TOPIC_MAP.find(r => r.skillId === skillId)!;
  const segment = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: "native" })!;
  const onDone = jest.fn();
  const props = { segment, interestSlug: null, large: true, awaitingNext: false, onDone } as unknown as TeachingStudioNativeProps;
  const api = render(<EchoTeachingStudio {...props} />);
  await act(async () => {});
  expect(api.getByTestId("echo-scene")).toBeTruthy();
  const view = { aac_board: "board", direction_scene: "directions", semantic_map: "semantic", sentence_builder: "sentence", listening_timeline: "listening", conversation_map: "conversation", story_sequence: "story", sound_contrast: "sound", phrase_contour: "contour", message_composer: "composer" };
  expect(api.getByLabelText(view[row.kind as keyof typeof view])).toBeTruthy();
  fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next"));
  fireEvent.press(api.getByTestId("echo-choice-0")); expect(onDone).not.toHaveBeenCalled();
  if (row.family === "echo-08") expect(api.getAllByText("visualOnly").length).toBeGreaterThan(0);
  if (row.family === "echo-09") expect(api.getAllByText("optionalVoice").length).toBeGreaterThan(0);
  if (row.family === "echo-10") expect(api.getAllByText("previewOnly").length).toBeGreaterThan(0);
  if (["echo-06", "echo-07", "echo-08", "echo-09", "echo-10"].includes(row.family!)) expect(api.getByTestId("echo-response")).toBeTruthy();
  fireEvent.press(api.getByTestId("echo-choice-1")); fireEvent.press(api.getByTestId("echo-guided-next"));
  fireEvent.press(api.getByText("noItIsNot")); fireEvent.press(api.getByText("showWhy")); fireEvent.press(api.getByTestId("echo-next"));
  fireEvent.press(api.getByTestId("echo-choice-1")); fireEvent.press(api.getByTestId("echo-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByText("readyToPractice")); fireEvent.press(api.getByText("readyToPractice"));
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  fireEvent.press(api.getByText("practice"));
  fireEvent.press(api.getByText("spoken"));
  expect(api.getByText("noRecording")).toBeTruthy();
  fireEvent.press(api.getByText("practised"));
  expect(api.getByText("participation")).toBeTruthy();
  expect(onDone).toHaveBeenCalledTimes(1);
  if (["echo-06", "echo-07", "echo-08", "echo-09", "echo-10"].includes(row.family!)) {
    fireEvent.press(api.getByText("watchAgain")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByText("skipTogether"));
    expect(api.getByText(segment.model.misconception.prompt)).toBeTruthy();
    expect(onDone).toHaveBeenCalledTimes(1);
  }
  api.unmount();
});
