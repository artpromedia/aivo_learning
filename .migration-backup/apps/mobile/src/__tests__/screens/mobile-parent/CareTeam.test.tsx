import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
  present: (data: unknown) => Promise.resolve({ status: "success", data }),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "learner-1", title: "Maya R." },
    setScreen: mockSetScreen,
    navigate: jest.fn(),
  }),
  useLearnerApiId: () => "learner-1",
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) =>
    key.toLowerCase().includes("unavailable")
      ? "Unavailable"
      : key.toLowerCase().includes("retry")
        ? "Retry"
        : `${namespace}.${key}`,
}));

import { CareTeam } from "@mobile/screens/CareTeam";

const reload = jest.fn();

beforeEach(() => {
  const reads = [
    { status: "success", data: { id: "learner-1", firstName: "Maya", lastName: "R." }, reload },
    { status: "success", data: [], reload },
    { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload },
    { status: "success", data: null, reload },
    { status: "success", data: null, reload },
  ];
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
  reload.mockClear();
  mockSetScreen.mockClear();
});

test("contribution-read failures are unavailable and retryable", () => {
  render(<CareTeam />);

  expect(screen.getByTestId("care-team-root")).toBeTruthy();
  expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
  expect(screen.getByText("Retry")).toBeTruthy();
});
