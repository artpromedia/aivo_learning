import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({
    preferredBrowserPackage: "com.android.chrome",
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
      { sku: "aivo.pro.monthly", localizedPrice: "€10.99", title: "Pro", description: "" },
      { sku: "aivo.premium.monthly", localizedPrice: "€21.99", title: "Premium", description: "" },
    ],
  })),
  requestPurchase: jest.fn(async () => ({ ok: false, error: "cancelled", code: "IAP_CANCELLED" })),
  restorePurchases: jest.fn(async () => ({ ok: true, value: [] })),
  finishTransaction: jest.fn(async () => ({ ok: true, value: true })),
  showManageSubscriptions: jest.fn(async () => ({ ok: true, value: true })),
}));

jest.mock("@mobile/lib/googlePlayBilling", () => ({
  playBillingSupported: () => require("react-native").Platform.OS === "android",
  getSubscriptionOffers: jest.fn(async () => ({
    ok: true,
    value: [
      {
        sku: "aivo.pro.monthly",
        title: "Pro",
        localizedPrice: "£8.99",
        offers: [
          {
            offerToken: "tok-pro",
            basePlanId: "monthly",
            offerId: null,
            localizedPrice: "£8.99",
            recurringPrice: "£8.99",
            isIntroOffer: false,
          },
        ],
      },
      {
        sku: "aivo.premium.monthly",
        title: "Premium",
        localizedPrice: "£17.99",
        offers: [
          {
            offerToken: "tok-prem",
            basePlanId: "monthly",
            offerId: null,
            localizedPrice: "£17.99",
            recurringPrice: "£17.99",
            isIntroOffer: false,
          },
        ],
      },
    ],
  })),
  launchPurchase: jest.fn(async () => ({ ok: false, error: "cancelled", code: "IAP_CANCELLED" })),
  queryPurchases: jest.fn(async () => ({ ok: true, value: [] })),
  launchSubscriptionUpdate: jest.fn(async () => ({ ok: false, error: "cancelled", code: "IAP_CANCELLED" })),
  openPlaySubscriptions: jest.fn(async () => ({ ok: true, value: true })),
  defaultOfferFor: (p: { offers: unknown[] }) => p.offers[0] ?? null,
}));

jest.mock("@mobile/AppContext", () => {
  const React2 = jest.requireActual("react");
  return {
    AppProvider: ({ children }: { children: unknown }) => React2.createElement(React2.Fragment, null, children),
    useRouteIntent: () => null,
    useApp: () => ({
      setScreen: jest.fn(),
      role: "parent",
      scenario: "populated",
      currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" },
    }),
    useSessionTenantId: () => "tenant-1",
    useSessionUserId: () => "parent-1",
  };
});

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
          { id: "pro", name: "Pro", pricePerMonth: 9.99, amountCents: 999, priceLabel: "$9.99/mo", interval: "month", trialDays: 30, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 1, includedTutors: [], features: ["Pro"], current: false },
          { id: "premium", name: "Premium", pricePerMonth: 19.99, amountCents: 1999, priceLabel: "$19.99/mo", interval: "month", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 3, includedTutors: [], features: ["Premium"], current: false },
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
import { LEGAL_URLS } from "@mobile/components/LegalLinks";

