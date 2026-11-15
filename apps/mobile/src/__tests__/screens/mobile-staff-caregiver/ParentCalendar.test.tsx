import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockGuardianState, readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { ParentCalendar } from "@mobile/screens/ParentCalendar";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
  present: (data: unknown) => ({ status: "success", data, reload: jest.fn() }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
const mockApiFns: Record<string, jest.Mock> = {};
jest.mock("@mobile/shared", () => ({
  api: new Proxy({}, { get: (_t, key: string) => (mockApiFns[key] ??= jest.fn()) }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  ScopeGate: ({ children, noAccess }: { children: React.ReactNode; noAccess: boolean }) =>
    noAccess ? require("react").createElement(require("react-native").Text, null, "permission denied") : children,
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));

describe("ParentCalendar", () => {
  beforeEach(resetTestState);

  it("renders upcoming events and honest loading, empty, and unavailable states", () => {
    mockUseData.mockReturnValue(readSuccess([{
      id: "event-1",
      title: "Family support meeting",
      startsAt: "2026-04-03T09:00:00.000Z",
      endsAt: null,
      kind: "meeting",
    }]));
    const view = render(<ParentCalendar />);
    expect(screen.getByText("Family support meeting")).toBeTruthy();
    expect(screen.getByText(/scheduledSessions/)).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<ParentCalendar />);
    expect(screen.getAllByText(/loadingTitle/).length).toBeGreaterThan(0);

    mockUseData.mockReturnValue(readSuccess([]));
    view.rerender(<ParentCalendar />);
    expect(screen.getAllByText(/emptyTitle/).length).toBeGreaterThan(0);

    mockUseData.mockReturnValue(readError());
    view.rerender(<ParentCalendar />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);

    mockGuardianState.noAccess = true;
    view.rerender(<ParentCalendar />);
    expect(screen.getByText("permission denied")).toBeTruthy();
  });

  it("D2: asks for the current UTC month it shows (YYYY-MM), and re-reads when the month changes", () => {
    render(<ParentCalendar />);
    const [loader, deps] = mockUseData.mock.calls[0] as [() => unknown, unknown[]];
    loader();
    const month = new Date().toISOString().slice(0, 7);
    expect(month).toMatch(/^\d{4}-\d{2}$/);
    expect(mockApiFns.listCalendarEvents).toHaveBeenCalledWith("learner-1", month);
    expect(deps).toContain(month);
  });
});
