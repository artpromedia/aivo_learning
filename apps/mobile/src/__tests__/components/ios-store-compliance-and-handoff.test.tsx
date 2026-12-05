import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({
    preferredBrowserPackage: "com.android.chrome",
    defaultBrowserPackage: "com.android.chrome",
    browserPackages: ["com.android.chrome"],
  })),
}));

jest.mock("@mobile/lib/distribution", () => ({
  getAndroidDistribution: () => "play",
  isExternalCheckoutEnabled: () => false,
}));

jest.mock("@mobile/lib/iap", () => ({
  iapSupported: () => require("react-native").Platform.OS === "ios",
  getProducts: jest.fn(async () => ({
    ok: true,
    value: [
      { sku: "aivo.pro.monthly", localizedPrice: "$9.99", title: "Pro", description: "" },
      { sku: "aivo.premium.monthly", localizedPrice: "$19.99", title: "Premium", description: "" },
    ],
  })),
  requestPurchase: jest.fn(),
  restorePurchases: jest.fn(),
  finishTransaction: jest.fn(),
  showManageSubscriptions: jest.fn(),
}));

jest.mock("@mobile/lib/googlePlayBilling", () => ({
  playBillingSupported: () => require("react-native").Platform.OS === "android",
  getSubscriptionOffers: jest.fn(async () => ({ ok: true, value: [] })),
  launchPurchase: jest.fn(),
  queryPurchases: jest.fn(),
  launchSubscriptionUpdate: jest.fn(),
  openPlaySubscriptions: jest.fn(),
  defaultOfferFor: () => null,
}));

jest.mock("@/lib/api/useLearnerDeletion", () => ({
  useLearnerDeletion: () => ({
    history: { status: "success", data: [], reload: jest.fn() },
    busy: false,
    failed: false,
    submit: jest.fn(),
    reasonFor: () => null,
  }),
}));

let mockRole: "parent" | "learner" = "parent";
let mockIntent: unknown = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    setScreen: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: false,
    role: mockRole,
    scenario: "populated",
    availableRoles: [mockRole],
    switchRole: jest.fn(),
    setPendingDeepLink: jest.fn(),
    intent: mockIntent,
    currentUser: { userId: "parent-1", tenantId: "tenant-1", role: mockRole },
  }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      listPlans: () =>
        ok([
          { id: "free", name: "Free", pricePerMonth: 0, amountCents: 0, priceLabel: "$0", interval: "none", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: 60, learnerLimit: 1, includedTutors: [], features: ["Free"], current: true },
          { id: "pro", name: "Pro", pricePerMonth: 9.99, amountCents: 999, priceLabel: "$9.99/mo", interval: "month", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 1, includedTutors: [], features: ["Pro"], current: false },
        ]),
      getBilling: () => ok({ tenantId: "tenant-1", plan: "free", status: "active", renewsAt: null }),
      listLearnersForParent: () => ok([{ id: "learner-1", firstName: "Sam" }]),
      getLearnerPlan: () => ok({ planId: "free", displayName: "Free", priceLabel: "$0", status: "active", sponsorshipType: "consumer", canManagePlan: true }),
      getLearnerUsage: () => ok({ usageLimited: false }),
      getLearnerSubjects: () => ok({ included: [], available: [], selected: [] }),
    },
  };
});

import { Billing } from "@mobile/screens/Billing";
import { PlanStep } from "@mobile/components/onboarding/PlanStep";
import { LearnerDeletion } from "@mobile/components/privacy/LearnerDeletion";
import { LinkRecovery } from "@mobile/screens/LinkRecovery";

describe("B9 (RT-22, RT-23, RT-24): platform store compliance and App Link browser handoff", () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    mockRole = "parent";
    mockIntent = null;
    jest.mocked(WebBrowser.openBrowserAsync).mockClear();
  });

  afterEach(() => {
    Platform.OS = originalOs;
  });

  it("RT-22: on iOS, Billing hides SponsorVoucher and FamilyTrialButton", async () => {
    Platform.OS = "ios";
    render(<Billing />);
    await waitFor(() => expect(screen.getByTestId("billing-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("billing-plan-pro"));
    await waitFor(() => expect(screen.getByTestId("billing-subscription-disclosure")).toBeTruthy());

    expect(screen.queryByTestId("sponsor-voucher-input")).toBeNull();
    expect(screen.queryByText(/voucher/i)).toBeNull();
    expect(screen.queryByTestId("family-trial-start")).toBeNull();
    expect(screen.queryByText(/start 30-day family trial/i)).toBeNull();
  }, 15_000);

  it("RT-22: on iOS, PlanStep hides FamilyTrialButton", async () => {
    Platform.OS = "ios";
    render(<PlanStep learnerId="learner-1" onDone={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId("onboarding-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("onboarding-plan-pro"));
    await waitFor(() => expect(screen.getByTestId("plan-step-subscription-disclosure")).toBeTruthy());

    expect(screen.queryByTestId("family-trial-start")).toBeNull();
    expect(screen.queryByText(/start 30-day family trial/i)).toBeNull();
  }, 15_000);

  it("RT-23: on iOS, LearnerDeletion shows App Store link and no Google Play link", async () => {
    Platform.OS = "ios";
    render(<LearnerDeletion learners={[{ id: "l1", firstName: "Sam", lastName: "Lee" } as never]} />);
    fireEvent.press(screen.getByRole("button"));
    expect(await screen.findByText(/App Store/i)).toBeTruthy();
    expect(screen.queryByText(/Google Play/i)).toBeNull();
  });

  it("RT-24: on Android, LinkRecovery Open on web uses openExternal with browserPackage", async () => {
    Platform.OS = "android";
    mockRole = "parent";
    mockIntent = {
      canonicalPath: "/admin/audit",
      role: null,
      screen: "link-recovery",
      params: {},
      query: {},
      fragment: null,
      source: "universal_link",
      receivedAt: Date.now(),
    };
    render(<LinkRecovery />);
    const openBtn = await screen.findByText(/open on web/i);
    fireEvent.press(openBtn);
    await waitFor(() =>
      expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
        expect.stringContaining("/admin/audit"),
        { browserPackage: "com.android.chrome" },
      ),
    );
  });

  it("RT-24: requireCustomTabs fails closed on Android when no Custom Tabs browser exists", async () => {
    Platform.OS = "android";
    const { openExternal } = jest.requireActual<typeof import("@mobile/lib/openExternal")>("@mobile/lib/openExternal");
    jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync).mockResolvedValueOnce({
      browserPackages: [], servicePackages: [], preferredBrowserPackage: undefined, defaultBrowserPackage: undefined,
    } as never);
    const onLaunched = jest.fn();
    await expect(openExternal("https://app.aivolearning.com/teacher/syllabus", { requireCustomTabs: true, onLaunched }))
      .rejects.toThrow("no_custom_tabs_browser");
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
    expect(onLaunched).not.toHaveBeenCalled();
  });
});
