import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { mockAppState, resetTestState } from "./test-utils";
import { Assessment } from "@mobile/screens/Assessment";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/components/AssessmentForm", () => ({ AssessmentForm: () => null }));

describe("Assessment", () => {
  beforeEach(resetTestState);

  it("keeps the invited learner and assessor role, and preserves save-exit and no-learner navigation", () => {
    const view = render(<Assessment />);
    expect(screen.getByTestId("assessment-root")).toBeTruthy();
    expect(screen.getByText("mobile.pages.assessment.assessing")).toBeTruthy();
    fireEvent.press(screen.getByText("mobile.pages.assessment.saveExit"));
    expect(mockAppState.setScreen).toHaveBeenCalledWith("home");

    mockAppState.detail = null as unknown as typeof mockAppState.detail;
    view.rerender(<Assessment />);
    expect(screen.getByText("mobile.pages.assessment.noLearnerTitle")).toBeTruthy();
    fireEvent.press(screen.getByText("mobile.pages.assessment.goToDashboard"));
    expect(mockAppState.setScreen).toHaveBeenCalledWith("home");
  });
});
