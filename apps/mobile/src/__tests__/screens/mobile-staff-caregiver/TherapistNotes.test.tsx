import * as React from "react";
import { render } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { TherapistNotes } from "@mobile/screens/TherapistNotes";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => null,
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TherapistNotes", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "therapist";
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("renders the notes and draft surface", () => {
    expect(render(<TherapistNotes />).toJSON()).toBeTruthy();
  });
});
