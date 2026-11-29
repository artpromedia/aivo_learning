import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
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

  it("opens mastery details for the selected learner and reads their separate points grade", () => {
    const mastery = readSuccess({ learners: [{ learnerId: "learner-1", name: "Maya Chen", avgMastery: 74, entries: [] }], subjects: [] });
    const points = readSuccess({ learners: [{ learnerId: "learner-1", name: "Maya Chen", scoredCount: 1, weightedGrade: 90, letterGrade: "A" }], categories: [] });
    mockUseData.mockImplementation((_loader, _deps, fallback) => "subjects" in fallback ? mastery : points);
    render(<TeacherGradebook />);
    fireEvent.press(screen.getByTestId("teacher-gradebook-mastery-learner-1"));
    expect(screen.getByTestId("teacher-gradebook-mastery-detail")).toBeTruthy();
    fireEvent.press(screen.getByTestId("teacher-gradebook-close-mastery"));
    expect(screen.queryByTestId("teacher-gradebook-mastery-detail")).toBeNull();
    fireEvent.press(screen.getByTestId("teacher-gradebook-tab-grades"));
    expect(screen.getByTestId("teacher-gradebook-tab-grades").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("teacher-gradebook-points-learner-1")).toBeTruthy();
    expect(screen.getByText("90% A")).toBeTruthy();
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
