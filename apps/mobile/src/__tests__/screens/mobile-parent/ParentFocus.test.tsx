import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockLearner = { id: "learner-1", firstName: "Maya", lastName: "R." };

jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ setScreen: jest.fn(), role: "parent" }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    list: [mockLearner],
    active: mockLearner,
    setActiveLearnerId: jest.fn(),
    loading: false,
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ layoutDirection: "ltr", locale: "en" }),
  useTranslations: (namespace: string) => (key: string) =>
    namespace === "mobileParent" && key === "common.unavailable"
      ? "Unavailable"
      : namespace === "mobileFoundation" && key === "retry"
        ? "Retry"
        : namespace === "mobileFoundation" && key === "offline"
          ? "Offline"
          : `${namespace}.${key}`,
}));

import { ParentFocus } from "@mobile/screens/ParentFocus";

const reload = jest.fn();

beforeEach(() => {
  reload.mockClear();
  const reads = [
    {
      status: "success",
      data: { resolution: { granted: false, source: "none", status: "not_purchased", reconciliationDelayed: false } },
      reload,
    },
    { status: "error", error: { code: "NETWORK_ERROR" }, reload },
    { status: "success", data: [], reload },
    { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload },
  ];
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
});

test("session and pairing read failures do not render false empty states and remain retryable", () => {
  render(<ParentFocus />);

  expect(screen.queryByText("parent.focus.session.noneActive")).toBeNull();
  expect(screen.queryByText("parent.focus.pairing.mintCta")).toBeNull();
  expect(screen.getAllByText("Retry")).toHaveLength(2);
  expect(screen.getByText("Offline")).toBeTruthy();
});
