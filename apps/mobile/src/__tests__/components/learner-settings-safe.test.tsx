import * as React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    currentUser: { userId: "learner-1", tenantId: "tenant-1", role: "learner" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
    logout: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "learner-1",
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
      listAccountSessions: jest.fn(() => ok([{ id: "s1", createdAt: "2026-01-01T00:00:00Z", expiresAt: "2026-12-31T00:00:00Z", current: true }])),
      listAccountLinks: jest.fn(() => ok([{ provider: "google", label: "Google", linked: true, email: "parent@example.com" }])),
      getLocalePreference: () => ok({ locale: "en", capabilities: { canManageFamilyLanguage: false } }),
    },
  };
});

import { Settings } from "@mobile/screens/Settings";

describe("B5 (RT-14): Settings hides adult account controls for learners", () => {
  it("renders no change-password, email, marketing, or sessions controls for learner role", () => {
    render(<Settings />);

    expect(screen.queryByText(/change password/i)).toBeNull();
    expect(screen.queryByText("Email")).toBeNull();
    expect(screen.queryByPlaceholderText("name@email.com")).toBeNull();
    expect(screen.queryByText(/marketing/i)).toBeNull();
    expect(screen.queryByText(/sign out other devices/i)).toBeNull();
    expect(screen.queryByText(/connected accounts/i)).toBeNull();
    expect(screen.queryByText("This device")).toBeNull();
    // Sign out of this device remains accessible.
    expect(screen.getByText(/sign out on this device/i)).toBeTruthy();
  });
});
