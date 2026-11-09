import * as React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
import {
  MOBILE_THEME, MobileButton, MobileCard, MobileConnectionBanner, MobileField,
  MobileHeader, MobileListRow, MobileScreen, MobileState, MobileThemeProvider,
} from "@mobile/components/mobile-foundation";
import { C, FONT, TARGET } from "@mobile/theme";

it.each(["loading", "unavailable", "empty", "permission", "error"] as const)("renders the explicit %s state without fabricated data", (kind) => {
  const retry = jest.fn();
  render(<MobileState kind={kind} onRetry={retry} testID="state" />);
  expect(screen.getByTestId("state")).toBeTruthy();
  if (kind === "loading") expect(screen.queryByRole("button")).toBeNull();
  else { fireEvent.press(screen.getByRole("button", { name: "Retry" })); expect(retry).toHaveBeenCalledTimes(1); }
  if (kind !== "empty") expect(screen.queryByText("No records")).toBeNull();
});

it("keeps adult forest and learner violet actions token-aligned with large focusable targets", () => {
  const press = jest.fn();
  const { rerender } = render(<MobileThemeProvider tone="adult"><MobileButton label="Continue" onPress={press} /></MobileThemeProvider>);
  const button = screen.getByRole("button");
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ backgroundColor: C.actionBg, minHeight: TARGET.min });
  expect(MOBILE_THEME.font.heading).toBe(FONT.heading);
  fireEvent(button, "focus");
  expect(StyleSheet.flatten(screen.getByRole("button").props.style)).toMatchObject({ borderWidth: 2, borderColor: C.actionBg });
  fireEvent.press(button);
  expect(press).toHaveBeenCalledTimes(1);
  rerender(<MobileThemeProvider tone="learner"><MobileButton label="Continue" onPress={press} /></MobileThemeProvider>);
  expect(StyleSheet.flatten(screen.getByRole("button").props.style).backgroundColor).toBe(C.primary);
  rerender(<MobileThemeProvider tone="adult"><MobileButton label="Continue" onPress={press} loading /></MobileThemeProvider>);
  expect(screen.getByRole("button")).toBeDisabled();
  expect(screen.getByRole("button").props.accessibilityState.busy).toBe(true);
});

describe.each(["adult", "learner"] as const)("%s focus rings", (tone) => {
  it.each(["button", "field", "row"] as const)("uses the action colour only while the %s is focused", (control) => {
    const element = control === "button" ? <MobileButton label="Control" onPress={() => {}} />
      : control === "field" ? <MobileField label="Control" />
        : <MobileListRow title="Control" onPress={() => {}} />;
    render(<MobileThemeProvider tone={tone}>{element}</MobileThemeProvider>);
    const getControl = () => control === "field" ? screen.getByLabelText("Control") : screen.getByRole("button", { name: "Control" });
    expect(StyleSheet.flatten(getControl().props.style).outlineWidth).toBeUndefined();
    fireEvent(getControl(), "focus");
    expect(StyleSheet.flatten(getControl().props.style)).toMatchObject({
      borderColor: tone === "adult" ? C.actionBg : C.primary,
      outlineColor: tone === "adult" ? C.actionBg : C.primary,
      borderWidth: 2, outlineWidth: 2, outlineOffset: 2,
    });
    fireEvent(getControl(), "blur");
    expect(StyleSheet.flatten(getControl().props.style).outlineWidth).toBeUndefined();
    expect(StyleSheet.flatten(getControl().props.style).outlineColor).toBeUndefined();
  });
});

it("only reports caller-confirmed connection state, retries offline and blocks duplicate reconnects", () => {
  const retry = jest.fn();
  const { rerender } = render(<MobileConnectionBanner status="offline" onRetry={retry} />);
  expect(screen.getByText("Live data is unavailable. Reconnect before making changes.")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(retry).toHaveBeenCalledTimes(1);
  rerender(<MobileConnectionBanner status="reconnecting" onRetry={retry} />);
  expect(screen.getByRole("button")).toBeDisabled();
});

it("renders a safe-area/keyboard scaffold, branded header, card and populated actionable row", () => {
  const back = jest.fn();
  const press = jest.fn();
  render(<SafeAreaProvider><MobileScreen testID="screen" header={<MobileHeader title="Your plan" brand onBack={back} />}>
    <MobileCard title="Goals"><MobileListRow title="Read together" description="Confirmed plan detail" onPress={press} icon="resources" /></MobileCard>
  </MobileScreen></SafeAreaProvider>);
  expect(screen.getByTestId("screen")).toBeTruthy();
  expect(screen.getByLabelText("Aivo Learning")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Back" }));
  fireEvent.press(screen.getByText("Read together"));
  expect(back).toHaveBeenCalledTimes(1);
  expect(press).toHaveBeenCalledTimes(1);
});

it("fields keep labels, hints, errors, multiline sizing and keyboard callbacks accessible", () => {
  const change = jest.fn();
  render(<MobileField label="Notes" hint="Optional" error="Please review" value="" onChangeText={change} multiline />);
  const input = screen.getByLabelText("Notes");
  expect(input.props.accessibilityHint).toBe("Please review");
  expect(input.props.allowFontScaling).not.toBe(false);
  expect(StyleSheet.flatten(input.props.style).minHeight).toBeGreaterThanOrEqual(44);
  fireEvent.changeText(input, "Updated");
  expect(change).toHaveBeenCalledWith("Updated");
  expect(screen.getByText("Please review").props.accessibilityRole).toBe("alert");
});
