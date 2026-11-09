/**
 * Cross-domain bridge try-it on mobile (parity with web BridgeToolView): the
 * tool renders from the WIRE step, the model answer and explanation appear
 * only after "Check my thinking", nothing is sent to the server, and the
 * teach step still advances with its own acknowledge.
 */
import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { CROSS_DOMAIN_RELATIONS } from "@aivo/pedagogy";
import { BridgeToolNative, type BridgeTool } from "../../components/BridgeToolNative";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

const toolOf = (id: string) => CROSS_DOMAIN_RELATIONS.find((r) => r.id === id)!.bridge!.tool as BridgeTool;

it("observation table: pick a row; the backing row and explanation appear only after checking", () => {
  const tool = toolOf("XD-ELA-SCI-002");
  if (tool.kind !== "observation_table") throw new Error("fixture changed");
  const { getByTestId, queryByTestId, getByText } = render(<BridgeToolNative tool={tool} tutor={tutor} largeText={false} />);
  expect(queryByTestId("bridge-explanation")).toBeNull();
  fireEvent.press(getByTestId("bridge-row-0"));
  expect(getByTestId("bridge-row-0").props.accessibilityState.selected).toBe(true);
  fireEvent.press(getByTestId("bridge-row-2"));
  expect(getByTestId("bridge-row-0").props.accessibilityState.selected).toBe(false);
  fireEvent.press(getByTestId("bridge-check"));
  expect(getByText(tool.explanation)).toBeTruthy();
  fireEvent.press(getByTestId("bridge-again"));
  expect(queryByTestId("bridge-explanation")).toBeNull();
  expect(getByTestId("bridge-row-2").props.accessibilityState.selected).toBe(false);
});

it("sorter: each statement takes one role; the explanation never names an operation", () => {
  const tool = toolOf("XD-ELA-MATH-001");
  if (tool.kind !== "given_unknown_sorter") throw new Error("fixture changed");
  const { getByTestId } = render(<BridgeToolNative tool={tool} tutor={tutor} largeText />);
  fireEvent.press(getByTestId("bridge-sort-3-given"));
  fireEvent.press(getByTestId("bridge-sort-3-asked"));
  expect(getByTestId("bridge-sort-3-asked").props.accessibilityState.selected).toBe(true);
  expect(getByTestId("bridge-sort-3-given").props.accessibilityState.selected).toBe(false);
  fireEvent.press(getByTestId("bridge-check"));
  expect(getByTestId("bridge-explanation").props.children).not.toMatch(/multipl|divid|times/i);
});

it("highlighter: sentences toggle as checkboxes", () => {
  const tool = toolOf("XD-ELA-SCI-001");
  if (tool.kind !== "evidence_highlighter") throw new Error("fixture changed");
  const { getByTestId } = render(<BridgeToolNative tool={tool} tutor={tutor} largeText={false} />);
  fireEvent.press(getByTestId("bridge-sentence-1"));
  expect(getByTestId("bridge-sentence-1").props.accessibilityState.checked).toBe(true);
  fireEvent.press(getByTestId("bridge-sentence-1"));
  expect(getByTestId("bridge-sentence-1").props.accessibilityState.checked).toBe(false);
});

it("on a teach step the try-it shows with the last chunk and never sends an answer; the step still advances", () => {
  const tool = toolOf("XD-ELA-SCI-002");
  const onAnswer = jest.fn(async () => null);
  const props = {
    step: { id: "xd-XD-ELA-SCI-002", kind: "teach", stage: "learn", title: "Point to the proof in the data", prompt: "cue", chunks: ["one", "two"], bridgeTool: tool },
    lesson: {},
    renderProfile: { chunking: true },
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer,
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    onStuck: jest.fn(),
    online: true,
  } as unknown as StepActivityProps;
  const { getByTestId, queryByTestId } = render(<StepActivity {...props} />);
  expect(queryByTestId("bridge-tool")).toBeNull();
  fireEvent.press(getByTestId("lesson-advance"));
  expect(getByTestId("bridge-tool")).toBeTruthy();
  fireEvent.press(getByTestId("bridge-row-1"));
  fireEvent.press(getByTestId("bridge-check"));
  expect(onAnswer).not.toHaveBeenCalled();
  fireEvent.press(getByTestId("lesson-advance"));
  expect(onAnswer).toHaveBeenCalledTimes(1);
  expect((onAnswer.mock.calls[0] as unknown[])[0]).toEqual({ acknowledged: true });
});
