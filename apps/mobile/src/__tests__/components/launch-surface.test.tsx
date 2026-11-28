import React from "react";
import { AccessibilityInfo, ActivityIndicator, Dimensions, Image, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { LaunchSurface, LAUNCH_CANVAS } from "../../launch/LaunchSurface";
import { launchCopy } from "../../launch/launchCopy";

let mockLocale: "en" | "ar" = "en";
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: mockLocale, dir: mockLocale === "ar" ? "rtl" : "ltr" }),
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return { SafeAreaView: View };
});

test("first drawable canvas needs no font, text or spinner and reports its layout", () => {
  const onLayout = jest.fn();
  const ui = render(<LaunchSurface frame="waiting" onLayout={onLayout} onRetry={jest.fn()} />);
  const frame = ui.getByTestId("launch-waiting");
  expect(StyleSheet.flatten(frame.props.style).backgroundColor).toBe(LAUNCH_CANVAS);
  fireEvent(frame, "layout", { nativeEvent: { layout: { width: 360, height: 740 } } });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(ui.UNSAFE_queryAllByType(Text)).toHaveLength(0);
  expect(ui.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  expect(ui.UNSAFE_getByType(Image).props.accessible).toBe(false);
});

test("the translated slow state uses a single polite, static announcement in RTL", () => {
  mockLocale = "ar";
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
  const props = { frame: "slow" as const, onLayout: jest.fn(), onRetry: jest.fn() };
  try {
    const ui = render(<LaunchSurface {...props} />);
    const title = ui.getByText(launchCopy.ar.slow);
    expect(title.props.accessibilityLiveRegion).toBe("polite");
    expect(StyleSheet.flatten(title.props.style).writingDirection).toBe("rtl");
    // Both motion preferences use a static surface. No spinner or motion control.
    expect(ui.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    ui.rerender(<LaunchSurface {...props} />);
    if (Platform.OS === "ios") expect(announce).toHaveBeenCalledTimes(1);
    expect(ui.queryByTestId("launch-retry")).toBeNull();
  } finally {
    mockLocale = "en";
    announce.mockRestore();
  }
});

test("offline has a retry, permits scaling/scroll and never offers to abandon a protected session", () => {
  const retry = jest.fn();
  const ui = render(<LaunchSurface frame="offline" onLayout={jest.fn()} onRetry={retry} onSignIn={jest.fn()} />);
  expect(ui.getByText(launchCopy.en.offline)).toBeTruthy();
  const button = ui.getByRole("button", { name: launchCopy.en.retry });
  expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
  expect(ui.UNSAFE_getByType(ScrollView)).toBeTruthy();
  for (const text of ui.UNSAFE_getAllByType(Text)) {
    expect(text.props.allowFontScaling).not.toBe(false);
    expect(text.props.numberOfLines).toBeUndefined();
    expect(text.props.maxFontSizeMultiplier).toBeUndefined();
  }
  expect(ui.queryByTestId("launch-sign-in")).toBeNull();
  fireEvent.press(button);
  expect(retry).toHaveBeenCalledTimes(1);
});

test("failed restoration retries or starts sign-in only when the owning controller permits it", () => {
  const retry = jest.fn();
  const signIn = jest.fn();
  const ui = render(<LaunchSurface frame="failed" onLayout={jest.fn()} onRetry={retry} />);
  expect(ui.queryByTestId("launch-sign-in")).toBeNull();
  fireEvent.press(ui.getByTestId("launch-retry"));
  expect(retry).toHaveBeenCalledTimes(1);
  ui.rerender(<LaunchSurface frame="failed" onLayout={jest.fn()} onRetry={retry} onSignIn={signIn} />);
  fireEvent.press(ui.getByTestId("launch-sign-in"));
  expect(signIn).toHaveBeenCalledTimes(1);
});

test("compact landscape at 200% text and reduced motion still exposes the offline recovery action", () => {
  const current = Dimensions.get("window");
  const screen = Dimensions.get("screen");
  const requested = { ...current, width: 690, height: 320, fontScale: 2 };
  const reduced = jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  try {
    Dimensions.set({ window: requested, screen: requested });
    const retry = jest.fn();
    const ui = render(<LaunchSurface frame="offline" onLayout={jest.fn()} onRetry={retry} />);
    expect(Dimensions.get("window").fontScale).toBe(2);
    expect(ui.UNSAFE_getByType(ScrollView)).toBeTruthy();
    expect(ui.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
    const submit = ui.getByRole("button", { name: launchCopy.en.retry });
    fireEvent.press(submit);
    expect(retry).toHaveBeenCalledTimes(1);
  } finally {
    Dimensions.set({ window: current, screen });
    reduced.mockRestore();
  }
});
