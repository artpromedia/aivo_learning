import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LinguaTeachingStudio } from "./index";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { LINGUA_SPECS, generateLinguaTeachingSegment } from "../../../../../../../packages/lesson-shell/src/teaching/domains/lingua";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
it.each(Object.values(LINGUA_SPECS))("renders and guides $kind without scoring", async spec => {
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "native" })!;
  const onDone = jest.fn();
  const props = { segment, interestSlug: "trains", large: true, awaitingNext: false, cursorKey: `lingua-${spec.kind}-${spec.construct}`, onDone } as unknown as TeachingStudioNativeProps;
  let api = render(<LinguaTeachingStudio {...props} />);
  await act(async () => {});
  expect(api.getByTestId("lingua-scene")).toBeTruthy();
  expect(api.getByText(spec.demo.lines[0]!.text)).toBeTruthy();
  if (spec.demo.interaction) {
    expect(api.getByTestId("lingua-interaction")).toBeTruthy();
    expect(api.getByText("Simulation only — nothing is sent or purchased.")).toBeTruthy();
    expect(api.getByText(spec.demo.interaction.relationship)).toBeTruthy();
    expect(api.getByTestId("lingua-repair").props.children).toBe(segment.model.beats[0]!.state.display.interaction!.repair);
  }
  expect(api.getByText("simulation")).toBeTruthy(); expect(api.getByText("unavailable")).toBeTruthy();
  fireEvent.press(api.getByText("plain")); expect(api.getByText(spec.demo.lines[0]!.text)).toBeTruthy();
  fireEvent.press(api.getByText("allSteps")); expect(api.getByText(segment.model.beats[1]!.caption)).toBeTruthy(); fireEvent.press(api.getByText("backToPlayer"));
  fireEvent.press(api.getByTestId("lingua-next"));
  api.unmount(); api = render(<LinguaTeachingStudio {...props} />); await act(async () => {});
  expect(api.getByText(segment.model.beats[1]!.caption)).toBeTruthy();
  if (spec.demo.interaction) expect(segment.model.beats[1]!.caption).toContain(spec.demo.interaction.alternative.message);
  fireEvent.press(api.getByTestId("lingua-next"));
  fireEvent.press(api.getByTestId("lingua-choice-0")); expect(onDone).not.toHaveBeenCalled();
  expect(api.getByTestId("lingua-response")).toBeTruthy();
  fireEvent.press(api.getByTestId("lingua-choice-1")); fireEvent.press(api.getByTestId("lingua-guided-next"));
  fireEvent.press(api.getByText("noItIsNot")); fireEvent.press(api.getByText("showWhy")); fireEvent.press(api.getByTestId("lingua-next"));
  expect(api.getByText(spec.fresh.prompt)).toBeTruthy();
  fireEvent.press(api.getByTestId("lingua-choice-1")); fireEvent.press(api.getByTestId("lingua-guided-next"));
  expect(onDone).not.toHaveBeenCalled();
  fireEvent.press(api.getByText("readyToPractice")); fireEvent.press(api.getByText("readyToPractice"));
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith(); api.unmount();
});
