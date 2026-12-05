import * as React from "react";
import { Platform } from "react-native";
import { render, screen, waitFor } from "@testing-library/react-native";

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
  getProducts: jest.fn(async () => ({ ok: true, value: [] })),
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

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    setScreen: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: false,
    role: "parent",
    scenario: "populated",
    availableRoles: ["parent"],
    switchRole: jest.fn(),
    setPendingDeepLink: jest.fn(),
    intent: null,
    currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" },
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
          { id: "free", name: "Free", pricePerMonth: 0, amountCents: 0, priceLabel: "$0", interval: "none", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: 60, learnerLimit: 1, includedTutors: [], features: ["Free"], current: false },
          { id: "premium", name: "Premium", pricePerMonth: 19.99, amountCents: 1999, priceLabel: "$19.99/mo", interval: "month", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 4, includedTutors: [], features: ["All"], current: true },
        ]),
      getBilling: () =>
        ok({
          tenantId: "tenant-1",
          plan: "premium",
          status: "active",
          purchaseOrigin: "stripe",
          renewsAt: "2027-01-01T00:00:00Z",
        }),
      listLearnersForParent: () => ok([{ id: "learner-1", firstName: "Sam" }]),
      getLearnerPlan: () =>
        ok({
          planId: "premium",
          displayName: "Premium",
          priceLabel: "$19.99/mo",
          status: "active",
          sponsorshipType: "consumer",
          canManagePlan: true,
          isFamilyTrial: false,
          cancelAtPeriodEnd: false,
        }),
      getLearnerUsage: () => ok({ usageLimited: false }),
      getLearnerSubjects: () => ok({ included: [], available: [], selected: [] }),
    },
  };
});

import { Billing } from "@mobile/screens/Billing";

describe("RT-48: iOS uses neutral copy for externally managed subscriptions", () => {
  const originalOs = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOs;
  });

  it("renders neutral copy without aivolearning.com on iOS for a stripe-origin subscription", async () => {
    Platform.OS = "ios";
    render(<Billing />);
    await waitFor(() => {
      expect(screen.getAllByText(/managed outside the App Store/i).length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.queryByText(/aivolearning\.com/i)).toBeNull();
  });
});
