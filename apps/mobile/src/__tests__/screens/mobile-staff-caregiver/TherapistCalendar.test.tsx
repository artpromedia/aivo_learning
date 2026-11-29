import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { TherapistCalendar } from "@mobile/screens/TherapistCalendar";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/AppContext", () => ({ useSessionTenantId: () => "tenant-1" }));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("TherapistCalendar", () => {
  beforeEach(resetTestState);

  it("renders therapy sessions and maps loading, confirmed empty, and unavailable results", () => {
    mockUseData.mockReturnValue(readSuccess([{
      id: "session-1",
      title: "Reading support",
      startsAt: "2026-04-03T09:00:00.000Z",
      endsAt: null,
      kind: "therapy",
      focus: "Reading",
    }]));
    const view = render(<TherapistCalendar />);
    expect(screen.getByTestId("therapist-calendar-session-session-1")).toBeTruthy();
    expect(screen.getByText("Reading support")).toBeTruthy();
    expect(screen.getByText(/· Reading/)).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<TherapistCalendar />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess([]));
    view.rerender(<TherapistCalendar />);
    expect(screen.getByText(/emptyTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<TherapistCalendar />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);
  });
});
