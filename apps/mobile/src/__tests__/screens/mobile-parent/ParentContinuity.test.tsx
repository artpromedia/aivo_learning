import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockReload = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
}));
jest.mock("@mobile/shared", () => ({
  api: { getContinuityTransition: jest.fn() },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate }),
  useRouteIntent: () => ({
    params: { learnerId: "learner-1", transitionId: "transition-1" },
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => `continuity.${key}`,
}));

import { ParentContinuityDetail } from "@mobile/screens/ParentContinuity";

beforeEach(() => {
  mockUseData.mockReturnValue({
    status: "success",
    data: {
      transition: {
        id: "transition-1",
        kind: "payer_change",
        status: "previewed",
        version: 2,
        previewVersion: 1,
        preview: { willLink: [], willTransfer: [] },
      },
      receipts: [],
    },
    reload: mockReload,
  });
  mockReload.mockClear();
  mockNavigate.mockClear();
});

test("a partial transition preview is unavailable and reloadable, not shown as empty", () => {
  render(<ParentContinuityDetail />);

  expect(screen.getByText("continuity.states.readUnavailable")).toBeTruthy();
  fireEvent.press(screen.getByText("continuity.actions.reload"));
  expect(mockReload).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("continuity.detail.none")).toBeNull();
});
