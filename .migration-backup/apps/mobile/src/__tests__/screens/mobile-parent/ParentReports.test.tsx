import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockLearner = { id: "learner-1", firstName: "Maya", lastName: "R." };
const mockReload = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
  present: (data: unknown) => Promise.resolve({ status: "success", data }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  useGuardianLearners: () => ({
    list: [mockLearner],
    active: mockLearner,
    setActiveLearnerId: jest.fn(),
  }),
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
jest.mock("@mobile/lib/useErrorText", () => ({
  useErrorText: () => (_error: unknown, fallback: string) => fallback,
}));

import { ParentReports } from "@mobile/screens/ParentReports";

beforeEach(() => {
  const reads = [
    { status: "success", data: [], reload: mockReload },
    { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload: mockReload },
    { status: "success", data: undefined, reload: mockReload },
    { status: "error", error: { code: "FAMILY_PROFILE_UNAVAILABLE" }, reload: mockReload },
  ];
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
  mockReload.mockClear();
});

test("failed optional report reads are unavailable with retry, not zero-activity summaries", () => {
  render(<ParentReports />);

  expect(screen.getAllByText("Unavailable").length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText(/Lessons completed: 0 of 0/)).toBeNull();
  fireEvent.press(screen.getAllByText("Retry")[0]);
  expect(mockReload).toHaveBeenCalled();
});
