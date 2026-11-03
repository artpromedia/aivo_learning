import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockAppState, mockGuardianState, readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { ParentSessions } from "@mobile/screens/ParentSessions";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
  present: (data: unknown) => ({ status: "success", data, reload: jest.fn() }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionUserId: () => "adult-1",
  useRouteIntent: () => null,
}));
jest.mock("@mobile/routeParity", () => ({ navIntent: (value: unknown) => value }));
jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  ScopeGate: ({ children, noAccess }: { children: React.ReactNode; noAccess: boolean }) =>
    noAccess ? require("react").createElement(require("react-native").Text, null, "permission denied") : children,
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));

describe("ParentSessions", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.setScreen.mockClear();
  });

  it("renders the sessions list and distinguishes loading, confirmed empty, and unavailable results", () => {
    mockUseData.mockReturnValue(readSuccess([{
      id: "session-1",
      learnerId: "learner-1",
      title: "Reading lesson",
      startsAt: "2026-04-03T09:00:00.000Z",
      endsAt: null,
      kind: "ai_lesson",
    }]));
    const view = render(<ParentSessions />);
    expect(screen.getByText("mobile.pages.parentSessions.title")).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<ParentSessions />);
    expect(screen.getAllByText(/loadingTitle/).length).toBeGreaterThan(0);

    mockUseData.mockReturnValue(readSuccess([]));
    view.rerender(<ParentSessions />);
    expect(screen.getByText(/emptyTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<ParentSessions />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);

    mockGuardianState.noAccess = true;
    view.rerender(<ParentSessions />);
    expect(screen.getByText("permission denied")).toBeTruthy();
  });
});
