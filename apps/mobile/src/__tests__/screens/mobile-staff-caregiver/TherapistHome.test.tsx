import * as React from "react";
import { render } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { TherapistHome } from "@mobile/screens/TherapistHome";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TherapistHome", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "therapist";
    mockUseData.mockImplementation((_loader, _deps, initialData) => ({
      status: "success",
      data: initialData,
      reload: jest.fn(),
    }));
  });

  it("renders the therapist home with confirmed empty reads", () => {
    expect(render(<TherapistHome />).toJSON()).toBeTruthy();
  });
});
