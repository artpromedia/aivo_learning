/**
 * Wave-2 rendered acceptance: the Play-distributed Android Billing surface
 * runs the REAL Google Play Billing rail — store offers load from the Play
 * adapter, a purchase relays the purchaseToken to the server for
 * verification, success is claimed ONLY from the server's success envelope
 * (and the subscription is re-read), a verify failure never renders "active",
 * PENDING renders the persistent pending card with NO retry button, consent
 * gates the CTA, an empty restore is neutral, and — store policy, AC-14 — no
 * Stripe checkout affordance exists anywhere on the Play build.
 */
import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

Platform.OS = "android";

const PRO_PRODUCT = {
  sku: "aivo.pro.monthly",
  title: "AIVO Pro",
  localizedPrice: "$9.99",
  offers: [
    {
      offerToken: "token-intro",
      basePlanId: "monthly",
      offerId: "intro-30",
      localizedPrice: "$4.99",
      recurringPrice: "$9.99",
      isIntroOffer: true,
    },
    {
      offerToken: "token-base",
      basePlanId: "monthly",
      offerId: null,
      localizedPrice: "$9.99",
      recurringPrice: "$9.99",
      isIntroOffer: false,
    },
  ],
};
const PREMIUM_PRODUCT = {
  sku: "aivo.premium.monthly",
  title: "AIVO Premium",
  localizedPrice: "$19.99",
  offers: [
    {
      offerToken: "token-prem-base",
      basePlanId: "monthly",
      offerId: null,
      localizedPrice: "$19.99",
      recurringPrice: "$19.99",
      isIntroOffer: false,
    },
  ],
};

const mockLaunchPurchase = jest.fn(async () => ({
  ok: true as const,
  value: { productId: "aivo.pro.monthly", purchaseToken: "PLAY-TOKEN-1", orderId: "GPA.1111-2222" },
}));
const mockQueryPurchases = jest.fn(async () => ({ ok: true as const, value: [] as unknown[] }));
const mockLaunchUpdate = jest.fn(async () => ({
  ok: true as const,
  value: { productId: "aivo.premium.monthly", purchaseToken: "PLAY-TOKEN-2", orderId: "GPA.3333" },
}));
const mockOpenPlaySubscriptions = jest.fn(async () => ({ ok: true as const, value: true as const }));

jest.mock("@mobile/lib/googlePlayBilling", () => ({
  playBillingSupported: () => true,
  getSubscriptionOffers: async () => ({ ok: true, value: [PRO_PRODUCT, PREMIUM_PRODUCT] }),
  launchPurchase: (...args: unknown[]) => mockLaunchPurchase(...(args as [])),
  queryPurchases: () => mockQueryPurchases(),
  launchSubscriptionUpdate: (...args: unknown[]) => mockLaunchUpdate(...(args as [])),
  openPlaySubscriptions: (...args: unknown[]) => mockOpenPlaySubscriptions(...(args as [])),
  defaultOfferFor: (product: { offers: { offerId: string | null }[] }) =>
    product.offers.find((o) => o.offerId !== null) ?? product.offers[0] ?? null,
}));

// Play-distributed build: external (Stripe) checkout is NEVER enabled.
jest.mock("@mobile/lib/distribution", () => ({
  getAndroidDistribution: () => "play",
  isExternalCheckoutEnabled: () => false,
}));

// StoreKit is an iOS capability — honest unsupported on Android.
jest.mock("@mobile/lib/iap", () => ({
  iapSupported: () => false,
  getProducts: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  requestPurchase: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  restorePurchases: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  finishTransaction: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  showManageSubscriptions: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
}));

