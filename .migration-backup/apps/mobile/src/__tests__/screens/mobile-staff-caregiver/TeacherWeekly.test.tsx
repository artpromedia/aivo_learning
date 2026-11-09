import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, resetTestState } from "./test-utils";
import { TeacherWeekly } from "@mobile/screens/TeacherWeekly";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("TeacherWeekly", () => {
  beforeEach(() => {
    resetTestState();
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("renders the weekly learning root with an empty context read", () => {
    render(<TeacherWeekly />);
    expect(screen.getByTestId("weekly-root")).toBeTruthy();
  });
});
