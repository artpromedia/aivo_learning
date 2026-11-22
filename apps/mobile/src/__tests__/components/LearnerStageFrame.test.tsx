import * as React from "react";
import { Text, StyleSheet } from "react-native";
import { render, fireEvent, act } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LearnerStageFrame } from "@mobile/components/learner-stage/LearnerStageFrame.native";
import { StageAction } from "@mobile/components/learner-stage/StageAction.native";
import { StagePhaseTrackNative } from "@mobile/components/learner-stage/StagePhaseTrack.native";
import { LocaleProvider } from "@mobile/i18n";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";

const preferences: StagePreferences = { theme: "high-contrast", band: "early", reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "rtl" };
test("stage help and phase progress follow the selected language", () => {
  const result = render(
    <LocaleProvider initialLocale="es">
      <LearnerStageFrame preferences={preferences} onEvent={jest.fn()} slots={{ prompt: null, workspace: null, coach: <Text>Coach</Text>, exit: null, actions: null }} />
      <StagePhaseTrackNative stageIndex={2} />
    </LocaleProvider>,
  );
  expect(result.getByRole("button", { name: "Obtener ayuda" })).toBeTruthy();
  expect(result.getByLabelText("Progreso de la lección: Practicar")).toBeTruthy();
});
test("frame retains prompt, local workspace, persistent actions and exit", () => {
  const result = render(<LearnerStageFrame preferences={preferences} onEvent={jest.fn()} slots={{ prompt: <Text>Prompt</Text>, workspace: <Text>Workspace</Text>, coach: <Text>Coach</Text>, exit: <Text>Exit</Text>, actions: <Text>Next</Text> }} />);
  expect(result.getByTestId("learner-stage-workspace")).toBeTruthy();
  expect(result.getByTestId("learner-stage-actions")).toBeTruthy();
  expect(result.getByText("Exit")).toBeTruthy();
});
test("empty workspace still has exit and action slots", () => {
  const result = render(<LearnerStageFrame preferences={preferences} onEvent={jest.fn()} slots={{ prompt: null, workspace: null, exit: <Text>Exit</Text>, actions: <Text>Retry</Text> }} />);
  expect(result.getByText("Retry")).toBeTruthy();
});
test("compact header retains progress, phaseTrack, full visible prompt and reachable help target", () => {
  const onEvent = jest.fn();
  const result = render(
    <LearnerStageFrame
      minimumTarget={96}
      preferences={preferences}
      onEvent={onEvent}
      slots={{
        prompt: <Text>Complete prompt with both clauses</Text>,
        phaseTrack: <Text>Learn · Practice · Check</Text>,
        progress: <Text>2 / 11</Text>,
        coach: <Text>Tutor guidance</Text>,
        workspace: null,
        exit: <Text>Exit</Text>,
        actions: null,
      }}
    />,
  );
  expect(result.getByText("2 / 11")).toBeTruthy();
  expect(result.getByText("Learn · Practice · Check")).toBeTruthy();
  expect(result.getByText("Complete prompt with both clauses")).toBeTruthy();
  const helpButton = result.getByTestId("stage-jump-help");
  expect(StyleSheet.flatten(helpButton.props.style).minHeight).toBe(96);
  fireEvent.press(helpButton);
  expect(onEvent).toHaveBeenCalledWith({ type: "HELP_REQUESTED", actionId: "stage-jump-help" });
});
test("keeps all four safe-area edges clear, including landscape notches", () => {
  const result = render(<SafeAreaInsetsContext.Provider value={{ top: 40, bottom: 30, left: 60, right: 50 }}><LearnerStageFrame preferences={preferences} onEvent={jest.fn()} slots={{ prompt: <Text>Prompt</Text>, workspace: null, exit: <Text>Exit</Text>, actions: <Text>Next</Text> }} /></SafeAreaInsetsContext.Provider>);
  expect(StyleSheet.flatten(result.getByTestId("learner-stage-frame").props.style)).toMatchObject({ paddingTop: 40, paddingBottom: 30, paddingLeft: 60, paddingRight: 50 });
});
test("one accepted activation remains busy until settled", async () => {
  let resolve!: () => void;
  const press = jest.fn(() => new Promise<void>((done) => { resolve = done; }));
  const result = render(<StageAction preferences={preferences} actionId="next" label="Next" primary onPress={press}>Next</StageAction>);
  fireEvent.press(result.getByRole("button"));
  fireEvent.press(result.getByRole("button"));
  expect(press).toHaveBeenCalledTimes(1);
  await act(async () => resolve());
  expect(result.getByRole("button").props.accessibilityState.busy).toBe(false);
});
test("error settlement releases the action without blocking help", async () => {
  const help = jest.fn();
  const result = render(<><StageAction preferences={preferences} minimumTarget={72} actionId="retry" label="Retry" primary onPress={async () => { throw new Error("offline"); }}>Retry</StageAction><StageAction preferences={preferences} actionId="help" label="Help" onPress={help}>Help</StageAction></>);
  const retry = result.getByRole("button", { name: "Retry" });
  expect(StyleSheet.flatten(retry.props.style).minHeight).toBe(72);
  await act(async () => { await expect(fireEvent.press(retry)).rejects.toThrow("offline"); });
  expect(result.getByRole("button", { name: "Retry" }).props.accessibilityState.busy).toBe(false);
  fireEvent.press(result.getByRole("button", { name: "Help" }));
  expect(help).toHaveBeenCalledTimes(1);
});