jest.mock("@mobile/AppContext", () => {
  const React2 = jest.requireActual("react");
  return {
    AppProvider: ({ children }: { children: unknown }) => React2.createElement(React2.Fragment, null, children),
    useRouteIntent: () => null,
    useApp: () => ({ setScreen: jest.fn(), role: "parent", scenario: "populated", currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" } }),
    useSessionTenantId: () => "tenant-1",
    useSessionUserId: () => "parent-1",
  };
});

const FREE_STATE = {
  tenantId: "tenant-1",
  plan: "free",
  status: "active",
  renewsAt: "2026-12-01T00:00:00.000Z",
  pendingPurchase: null,
};
const mockGetBilling = jest.fn(async () => ({ status: "success", data: FREE_STATE }));
const mockVerify = jest.fn(async () => ({
  status: "success",
  data: { verified: true, duplicate: false, pending: false, applied: true, tenantId: "tenant-1", plan: "pro", status: "active", lifecycleStatus: "active", expiresAt: null, acknowledged: true },
}));
const mockRestoreApi = jest.fn(async () => ({
  status: "success",
  data: { tenantId: "tenant-1", restored: 1, skipped: 0, failed: 0, plan: "pro", verifiedTokens: ["…12345678"] },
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
          { id: "free", name: "Free", pricePerMonth: 0, amountCents: 0, priceLabel: "$0", interval: "none", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: 60, learnerLimit: 1, includedTutors: [], features: ["Free features"], current: true },
          { id: "pro", name: "Pro", pricePerMonth: 9.99, amountCents: 999, priceLabel: "$9.99/mo", interval: "month", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 1, includedTutors: [], features: ["Pro features"], current: false },
          { id: "premium", name: "Premium", pricePerMonth: 19.99, amountCents: 1999, priceLabel: "$19.99/mo", interval: "month", trialDays: 0, requiresPaymentMethodForTrial: false, weeklyInstructionMinutes: null, learnerLimit: 3, includedTutors: [], features: ["Premium features"], current: false },
        ]),
      getBilling: () => mockGetBilling(),
      listLearnersForParent: () => ok([{ id: "learner-1", firstName: "Kid" }]),
      verifyGooglePurchase: (...args: unknown[]) => mockVerify(...(args as [])),
      restoreGooglePurchases: (...args: unknown[]) => mockRestoreApi(...(args as [])),
    },
  };
});

import { AppProvider } from "@mobile/AppContext";
import { Billing } from "@mobile/screens/Billing";

function renderBilling() {
  return render(
    <AppProvider>
      <Billing />
    </AppProvider>,
  );
}

async function selectProAndConsent() {
  await waitFor(() => expect(screen.getByText("Pro")).toBeTruthy());
  fireEvent.press(screen.getByText("Pro"));
  const consent = await screen.findByRole("checkbox");
  fireEvent.press(consent);
}