describe("B1 (RT-06): paywall subscription disclosures on store rails", () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOs;
    jest.mocked(WebBrowser.openBrowserAsync).mockClear();
  });

  it("Billing on iOS shows auto-renew disclosure, Terms/Privacy links, store price in consent, and no card wording", async () => {
    Platform.OS = "ios";
    render(<Billing />);
    await waitFor(() => expect(screen.getByTestId("billing-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("billing-plan-pro"));

    const disclosure = await screen.findByTestId("billing-subscription-disclosure");
    expect(within(disclosure).getByText(/renews automatically unless cancelled at least 24 hours/i)).toBeTruthy();
    expect(within(disclosure).getByText(/App Store account settings/i)).toBeTruthy();
    expect(within(disclosure).getByText(/30-day free trial/i)).toBeTruthy();

    const termsLink = screen.getByTestId("billing-subscription-disclosure-legal-terms");
    const privacyLink = screen.getByTestId("billing-subscription-disclosure-legal-privacy");
    expect(termsLink.props.accessibilityRole).toBe("link");
    expect(privacyLink.props.accessibilityRole).toBe("link");

    fireEvent.press(termsLink);
    await waitFor(() => expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(LEGAL_URLS.terms));

    const checkbox = screen.getByRole("checkbox");
    expect(within(checkbox).getByText(/€10\.99/)).toBeTruthy();
    expect(within(checkbox).queryByText(/\$9\.99/)).toBeNull();
    expect(within(checkbox).queryByText(/card/i)).toBeNull();
  });

  it("Billing on Android Play shows auto-renew disclosure, Terms/Privacy links, store price in consent, and no card wording", async () => {
    Platform.OS = "android";
    render(<Billing />);
    await waitFor(() => expect(screen.getByTestId("billing-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("billing-plan-pro"));

    const disclosure = await screen.findByTestId("billing-subscription-disclosure");
    expect(within(disclosure).getByText(/renews automatically unless cancelled at least 24 hours/i)).toBeTruthy();
    expect(within(disclosure).getByText(/Google Play account settings/i)).toBeTruthy();

    expect(screen.getByTestId("billing-subscription-disclosure-legal-terms").props.accessibilityRole).toBe("link");
    expect(screen.getByTestId("billing-subscription-disclosure-legal-privacy").props.accessibilityRole).toBe("link");

    const checkbox = screen.getByRole("checkbox");
    expect(within(checkbox).getByText(/£8\.99/)).toBeTruthy();
    expect(within(checkbox).queryByText(/\$9\.99/)).toBeNull();
    expect(within(checkbox).queryByText(/card/i)).toBeNull();
  });

  it("PlanStep on iOS shows auto-renew disclosure, Terms/Privacy links, store price in consent, and no card or Settings cancel copy", async () => {
    Platform.OS = "ios";
    render(<PlanStep learnerId="learner-1" onDone={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId("onboarding-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("onboarding-plan-pro"));

    const disclosure = await screen.findByTestId("plan-step-subscription-disclosure");
    expect(within(disclosure).getByText(/renews automatically unless cancelled at least 24 hours/i)).toBeTruthy();
    expect(within(disclosure).getByText(/App Store account settings/i)).toBeTruthy();
    expect(screen.queryByText(/card required now/i)).toBeNull();
    expect(screen.queryByText(/from Settings/i)).toBeNull();

    expect(screen.getByTestId("plan-step-subscription-disclosure-legal-terms").props.accessibilityRole).toBe("link");
    expect(screen.getByTestId("plan-step-subscription-disclosure-legal-privacy").props.accessibilityRole).toBe("link");

    const checkbox = screen.getByRole("checkbox");
    expect(within(checkbox).getByText(/€10\.99/)).toBeTruthy();
    expect(within(checkbox).queryByText(/card/i)).toBeNull();
  });

  it("PlanStep on Android Play shows auto-renew disclosure, Terms/Privacy links, store price in consent, and no card copy", async () => {
    Platform.OS = "android";
    render(<PlanStep learnerId="learner-1" onDone={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId("onboarding-plan-pro")).toBeTruthy());
    fireEvent.press(screen.getByTestId("onboarding-plan-pro"));

    const disclosure = await screen.findByTestId("plan-step-subscription-disclosure");
    expect(within(disclosure).getByText(/renews automatically unless cancelled at least 24 hours/i)).toBeTruthy();
    expect(within(disclosure).getByText(/Google Play account settings/i)).toBeTruthy();
    expect(screen.queryByText(/card required now/i)).toBeNull();
    expect(screen.queryByText(/from Settings/i)).toBeNull();

    expect(screen.getByTestId("plan-step-subscription-disclosure-legal-terms").props.accessibilityRole).toBe("link");
    expect(screen.getByTestId("plan-step-subscription-disclosure-legal-privacy").props.accessibilityRole).toBe("link");

    const checkbox = screen.getByRole("checkbox");
    expect(within(checkbox).getByText(/£8\.99/)).toBeTruthy();
    expect(within(checkbox).queryByText(/card/i)).toBeNull();
  });
});
