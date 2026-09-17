/**
 * PR3-P1-03 rendered acceptance: the iOS Billing surface runs the REAL
 * StoreKit rail — products load from the IAP adapter, a purchase relays the
 * signed transaction to the server for verification, success is shown ONLY
 * after the server confirms (and finishTransaction is acknowledged), a server
 * rejection surfaces honestly WITHOUT finishing the transaction, and Restore
 * verifies each restored transaction. No "start on the web" deferral on iOS.
 */
import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

Platform.OS = "ios";

const mockRequestPurchase = jest.fn(async () => ({
  ok: true as const,
  value: { productId: "aivo.pro.monthly", signedTransaction: "JWS-PRO-1" },
}));
// Matches the IapResult<true> envelope the screen consumes — the rail reads
// `acknowledgement.ok` after the server confirms (src/lib/iap.ts).
const mockFinishTransaction = jest.fn(async () => ({ ok: true as const, value: true as const }));
const mockRestorePurchases = jest.fn(async () => ({
  ok: true as const,
  value: [{ productId: "aivo.pro.monthly", signedTransaction: "JWS-RESTORE-1" }],
}));

jest.mock("@mobile/lib/iap", () => ({
  iapSupported: () => true,
  getProducts: async () => ({
    ok: true,
    value: [
      { sku: "aivo.pro.monthly", localizedPrice: "$9.99", title: "Pro", description: "" },
      { sku: "aivo.premium.monthly", localizedPrice: "$19.99", title: "Premium", description: "" },
    ],
  }),
  requestPurchase: (...args: unknown[]) => mockRequestPurchase(...(args as [])),
  restorePurchases: () => mockRestorePurchases(),
  finishTransaction: (...args: unknown[]) => mockFinishTransaction(...(args as [])),
}));

// Session hooks resolve synchronously here (Billing reads the tenant at mount).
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

const mockVerify = jest.fn(async () => ({ status: "success", data: { verified: true, plan: "pro", status: "active" } }));
const mockRestoreApi = jest.fn(async () => ({ status: "success", data: { restored: 1, skipped: 0, failed: 0, plan: "pro" } }));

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
      getBilling: () => ok({ tenantId: "tenant-1", plan: "free", status: "active", renewsAt: "2026-12-01T00:00:00.000Z" }),
      listLearnersForParent: () => ok([{ id: "learner-1", firstName: "Kid" }]),
      verifyApplePurchase: (...args: unknown[]) => mockVerify(...(args as [])),
      restoreApplePurchases: (...args: unknown[]) => mockRestoreApi(...(args as [])),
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
  // Wait for the plan grid, pick Pro, agree to terms.
  await waitFor(() => expect(screen.getByText("Pro")).toBeTruthy());
  fireEvent.press(screen.getByText("Pro"));
  const consent = await screen.findByRole("checkbox");
  fireEvent.press(consent);
}

describe("iOS Billing — StoreKit purchase rail", () => {
  beforeEach(() => {
    mockRequestPurchase.mockClear();
    mockFinishTransaction.mockClear();
    mockRestorePurchases.mockClear();
    mockVerify.mockClear();
    mockRestoreApi.mockClear();
    mockVerify.mockImplementation(async () => ({ status: "success", data: { verified: true, plan: "pro", status: "active" } }));
  });

  it("renders StoreKit pricing and a Restore control — never a 'start on the web' deferral", async () => {
    renderBilling();
    await waitFor(() => expect(screen.getByText("Pro")).toBeTruthy());
    expect(screen.queryByText(/start your plan from aivo on the web/i)).toBeNull();
    expect(screen.getByText(/restore purchases/i)).toBeTruthy();
  });

  it("purchase → server verify → finishTransaction, success shown only after the server confirms", async () => {
    renderBilling();
    await selectProAndConsent();
    fireEvent.press(screen.getByText(/^Start Pro/));

    await waitFor(() => expect(mockRequestPurchase).toHaveBeenCalledWith("aivo.pro.monthly"));
    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith("tenant-1", "pro", "JWS-PRO-1", "learner-1"));
    // finishTransaction only AFTER the server confirmed.
    await waitFor(() => expect(mockFinishTransaction).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/your Pro plan is active/i)).toBeTruthy());
  });

  it("a server rejection surfaces honestly and does NOT finish the transaction (no fabricated success)", async () => {
    mockVerify.mockImplementation(async () => ({
      status: "error",
      error: { code: "APPLE_VERIFY_REJECTED", message: "Apple signed transaction failed verification" },
    }) as any);
    renderBilling();
    await selectProAndConsent();
    fireEvent.press(screen.getByText(/^Start Pro/));

    await waitFor(() => expect(mockVerify).toHaveBeenCalled());
    // The screen's OWN reviewed copy renders — the SERVICE's engineer-facing
    // `message` never crosses the display boundary (audit UI-STR-04).
    await waitFor(() => expect(screen.getByText(/couldn.t verify your purchase/i)).toBeTruthy());
    expect(screen.queryByText(/failed verification/i)).toBeNull();
    expect(mockFinishTransaction).not.toHaveBeenCalled();
    expect(screen.queryByText(/your Pro plan is active/i)).toBeNull();
  });

  it("Restore verifies each restored transaction with the server", async () => {
    renderBilling();
    await waitFor(() => expect(screen.getByText(/restore purchases/i)).toBeTruthy());
    fireEvent.press(screen.getByText(/restore purchases/i));
    await waitFor(() => expect(mockRestorePurchases).toHaveBeenCalled());
    await waitFor(() => expect(mockRestoreApi).toHaveBeenCalledWith("tenant-1", ["JWS-RESTORE-1"]));
    await waitFor(() => expect(screen.getByText(/restored/i)).toBeTruthy());
  });
});
