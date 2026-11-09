import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockAppState, mockUseData, readError, resetTestState } from "./test-utils";
import { BrainInsights } from "@mobile/screens/BrainInsights";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
  useSessionUserId: () => "user-1",
  useLearnerApiId: () => "learner-1",
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useLearnerApiId: () => "learner-1",
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("BrainInsights", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "teacher";
    mockUseData.mockReturnValue(readError("FORBIDDEN"));
  });

  it("shows permission state when the evidence read fails", () => {
    render(<BrainInsights />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
    expect(screen.queryByText("mobileFoundation.emptyTitle")).toBeNull();
  });
});
