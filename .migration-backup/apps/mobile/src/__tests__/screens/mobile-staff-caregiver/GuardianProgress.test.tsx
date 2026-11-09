import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockGuardianState, readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { GuardianProgress } from "@mobile/screens/GuardianProgress";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
  present: (data: unknown) => ({ status: "success", data, reload: jest.fn() }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({}) }));
jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  ScopeGate: ({ children, noAccess }: { children: React.ReactNode; noAccess: boolean }) =>
    noAccess ? require("react").createElement(require("react-native").Text, null, "permission denied") : children,
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));
jest.mock("@mobile/components/RoleBits", () => ({ MasteryView: () => <></> }));
jest.mock("@mobile/components/AdaptiveDomain", () => ({ LatestSessionEvidenceSection: () => <></> }));

describe("GuardianProgress", () => {
  beforeEach(resetTestState);

  it("renders confirmed mastery and distinguishes loading, empty, and unavailable reads", () => {
    mockUseData.mockReturnValue(readSuccess({ overallPct: 74 }));
    const view = render(<GuardianProgress />);
    expect(screen.getByText("mobile.pages.guardianProgress.title")).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<GuardianProgress />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess(undefined));
    view.rerender(<GuardianProgress />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);

    mockUseData.mockReturnValue(readError());
    view.rerender(<GuardianProgress />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);

    mockGuardianState.noAccess = true;
    view.rerender(<GuardianProgress />);
    expect(screen.getByText("permission denied")).toBeTruthy();
  });
});
