import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({
    preferredBrowserPackage: "com.android.chrome",
    browserPackages: ["com.android.chrome"],
  })),
}));

jest.mock("expo-auth-session", () => ({
  makeRedirectUri: () => "aivo://sso-callback",
}));

jest.mock("@clerk/expo", () => ({
  isClerkAPIResponseError: () => false,
  useAuth: () => ({ isLoaded: true, isSignedIn: false, signOut: jest.fn(), getToken: jest.fn() }),
  useSignIn: () => ({ isLoaded: true, signIn: {} }),
  useSignUp: () => ({ isLoaded: true, signUp: {} }),
  useSSO: () => ({ startSSOFlow: jest.fn() }),
}));

let mockRole: "parent" | "teacher" | "therapist" | "caregiver" | "learner" = "parent";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: mockRole,
    currentUser: { userId: "adult-1", tenantId: "tenant-1", role: mockRole },
    setScreen: jest.fn(),
    navigate: jest.fn(),
    logout: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "adult-1",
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
      getNotificationPreferences: () => ok({}),
      listAccountSessions: () => ok([]),
      listAccountLinks: () => ok([]),
      getBilling: () => ok({ tenantId: "tenant-1", plan: "free", status: "active" }),
      listInvoices: () => ok([]),
      listPlans: () => ok([]),
      listTeamMembers: () => ok([]),
      getAccountDeletionRequest: () => ok(null),
      listLearnersForParent: () => ok([]),
      getConsentStatus: () => ok({ learnerId: "l1", active: false, thirdPartyAi: false }),
      getWholeLearnerConsents: async () => ({ status: "error", error: { code: "WHOLE_LEARNER_POLICY_NOT_LIVE" } }),
      isWholeLearnerPolicyNotLive: () => true,
      getLocalePreference: () => ok({ locale: "en", capabilities: { canManageFamilyLanguage: false } }),
    },
  };
});

import { Settings } from "@mobile/screens/Settings";
import { Privacy } from "@mobile/screens/Privacy";
import { ClerkStart } from "@mobile/screens/ClerkAuth";
import { LEGAL_URLS } from "@mobile/components/LegalLinks";

describe("B2 (RT-07): Privacy Policy and Terms of Use links in production screens", () => {
  beforeEach(() => {
    jest.mocked(WebBrowser.openBrowserAsync).mockClear();
  });

  test.each(["parent", "teacher", "therapist", "caregiver"] as const)(
    "Settings shows Privacy Policy and Terms of Use links for %s role",
    async (role) => {
      mockRole = role;
      render(<Settings />);
      const terms = await screen.findByTestId("settings-legal-terms");
      const privacy = screen.getByTestId("settings-legal-privacy");
      expect(terms.props.accessibilityRole).toBe("link");
      expect(privacy.props.accessibilityRole).toBe("link");
      fireEvent.press(privacy);
      await waitFor(() =>
        expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(LEGAL_URLS.privacy),
      );
    },
  );

  it("Privacy screen shows Privacy Policy and Terms of Use links", async () => {
    mockRole = "parent";
    render(<Privacy />);
    const terms = await screen.findByTestId("privacy-legal-terms");
    const privacy = screen.getByTestId("privacy-legal-privacy");
    expect(terms.props.accessibilityRole).toBe("link");
    expect(privacy.props.accessibilityRole).toBe("link");
  });

  it("ClerkStart screen shows Privacy Policy and Terms of Use links before account creation", () => {
    render(
      <ClerkStart
        busy={false}
        disabled={false}
        error={null}
        notice={null}
        caps={{
          methods: { email_code: true, phone_code: false, password: true, sso: true, google: false, apple: false, microsoft: false },
          providerOutage: false,
        }}
        onEmail={jest.fn()}
        onPhone={jest.fn()}
        onPassword={jest.fn()}
        onSso={jest.fn()}
        onSocial={jest.fn()}
        onLearner={jest.fn()}
      />,
    );
    const terms = screen.getByTestId("clerk-start-legal-terms");
    const privacy = screen.getByTestId("clerk-start-legal-privacy");
    expect(terms.props.accessibilityRole).toBe("link");
    expect(privacy.props.accessibilityRole).toBe("link");
  });
});
