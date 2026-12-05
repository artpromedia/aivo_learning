import * as React from "react";
import { render } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { firstPendingDomainReview, TeacherHome } from "@mobile/screens/TeacherHome";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TeacherHome", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "teacher";
    mockUseData.mockImplementation((_loader, _deps, initialData) => ({
      status: "success",
      data: initialData,
      reload: jest.fn(),
    }));
  });

  it("renders the teacher home from confirmed server reads", () => {
    expect(render(<TeacherHome />).toJSON()).toBeTruthy();
  });

  it("uses the first pending domain review as the only primary action", () => {
    const ok = (data: unknown) => ({ status: "success", data, reload: jest.fn() });
    mockUseData
      .mockImplementationOnce(() => ok([{ id: "learner-1", name: "Maya", hasIep: false }]) as never)
      .mockImplementationOnce(() => ok([]) as never)
      .mockImplementationOnce(() => ok([]) as never)
      .mockImplementationOnce(() => ok({ reviews: [{
        learnerId: "learner-1",
        learnerName: "Maya",
        reviewId: "review-1",
        status: "pending",
        domain: "Math",
      }] }) as never);

    const screen = render(<TeacherHome />);
    expect(screen.getByText("teacher.home.primary.domainReview.cta")).toBeTruthy();
    expect(screen.queryByText("teacher.home.openStudents")).toBeNull();
  });

  it("uses Open students as the primary action when there is no pending review", () => {
    const ok = (data: unknown) => ({ status: "success", data, reload: jest.fn() });
    mockUseData
      .mockImplementationOnce(() => ok([{ id: "learner-1", name: "Maya", hasIep: false }]) as never)
      .mockImplementationOnce(() => ok([]) as never)
      .mockImplementationOnce(() => ok([]) as never)
      .mockImplementationOnce(() => ok({ reviews: [] }) as never);

    const screen = render(<TeacherHome />);
    expect(screen.getByText("teacher.home.openStudents")).toBeTruthy();
    expect(screen.queryByText("teacher.home.primary.domainReview.cta")).toBeNull();
  });

  it("selects the first pending domain review as the primary review action", () => {
    const first = { reviewId: "review-1", status: "pending" };
    const second = { reviewId: "review-2", status: "pending" };
    expect(firstPendingDomainReview([
      { reviewId: "review-complete", status: "completed" },
      first,
      second,
    ] as never)?.reviewId).toBe("review-1");
    expect(firstPendingDomainReview([])).toBeUndefined();
  });

  it("RT-51: empty TeacherHome offers Add learner action that opens learner provisioning", () => {
    const { fireEvent } = require("@testing-library/react-native");
    mockAppState.screen = "home";
    const screen = render(<TeacherHome />);
    const btn = screen.getByTestId("teacher-home-empty-add-learner");
    fireEvent.press(btn);
    expect(mockAppState.setScreen).toHaveBeenCalledWith("provision");
  });
});
