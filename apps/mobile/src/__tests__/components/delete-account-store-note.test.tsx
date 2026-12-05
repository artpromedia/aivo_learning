import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "parent",
    currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
    logout: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/buildInfo", () => ({
  collectBuildInfo: () => ({
    appVersion: "1.0.0",
    nativeBuildNumber: "1",
    runtimeVersion: "1.0.0",
    otaUpdateId: "embedded",
    gitSha: "abcdef123456",
    releaseChannel: "production",
    apiBaseUrl: "https://app.aivolearning.com",
  }),
  fetchBackendShas: jest.fn(async () => ({ webSha: null, identitySha: null, assessmentSha: null })),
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
      getAccountDeletionRequest: jest.fn(() => ok(null)),
      getLocalePreference: () => ok({ locale: "en", capabilities: { canManageFamilyLanguage: true } }),
    },
  };
});

import { Settings } from "@mobile/screens/Settings";

describe("RT-47: DeleteAccountCard explains store subscription cancellation", () => {
  it("shows the App Store and Google Play cancellation note on the Delete account card", async () => {
    render(<Settings />);
    const note = await waitFor(() => screen.getByTestId("delete-account-store-note"));
    expect(String(note.props.children)).toMatch(/does not cancel subscriptions/i);
    expect(String(note.props.children)).toMatch(/App Store|Google Play/i);
  });
});