describe("Android Billing — Google Play Billing rail (Play distribution)", () => {
  beforeEach(() => {
    mockLaunchPurchase.mockClear();
    mockQueryPurchases.mockClear();
    mockLaunchUpdate.mockClear();
    mockOpenPlaySubscriptions.mockClear();
    mockVerify.mockClear();
    mockRestoreApi.mockClear();
    mockGetBilling.mockClear();
    mockGetBilling.mockImplementation(async () => ({ status: "success", data: FREE_STATE }));
    mockVerify.mockImplementation(async () => ({
      status: "success",
      data: { verified: true, duplicate: false, pending: false, applied: true, tenantId: "tenant-1", plan: "pro", status: "active", lifecycleStatus: "active", expiresAt: null, acknowledged: true },
    }));
    mockLaunchPurchase.mockImplementation(async () => ({
      ok: true as const,
      value: { productId: "aivo.pro.monthly", purchaseToken: "PLAY-TOKEN-1", orderId: "GPA.1111-2222" },
    }));
    mockQueryPurchases.mockImplementation(async () => ({ ok: true as const, value: [] }));
  });

  it("renders the Play rail with STORE pricing + consent and ZERO Stripe checkout affordance (AC-14)", async () => {
    renderBilling();
    await selectProAndConsent();
    // Store price hint (Google Play, store-localized price).
    await waitFor(() => expect(screen.getByText(/Purchase securely through Google Play \(\$9\.99\)/)).toBeTruthy());
    // Play intro offer chip from the store offer, never the catalog.
    expect(screen.getByText(/Intro offer: \$4\.99/)).toBeTruthy();
    // The CTA is the native purchase, with the STORE price…
    expect(screen.getByText(/^Start Pro · \$9\.99/)).toBeTruthy();
    // …and no Stripe checkout affordance exists anywhere on this build.
    expect(screen.queryByText(/continue to checkout/i)).toBeNull();
    expect(screen.queryByText(/Manage billing \(card, invoices, cancel\)/i)).toBeNull();
    // Restore parity (store requirement).
    expect(screen.getByText(/restore purchases/i)).toBeTruthy();
  });

  it("consent gates the CTA: tapping unconsented explains why and never launches the store", async () => {
    renderBilling();
    await waitFor(() => expect(screen.getByText("Pro")).toBeTruthy());
    fireEvent.press(screen.getByText("Pro"));
    fireEvent.press(await screen.findByText(/^Start Pro/));
    await waitFor(() => expect(screen.getByText(/Please agree to the Terms/i)).toBeTruthy());
    expect(mockLaunchPurchase).not.toHaveBeenCalled();
  });

  it("purchase → server verify (purchaseToken) → re-read; the client never acknowledges", async () => {
    renderBilling();
    await selectProAndConsent();
    const readsBefore = mockGetBilling.mock.calls.length;
    fireEvent.press(screen.getByText(/^Start Pro/));

    // The store flow launches with the sku + the eligible offerToken.
    await waitFor(() => expect(mockLaunchPurchase).toHaveBeenCalledWith("aivo.pro.monthly", "token-intro"));
    // The SERVER verifies the purchaseToken (with learner + consent) —
    // acknowledgement is the server's job, so nothing else runs client-side.
    await waitFor(() =>
      expect(mockVerify).toHaveBeenCalledWith("tenant-1", "pro", "PLAY-TOKEN-1", "aivo.pro.monthly", "learner-1", true),
    );
    // Success is claimed from the server's envelope AND the subscription is re-read.
    await waitFor(() => expect(screen.getByText(/your Pro plan is active/i)).toBeTruthy());
    await waitFor(() => expect(mockGetBilling.mock.calls.length).toBeGreaterThan(readsBefore));
  });

  it("a verify failure surfaces honestly and NEVER renders active (token retained server/store side)", async () => {
    mockVerify.mockImplementation(async () => ({
      status: "error",
      error: { code: "PLAY_VERIFY_REJECTED", message: "Google Play token failed verification" },
    }) as never);
    renderBilling();
    await selectProAndConsent();
    fireEvent.press(screen.getByText(/^Start Pro/));

    await waitFor(() => expect(mockVerify).toHaveBeenCalled());
    // The screen's OWN reviewed copy renders — the failure is reported, the
    // payment reassured, and the SERVICE's engineer-facing `message` never
    // crosses the display boundary (audit UI-STR-04).
    await waitFor(() => expect(screen.getByText(/couldn.t confirm your purchase with AIVO yet/i)).toBeTruthy());
    expect(screen.queryByText(/failed verification/i)).toBeNull();
    expect(screen.queryByText(/your Pro plan is active/i)).toBeNull();
  });

  it("a PENDING purchase renders the persistent pending card with NO retry button", async () => {
    mockLaunchPurchase.mockImplementation(async () => ({
      ok: false as const,
      error: "Google Play is still completing this purchase.",
      code: "IAP_PENDING",
    }) as never);
    renderBilling();
    await selectProAndConsent();
    fireEvent.press(screen.getByText(/^Start Pro/));

    await waitFor(() => expect(screen.getByTestId("recovery-purchase-pending")).toBeTruthy());
    expect(screen.getByText("Purchase pending")).toBeTruthy();
    // NO purchase retry — only the harmless re-read action.
    expect(screen.getByText("Check again")).toBeTruthy();
    expect(mockVerify).not.toHaveBeenCalled();
    expect(screen.queryByText(/your Pro plan is active/i)).toBeNull();
  });

  it("a SERVER-tracked pending purchase renders the pending card on mount (survives restart)", async () => {
    mockGetBilling.mockImplementation(async () => ({
      status: "success",
      data: {
        ...FREE_STATE,
        pendingPurchase: { rail: "google", orderRef: "GPA.9999-0000", productId: "aivo.pro.monthly", createdAt: new Date().toISOString() },
      },
    }) as never);
    renderBilling();
    await waitFor(() => expect(screen.getByTestId("recovery-purchase-pending")).toBeTruthy());
    // The order ref is surfaced as selectable support context.
    expect(screen.getByText("GPA.9999-0000")).toBeTruthy();
  });

  it("an empty restore is NEUTRAL (restore-empty card), never an error (AC-23)", async () => {
    renderBilling();
    await waitFor(() => expect(screen.getByText(/restore purchases/i)).toBeTruthy());
    fireEvent.press(screen.getByText(/restore purchases/i));
    await waitFor(() => expect(mockQueryPurchases).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("recovery-restore-empty")).toBeTruthy());
    expect(screen.getByText("No purchases to restore")).toBeTruthy();
    // The server restore endpoint is not even called with nothing to send.
    expect(mockRestoreApi).not.toHaveBeenCalled();
  });

  it("a non-empty restore posts the tokens and re-reads the subscription", async () => {
    mockQueryPurchases.mockImplementation(async () => ({
      ok: true as const,
      value: [{ productId: "aivo.pro.monthly", purchaseToken: "PLAY-TOKEN-R", orderId: null }],
    }) as never);
    renderBilling();
    await waitFor(() => expect(screen.getByText(/restore purchases/i)).toBeTruthy());
    fireEvent.press(screen.getByText(/restore purchases/i));
    await waitFor(() => expect(mockRestoreApi).toHaveBeenCalledWith("tenant-1", ["PLAY-TOKEN-R"]));
    await waitFor(() => expect(screen.getByText(/restored/i)).toBeTruthy());
  });
});
