import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { ParentBrain } from "@mobile/screens/ParentBrain";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useLearnerApiId: () => "learner-1",
}));
jest.mock("@mobile/routeParity", () => ({ navIntent: jest.fn(), resolveDeepRoute: jest.fn() }));
jest.mock("@mobile/screens/BrainInsights", () => ({ BrainInsights: () => null }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("ParentBrain", () => {
  beforeEach(resetTestState);

  it("renders a synthetic task and server-confirmed empty state", () => {
    mockUseData.mockReturnValue(readSuccess({
      tasks: [{ id: "task-1", title: "Review reading plan", body: "A small practice goal", status: "active", readAt: null }],
      unreadCount: 1,
      escalatedCount: 0,
    }));
    const view = render(<ParentBrain />);
    expect(screen.getByText("Review reading plan")).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess({ tasks: [], unreadCount: 0, escalatedCount: 0 }));
    view.rerender(<ParentBrain />);
    expect(screen.getByText("mobile.pages.parentBrain.noTasks")).toBeTruthy();
  });

  it("distinguishes loading, unavailable, and denied task reads", () => {
    mockUseData.mockReturnValue(readLoading());
    const view = render(<ParentBrain />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<ParentBrain />);
    expect(screen.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError("FORBIDDEN"));
    view.rerender(<ParentBrain />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
  });
});
