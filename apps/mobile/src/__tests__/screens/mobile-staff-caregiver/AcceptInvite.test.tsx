import * as React from "react";
import { render } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { AcceptInvite } from "@mobile/screens/AcceptInvite";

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

describe("AcceptInvite", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "parent";
    mockUseData.mockReturnValue({ status: "success", data: null, reload: jest.fn() });
  });

  it("renders the signed-out invite gate", () => {
    expect(render(<AcceptInvite />).toJSON()).toBeTruthy();
  });
});
