import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { EchoTeachingStudio } from "../index";
import type { TeachingStudioNativeProps } from "../../../../TeachingStudioNative";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/echo";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
it.each(["aivo.speech.k.two-symbol-messages", "ccss.ela.k.sl.3", "asha.speech.k.vocabulary", "asha.speech.1.grammar", "ccss.ela.2.sl.2", "asha.school.prag.repair", "asha.school.narr.story"])("renders and guides %s through a fresh unscored turn", async skillId => {
  const row = ECHO_TOPIC_MAP.find(r => r.skillId === skillId)!;
  const segment = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: "native" })!;
  const onDone = jest.fn();
  const props = { segment, interestSlug: null, large: true, awaitingNext: false, onDone } as unknown as TeachingStudioNativeProps;
  const api = render(<EchoTeachingStudio {...props} />);
  await act(async () => {});
  expect(api.getByTestId("echo-scene")).toBeTruthy();
  const view = { aac_board: "board", direction_scene: "directions", semantic_map: "semantic", sentence_builder: "sentence", listening_timeline: "listening", conversation_map: "conversation", story_sequence: "story" };
  expect(api.getByLabelText(view[row.kind as keyof typeof view])).toBeTruthy();
  fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next"));
  fireEvent.press(api.getByTestId("echo-choice-0")); expect(onDone).not.toHaveBeenCalled();
  if (row.family === "echo-06" || row.family === "echo-07") expect(api.getByTestId("echo-response")).toBeTruthy();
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
  if (row.family === "echo-06" || row.family === "echo-07") {
    fireEvent.press(api.getByText("watchAgain")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByTestId("echo-next")); fireEvent.press(api.getByText("skipTogether"));
    expect(api.getByText(segment.model.misconception.prompt)).toBeTruthy();
    expect(onDone).toHaveBeenCalledTimes(1);
  }
  api.unmount();
});
