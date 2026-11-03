import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockReload = jest.fn();

jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ detail: { kind: "learner", id: "learner-1" }, setScreen: jest.fn() }),
  useRouteIntent: () => null,
  useLearnerApiId: () => "learner-1",
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) =>
    key.toLowerCase().includes("retry") ? "Retry" : `${namespace}.${key}`,
}));

import { BrainCloneWatch } from "@mobile/screens/BrainCloneWatch";

beforeEach(() => {
  mockUseData.mockImplementation(() => ({
    status: "error",
    error: { code: "SERVICE_UNREACHABLE" },
    reload: mockReload,
  }));
  mockReload.mockClear();
});

test("readiness failures stay retryable instead of showing a completed brain state", () => {
  render(<BrainCloneWatch />);

  fireEvent.press(screen.getByText("Retry"));
  expect(mockReload).toHaveBeenCalled();
});
