import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    role: "parent",
    currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
    logout: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/screens/AccountSecurity", () => ({ AccountSecurity: () => null }));

jest.mock("@mobile/buildInfo", () => ({
  collectBuildInfo: () => ({ gitSha: "unknown" }),
  fetchBackendShas: async () => ({ webSha: null, identitySha: null, assessmentSha: null }),
  diagnosticsText: () => "",
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      getNotificationPreferences: jest.fn(() => ok({})),
      listAccountSessions: jest.fn(() => ok([])),
      listAccountLinks: jest.fn(() => ok([])),
      getAccountDeletionRequest: jest.fn(),
      getLocalePreference: () => ok({ locale: "en", capabilities: { canManageFamilyLanguage: true } }),
    },
  };
});

import { Settings } from "@mobile/screens/Settings";
import { api } from "@mobile/shared";

it.each([
  ["held", "The request is on hold. Retention requirements can delay erasure."],
  ["completed", "Receipt: receipt-7"],
  ["pending", /Erasure can begin on/],
] as const)("shows the %s record without a stale cancel button", async (status, expected) => {
  jest.mocked(api.getAccountDeletionRequest).mockResolvedValue({
    status: "success", data: {
      id: "request-1", scope: "account", status, requestedAt: "2020-01-01T12:00:00.000Z",
      eligibleAt: "2020-01-31T12:00:00.000Z", cancelledAt: null, reason: null,
      receipt: status === "completed" ? "receipt-7" : null,
    },
  });
  render(<Settings />);
  await waitFor(() => expect(screen.getByText(expected)).toBeTruthy());
  expect(screen.queryByText("Cancel deletion request")).toBeNull();
  expect(screen.queryByText("Delete my account")).toBeNull();
});
