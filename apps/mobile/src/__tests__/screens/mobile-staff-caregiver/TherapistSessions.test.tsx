import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
  useRouteIntent: () => ({ params: {} }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TherapistSessions", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "therapist";
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("renders the sessions screen without claiming proposal-only guarantees", () => {
    const view = render(<TherapistSessions />);
    expect(view.toJSON()).toBeTruthy();
    expect(screen.queryByText(/conflict comparison|offline replay/i)).toBeNull();
  });

  it("toggles the composer for a specific session and disables saving an empty note", () => {
    const session = { id: "session-1", learnerId: "learner-1", title: "Reading support", kind: "therapy", startsAt: "2026-04-03T09:00:00.000Z" };
    const sessions = { status: "success", data: [session], reload: jest.fn() };
    const emptyNotes = { status: "success", data: [], reload: jest.fn() };
    mockUseData.mockImplementation((_loader, deps) => deps[0] === "tenant-1" ? sessions : emptyNotes);
    render(<TherapistSessions />);

    fireEvent.press(screen.getByTestId("therapist-session-session-1"));
    expect(screen.getByTestId("therapist-session-session-1").props.accessibilityState.expanded).toBe(true);
    expect(screen.getByTestId("therapist-session-notes-session-1")).toBeTruthy();
    expect(screen.getByTestId("therapist-session-note-save-session-1").props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByTestId("therapist-session-note-draft-session-1"), "Synthetic therapy observation");
    expect(screen.getByTestId("therapist-session-note-save-session-1").props.accessibilityState.disabled).toBe(false);
    fireEvent.press(screen.getByTestId("therapist-session-session-1"));
    expect(screen.queryByTestId("therapist-session-notes-session-1")).toBeNull();
  });
});
