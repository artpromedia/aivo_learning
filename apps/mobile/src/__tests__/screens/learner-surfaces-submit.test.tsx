import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { LearnerSurfaces } from "@mobile/screens/LearnerSurfaces";

const mockCreateSession = jest.fn();
const mockSubmitScratchPad = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({}),
  useSessionUserId: () => "learner-1",
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));
jest.mock("@mobile/useData", () => ({
  useData: () => ({ data: { ticks: [], inputMethods: [] }, loading: false, error: null }),
}));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => () => "error" }));
jest.mock("@mobile/components/StateKit", () => ({
  DataState: ({ children }: { children: (data: unknown) => React.ReactNode }) =>
    children({ ticks: [], inputMethods: [] }),
}));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));
jest.mock("@mobile/components/ui", () => {
  const { View } = jest.requireActual("react-native");
  return { Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>, Tag: () => null };
});
jest.mock("@mobile/shared", () => ({
  api: {
    getLearnerSurfaces: jest.fn(),
    createScratchPadSession: (...args: unknown[]) => mockCreateSession(...args),
    autosaveScratchPad: jest.fn(async () => ({ status: "success" })),
    submitScratchPad: (...args: unknown[]) => mockSubmitScratchPad(...args),
  },
}));
jest.mock("@mobile/components/ScratchPadCanvasNative", () => {
  const { Pressable, Text, View } = jest.requireActual("react-native");
  return {
    ScratchPadCanvasNative: ({
      sessionId,
      disabled,
      onSubmit,
    }: {
      sessionId: string;
      disabled?: boolean;
      onSubmit: () => void;
    }) => (
      <View testID="native-scratch-canvas" accessibilityState={{ disabled: Boolean(disabled) }}>
        <Text>{sessionId}</Text>
        <Pressable testID="native-scratch-submit" disabled={disabled} onPress={onSubmit}>
          <Text>Submit work</Text>
        </Pressable>
      </View>
    ),
  };
});

describe("LearnerSurfaces scratch-pad submission", () => {
  beforeEach(() => {
    mockCreateSession.mockResolvedValue({
      status: "success",
      data: { session: { id: "session-1", template: "blank" }, pageId: "page-1" },
    });
    mockSubmitScratchPad
      .mockResolvedValueOnce({ status: "error", error: { code: "offline" } })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          submitted: true,
          duplicate: false,
          artifactId: "artifact-1",
          description: "unverified description",
          recognition: { confidenceBand: "uncertain" },
        },
      });
  });

  afterEach(() => jest.clearAllMocks());

  it("keeps drawing after a failure, retries, and does not show an unchecked description as recognized", async () => {
    render(<LearnerSurfaces />);
    fireEvent.press(screen.getByText("mobile.pages.learnerSurfaces.scratchpad"));
    await act(async () => {
      fireEvent.press(screen.getByText("mobile.pages.learnerSurfaces.openScratchPad"));
      await Promise.resolve();
    });

    await act(async () => {
      fireEvent.press(screen.getByTestId("native-scratch-submit"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("d02-native-scratch-submit-failed").props.accessibilityRole).toBe("alert");
    expect(screen.getByTestId("native-scratch-canvas").props.accessibilityState.disabled).toBe(false);

    await act(async () => {
      fireEvent.press(screen.getByText("redteamD02.scratchPad.tryAgain"));
      await Promise.resolve();
    });
    expect(mockSubmitScratchPad).toHaveBeenNthCalledWith(1, "session-1");
    expect(mockSubmitScratchPad).toHaveBeenNthCalledWith(2, "session-1");
    expect(screen.getByText("redteamD02.scratchPad.notChecked")).toBeTruthy();
    expect(screen.queryByText("unverified description")).toBeNull();
  });
});
