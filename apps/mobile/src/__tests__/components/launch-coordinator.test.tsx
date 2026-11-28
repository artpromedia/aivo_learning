import React from "react";
import { Text, View } from "react-native";
import { act, cleanupAsync, fireEvent, render } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import { LaunchCoordinator } from "../../launch/LaunchCoordinator";
import { useLaunch } from "../../launch/launchContext";
import { LAUNCH_RETRY_MS, SLOW_LAUNCH_MS } from "../../launch/launchState";

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock("@mobile/i18n", () => ({ useLocale: () => ({ locale: "en", dir: "ltr" }) }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: require("react-native").View }));

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };

beforeEach(() => {
  // Advance the launch deadlines without freezing React or InteractionManager.
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate", "nextTick", "queueMicrotask"] });
});

async function finishLaunchTest() {
  try {
    // Cancel the mounted coordinator's interaction task on the clock that
    // scheduled it, then flush work queued by React's unmount.
    await cleanupAsync();
    act(() => { jest.runOnlyPendingTimers(); });
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
}

function ProtectedRoute({ onMount }: { onMount: () => void }) {
  const { attempt, destinationLayout } = useLaunch();
  React.useEffect(onMount, [onMount]);
  return <View onLayout={destinationLayout} testID="resolved-route"><Text>My private dashboard {attempt}</Text></View>;
}

test("native splash is held through the initial layout; recovery becomes actionable without exposing the protected route", async () => {
  try {
    const onOpened = jest.fn();
    const onMount = jest.fn();
    const ui = render(<LaunchCoordinator onOpened={onOpened}><ProtectedRoute onMount={onMount} /></LaunchCoordinator>);
    expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalledTimes(1);
    fireEvent(ui.getByTestId("launch-waiting"), "layout", layout);
    await act(async () => {});
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    expect(ui.queryByText("My private dashboard 0")).toBeNull();

    act(() => { jest.advanceTimersByTime(SLOW_LAUNCH_MS); });
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    fireEvent(ui.getByTestId("launch-slow"), "layout", layout);
    await act(async () => {});
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);

    act(() => { jest.advanceTimersByTime(LAUNCH_RETRY_MS - SLOW_LAUNCH_MS); });
    fireEvent.press(ui.getByTestId("launch-retry"));
    expect(ui.getByTestId("launch-waiting")).toBeTruthy();
    expect(ui.queryByText("My private dashboard 1")).toBeNull();
    expect(onMount).toHaveBeenCalledTimes(1);

    fireEvent(ui.getByTestId("resolved-route", { includeHiddenElements: true }), "layout", layout);
    expect(ui.queryByTestId("launch-waiting")).toBeNull();
    expect(ui.getByText("My private dashboard 1")).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  } finally {
    await finishLaunchTest();
  }
}, 10_000); // Cold Jest workers transform the native waiting, slow and recovery views on first render.

test("an authorized destination layout opens immediately without waiting for either timer", async () => {
  try {
    const ui = render(<LaunchCoordinator onOpened={jest.fn()}><ProtectedRoute onMount={jest.fn()} /></LaunchCoordinator>);
    fireEvent(ui.getByTestId("resolved-route", { includeHiddenElements: true }), "layout", layout);
    expect(ui.getByText("My private dashboard 0")).toBeTruthy();
    expect(ui.queryByTestId("launch-waiting")).toBeNull();
    act(() => { jest.advanceTimersByTime(LAUNCH_RETRY_MS); });
    expect(ui.queryByTestId("launch-slow")).toBeNull();
    expect(ui.queryByTestId("launch-retry")).toBeNull();
  } finally {
    await finishLaunchTest();
  }
});
