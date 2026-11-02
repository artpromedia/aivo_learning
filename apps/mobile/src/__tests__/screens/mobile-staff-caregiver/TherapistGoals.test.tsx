import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { TherapistGoals } from "@mobile/screens/TherapistGoals";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("TherapistGoals", () => {
  beforeEach(resetTestState);

  it("shows a selected synthetic client and confirmed empty goals without write controls", () => {
    mockUseData
      .mockReturnValueOnce(readSuccess([{ id: "learner-1", name: "Maya Chen", hasIep: true }]))
      .mockReturnValueOnce(readSuccess([]));
    render(<TherapistGoals />);

    expect(screen.getByText("mobile.pages.therapistGoals.titleWithClient")).toBeTruthy();
    expect(screen.getByText("mobileFoundation.emptyTitle")).toBeTruthy();
    expect(screen.queryByText(/save|submit/i)).toBeNull();
  });

  it("shows loading and unavailable states without treating failed reads as empty", () => {
    mockUseData.mockReturnValueOnce(readLoading()).mockReturnValueOnce(readSuccess([]));
    const view = render(<TherapistGoals />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValueOnce(readSuccess([{ id: "learner-1", name: "Maya Chen" }]))
      .mockReturnValueOnce(readError());
    view.rerender(<TherapistGoals />);
    expect(screen.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();
  });

  it("renders a permission state for a denied caseload read", () => {
    mockUseData.mockReturnValueOnce(readError("FORBIDDEN")).mockReturnValueOnce(readSuccess([]));
    render(<TherapistGoals />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
  });
});
