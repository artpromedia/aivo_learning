import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { TeacherGradebook } from "@mobile/screens/TeacherGradebook";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("TeacherGradebook", () => {
  beforeEach(resetTestState);

  it("renders synthetic mastery data and a confirmed empty grades view", () => {
    mockUseData.mockReturnValue(readSuccess({ learners: [{ learnerId: "learner-1", name: "Maya Chen", avgMastery: 74, entries: [] }], subjects: [] }));
    render(<TeacherGradebook />);
    expect(screen.getByText("Maya Chen")).toBeTruthy();
  });

  it("distinguishes loading, confirmed empty, unavailable, and permission states", () => {
    mockUseData.mockReturnValue(readLoading());
    const view = render(<TeacherGradebook />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess({ learners: [], subjects: [] }));
    view.rerender(<TeacherGradebook />);
    expect(screen.getByText("mobileFoundation.emptyTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<TeacherGradebook />);
    expect(screen.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError("FORBIDDEN"));
    view.rerender(<TeacherGradebook />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
  });
});
