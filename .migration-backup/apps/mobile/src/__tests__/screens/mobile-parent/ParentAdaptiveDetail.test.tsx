import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockListMemories = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => ({ subview: "memories", params: { learnerId: "learner-1" } }),
}));
jest.mock("@mobile/lib/api/nativeParity", () => ({
  deleteNativeTutorMemory: jest.fn(),
  fetchNativeFamilyOverview: jest.fn(),
  fetchNativePlanChanges: jest.fn(),
  fetchNativeWeeklyDigest: jest.fn(),
  listNativeTutorMemories: (...args: unknown[]) => mockListMemories(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

import { ParentAdaptiveDetail } from "@mobile/screens/ParentAdaptiveDetail";

beforeEach(() => {
  mockListMemories.mockReset().mockResolvedValue({ state: "unavailable" });
});

test("unavailable memory reads are not shown as empty and can be retried", async () => {
  render(<ParentAdaptiveDetail />);

  expect(await screen.findByText("parent.tutorMemories.unavailableTitle")).toBeTruthy();
  expect(screen.queryByText("parent.tutorMemories.emptyTitle")).toBeNull();
  fireEvent.press(screen.getByText("mobile.states.retry"));
  await waitFor(() => expect(mockListMemories).toHaveBeenCalledTimes(2));
});
