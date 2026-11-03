import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readError, readLoading, readSuccess, mockUseData, resetTestState } from "./test-utils";
import { TeacherIep } from "@mobile/screens/TeacherIep";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
}));

describe("TeacherIep", () => {
  beforeEach(resetTestState);

  it("renders the roster, preserves IEP entry actions, and distinguishes read states", () => {
    mockUseData.mockReturnValue(readSuccess([{
      id: "learner-1",
      name: "Maya Chen",
      initials: "MC",
      focus: "Reading",
      hasIep: false,
    }]));
    const view = render(<TeacherIep />);
    fireEvent.press(screen.getByLabelText(/Maya Chen/));
    expect(screen.getByLabelText(/authorCta.*Maya Chen/)).toBeTruthy();
    expect(screen.getByLabelText(/importIep.*Maya Chen/)).toBeTruthy();

    mockUseData.mockReturnValue(readLoading());
    view.rerender(<TeacherIep />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();

    mockUseData.mockReturnValue(readSuccess([]));
    view.rerender(<TeacherIep />);
    expect(screen.getByText("iep.caseload.empty")).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<TeacherIep />);
    expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0);
  });
});
