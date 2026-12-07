import * as React from "react";
import { Text, View } from "react-native";
import { act, cleanupAsync, fireEvent, render, waitFor } from "@testing-library/react-native";
import { LaunchCoordinator } from "@mobile/launch/LaunchCoordinator";
import { useLaunch } from "@mobile/launch/launchContext";
import { ErrorBoundary } from "@mobile/components/ErrorBoundary";

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: require("react-native").View }));
jest.mock("@mobile/crashReport", () => ({ reportBoundaryError: jest.fn() }));
jest.mock("@mobile/components/LanguageSheet", () => ({ PreAuthLanguageControl: () => null }));

const mockCheckForUpdate = jest.fn(async () => ({ isAvailable: true }));
const mockFetchUpdate = jest.fn(async () => ({ isNew: true }));
const mockReload = jest.fn(async () => undefined);
let mockUpdatesEnabled = true;

jest.mock("expo-updates", () => ({
  get isEnabled() {
    return mockUpdatesEnabled;
  },
  checkForUpdateAsync: () => mockCheckForUpdate(),
  fetchUpdateAsync: () => mockFetchUpdate(),
  reloadAsync: () => mockReload(),
}));

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };

describe("B3 (RT-08): launch render error recovery and OTA update check", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate", "nextTick", "queueMicrotask"] });
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockCheckForUpdate.mockClear();
    mockFetchUpdate.mockClear();
    mockReload.mockClear();
    mockUpdatesEnabled = true;
  });

  afterEach(async () => {
    try {
      await cleanupAsync();
      act(() => { jest.runOnlyPendingTimers(); });
    } finally {
      jest.useRealTimers();
      consoleErrorSpy.mockRestore();
    }
  });

  test("LaunchCoordinator > ErrorBoundary > child that throws once shows failed state immediately and launch-retry renders child", async () => {
    function ThrowOnceChild() {
      const { attempt, destinationLayout } = useLaunch();
      if (attempt === 0) {
        throw new Error("launch crash");
      }
      return (
        <View onLayout={destinationLayout} testID="recovered-child">
          <Text>App loaded cleanly</Text>
        </View>
      );
    }

    const ui = render(
      <LaunchCoordinator onOpened={jest.fn()}>
        <ErrorBoundary>
          <ThrowOnceChild />
        </ErrorBoundary>
      </LaunchCoordinator>,
    );

    // Failed state appears immediately without waiting for any launch timeout.
    expect(ui.getByTestId("launch-failed")).toBeTruthy();
    expect(ui.getByTestId("launch-retry")).toBeTruthy();

    // Pressing launch-retry resets ErrorBoundary and renders the child.
    fireEvent.press(ui.getByTestId("launch-retry"));
    const child = ui.getByTestId("recovered-child", { includeHiddenElements: true });
    fireEvent(child, "layout", layout);
    await act(async () => {});

    expect(ui.getByText("App loaded cleanly")).toBeTruthy();
    expect(ui.queryByTestId("launch-failed")).toBeNull();
  }, 15_000);

  test("root fallback calls expo-updates check, fetch, and reload when Updates.isEnabled is true", async () => {
    function AlwaysThrows(): React.ReactElement {
      throw new Error("boom");
    }

    const ui = render(
      <ErrorBoundary>
        <AlwaysThrows />
      </ErrorBoundary>,
    );

    const checkBtn = await ui.findByTestId("error-check-update");
    fireEvent.press(checkBtn);

    await waitFor(() => expect(mockCheckForUpdate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockFetchUpdate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockReload).toHaveBeenCalledTimes(1));
  });

  test("root fallback shows plain notice when Updates.isEnabled is false", async () => {
    mockUpdatesEnabled = false;
    function AlwaysThrows(): React.ReactElement {
      throw new Error("boom");
    }

    const ui = render(
      <ErrorBoundary>
        <AlwaysThrows />
      </ErrorBoundary>,
    );

    fireEvent.press(await ui.findByTestId("error-check-update"));
    expect(await ui.findByText(/Updates aren't available/i)).toBeTruthy();
    expect(mockCheckForUpdate).not.toHaveBeenCalled();
  });
});
