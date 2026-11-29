import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { CaregiverTasks } from "@mobile/screens/CaregiverTasks";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useRouteIntent: () => ({ params: { requestId: "missing-request" } }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("CaregiverTasks", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "caregiver";
    mockUseData.mockImplementation((_loader, _deps, initialData) => ({
      status: "success",
      data: initialData,
      reload: jest.fn(),
    }));
  });

  it("reports an absent request and toggles the task feed scope", () => {
    render(<CaregiverTasks />);
    expect(screen.getByTestId("caregiver-tasks-request-missing")).toBeTruthy();
    expect(screen.getByTestId("caregiver-tasks-scope").props.accessibilityState.selected).toBe(false);
    fireEvent.press(screen.getByTestId("caregiver-tasks-scope"));
    expect(screen.getByTestId("caregiver-tasks-scope").props.accessibilityState.selected).toBe(true);
  });
});
