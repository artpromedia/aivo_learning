import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { RoleReports } from "@mobile/screens/RoleReports";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
  useSessionUserId: () => "user-1",
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("RoleReports", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "teacher";
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("does not invent grade, mastery, or KPI values for empty reads", () => {
    render(<RoleReports />);
    expect(screen.queryByText(/Grade:/)).toBeNull();
    expect(screen.queryByText(/Overall mastery:/)).toBeNull();
    expect(screen.queryByText(/0%/)).toBeNull();
  });
});
