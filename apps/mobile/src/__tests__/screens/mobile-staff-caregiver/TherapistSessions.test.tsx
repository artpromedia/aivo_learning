import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
  useRouteIntent: () => ({ params: {} }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TherapistSessions", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "therapist";
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("renders the sessions screen without claiming proposal-only guarantees", () => {
    const view = render(<TherapistSessions />);
    expect(view.toJSON()).toBeTruthy();
    expect(screen.queryByText(/conflict comparison|offline replay/i)).toBeNull();
  });
});
