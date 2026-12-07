import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { ErrorBoundary } from "@mobile/components/ErrorBoundary";

jest.mock("@mobile/crashReport", () => ({ reportBoundaryError: jest.fn() }));
jest.mock("@mobile/components/LanguageSheet", () => ({ PreAuthLanguageControl: () => null }));

const mockSpeak = jest.fn();
jest.mock("@mobile/speak", () => ({
  speak: (...args: unknown[]) => mockSpeak(...args),
}));

describe("B10 (RT-36): child-safe learner error screen", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSpeak.mockClear();
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("renders learner fallback with read-aloud, Back to Today, Ask a grown-up, and no 'saved' claim", () => {
    const onGoHome = jest.fn();
    function ThrowingScreen(): React.ReactElement {
      throw new Error("deterministic render crash");
    }

    render(
      <ErrorBoundary scope="stage" variant="learner" onGoHome={onGoHome}>
        <ThrowingScreen />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId("learner-error-fallback")).toBeTruthy();
    expect(screen.queryByText(/saved/i)).toBeNull();

    // Read aloud works
    fireEvent.press(screen.getByTestId("learner-error-read-aloud"));
    expect(mockSpeak).toHaveBeenCalledTimes(1);

    // Ask a grown-up reveals guidance
    fireEvent.press(screen.getByTestId("learner-error-grownup"));
    expect(screen.getByTestId("learner-error-grownup-hint")).toBeTruthy();

    // Back to Today navigates home
    fireEvent.press(screen.getByTestId("learner-error-home"));
    expect(onGoHome).toHaveBeenCalledTimes(1);
  });

  it("adult fallback also drops the unconditional 'saved' claim", () => {
    function ThrowingScreen(): React.ReactElement {
      throw new Error("adult render crash");
    }

    render(
      <ErrorBoundary scope="settings">
        <ThrowingScreen />
      </ErrorBoundary>,
    );

    expect(screen.queryByText(/saved/i)).toBeNull();
    expect(screen.getByTestId("error-retry")).toBeTruthy();
  });
});
