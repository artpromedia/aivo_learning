import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";

let mockProfileOverrides: Record<string, unknown> = {};
jest.mock("@mobile/learnerProfile", () => {
  const actual = jest.requireActual("@mobile/learnerProfile");
  return {
    ...actual,
    useLearnerProfile: () => ({
      ...actual.useLearnerProfile(),
      ...mockProfileOverrides,
    }),
  };
});

import { ScanTarget, SwitchScanProvider } from "@mobile/components/SwitchScan";
import { HomeworkScratchpadSheet } from "@mobile/components/homeworkJourney";
import { StudioVocabularyContext } from "../../../../../packages/studio-slices/src/native/StudioSymbolField";

beforeEach(() => {
  mockProfileOverrides = {};
});

afterEach(() => {
  jest.useRealTimers();
});

test("AG5 mobile SwitchScanProvider supports 2-switch step-scan without auto-advance drift", () => {
  jest.useFakeTimers();
  mockProfileOverrides = {
    scanning: true,
    aacInputMethod: "switch_2",
    scanDelayMs: 500,
    dwellMs: 1000,
  };
  const onFirst = jest.fn();
  const onSecond = jest.fn();

  render(
    <SwitchScanProvider>
      <ScanTarget onActivate={onFirst} label="First target">
        <Pressable testID="t1" onPress={onFirst}>
          <Text>First</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onSecond} label="Second target">
        <Pressable testID="t2" onPress={onSecond}>
          <Text>Second</Text>
        </Pressable>
      </ScanTarget>
    </SwitchScanProvider>,
  );

  // Advance well past scanDelayMs: 2-switch mode must stay on target 1.
  act(() => {
    jest.advanceTimersByTime(3000);
  });
  expect(screen.getByTestId("switch-scan-current").props.children).toBe("First target");

  // Manual step (Switch 1 / Next) moves to target 2; Select activates it.
  fireEvent.press(screen.getByTestId("switch-scan-next"));
  expect(screen.getByTestId("switch-scan-current").props.children).toBe("Second target");
  fireEvent.press(screen.getByTestId("switch-scan-select"));
  expect(onSecond).toHaveBeenCalledTimes(1);
  expect(onFirst).not.toHaveBeenCalled();
});

test("AG5 mobile ScanTarget supports OS pointer dwell using profile dwellMs", () => {
  jest.useFakeTimers();
  mockProfileOverrides = {
    scanning: true,
    aacInputMethod: "eye_gaze",
    dwellMs: 750,
  };
  const onActivate = jest.fn();

  render(
    <SwitchScanProvider>
      <ScanTarget onActivate={onActivate} label="Dwell button" asChild>
        <Pressable testID="dwell-btn" onPress={onActivate}>
          <Text>Open</Text>
        </Pressable>
      </ScanTarget>
    </SwitchScanProvider>,
  );

  const btn = screen.getByTestId("dwell-btn");
  fireEvent(btn, "pointerEnter");
  act(() => {
    jest.advanceTimersByTime(749);
  });
  expect(onActivate).not.toHaveBeenCalled();

  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(onActivate).toHaveBeenCalledTimes(1);
});

test("AG5 mobile HomeworkScratchpadSheet supports keyboard+word-prediction and AAC turn-in", () => {
  const onTurnIn = jest.fn();
  render(
    <StudioVocabularyContext.Provider
      value={{ locale: "en", symbols: [{ id: "help", label: "need help" }] }}
    >
      <HomeworkScratchpadSheet
        learnerId="l-1"
        assignmentId="asg-1"
        contextText="Explain the fraction"
        onTurnIn={onTurnIn}
        onClose={jest.fn()}
        hitTarget={56}
      />
    </StudioVocabularyContext.Provider>,
  );

  // Switch to Keyboard tab, type prefix, pick predicted word, and turn in.
  fireEvent.press(screen.getByTestId("scratchpad-mode-keyboard"));
  fireEvent.changeText(screen.getByTestId("scratchpad-keyboard-input"), "frac");
  fireEvent.press(screen.getByTestId("mobile-word-prediction-fraction"));
  fireEvent.press(screen.getByTestId("scratchpad-turn-in-button"));
  expect(onTurnIn).toHaveBeenCalledWith(
    expect.objectContaining({
      text: "fraction",
      inputMode: "type",
    }),
  );

  // Switch to AAC board tab, tap a symbol, and turn in via AAC.
  onTurnIn.mockClear();
  fireEvent.press(screen.getByTestId("scratchpad-mode-aac"));
  expect(screen.getByTestId("scratchpad-aac-panel")).toBeTruthy();
  fireEvent.press(screen.getByText("need help"));
  fireEvent.press(screen.getByTestId("scratchpad-turn-in-button"));
  expect(onTurnIn).toHaveBeenCalledWith(
    expect.objectContaining({
      text: "need help",
      inputMode: "aac",
      aacSymbols: [{ id: "help", label: "need help" }],
    }),
  );
});

test("AG5 mobile HomeworkScratchpadSheet never fabricates text when drawing-only on non-ink steps", () => {
  const onTurnIn = jest.fn();
  render(
    <HomeworkScratchpadSheet
      learnerId="l-1"
      assignmentId="asg-draw"
      acceptsStrokes={false}
      onTurnIn={onTurnIn}
      onClose={jest.fn()}
      hitTarget={56}
    />,
  );

  // Without typed or AAC work, Turn in stays disabled and never submits fake text.
  fireEvent.press(screen.getByTestId("scratchpad-turn-in-button"));
  expect(onTurnIn).not.toHaveBeenCalled();
});

test('AG1-7 mobile HomeworkScratchpadSheet labels button "Send to chat" when submitsAnswer is false', () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");

  render(
    <HomeworkScratchpadSheet
      learnerId="l-1"
      assignmentId="asg-chat"
      acceptsStrokes={false}
      submitsAnswer={false}
      onTurnIn={jest.fn()}
      onClose={jest.fn()}
      hitTarget={56}
    />,
  );
  expect(screen.getByText("Send to chat")).toBeTruthy();

  const tutorStageSrc = readFileSync(path.resolve(__dirname, "../../screens/TutorStage.tsx"), "utf8");
  expect(tutorStageSrc).toMatch(
    /submitsAnswer=\{\s*session\.step\?\.kind === "ink" \|\|\s*session\.step\?\.kind === "speak" \|\|\s*session\.step\?\.kind === "intake"\s*\}/,
  );
});

