import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { TeacherCalendar } from "@mobile/screens/TeacherCalendar";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("TeacherCalendar", () => {
  beforeEach(resetTestState);

  it("renders events and distinguishes loading, confirmed empty, unavailable, and permission states", () => {
    mockUseData.mockReturnValue(readSuccess([{
      id: "event-1",
      title: "Maya Chen · annual IEP review",
      date: "2026-04-03T09:00:00.000Z",
      kind: "iep",
    }]));
    const view = render(<TeacherCalendar />);
    expect(screen.getByText("Maya Chen · annual IEP review")).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<TeacherCalendar />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess([]));
    view.rerender(<TeacherCalendar />);
    expect(screen.getByText(/emptyTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<TeacherCalendar />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByText("mobileFoundation.retry"));

    mockUseData.mockReturnValue(readError("FORBIDDEN"));
    view.rerender(<TeacherCalendar />);
    expect(screen.getAllByText(/permission/).length).toBeGreaterThan(0);
  });
});
