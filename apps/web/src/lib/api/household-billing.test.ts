import { describe, it, expect, vi, afterEach } from "vitest";
import {
  cancelHouseholdLearnerSubscription,
  getHouseholdBillingCatalog,
  getHouseholdSummary,
  getLearnerCancellationPreview,
  getLearnerPricePreview,
  startHouseholdLearnerCheckout,
} from "./index";
import { householdBillingErrorCode } from "./householdBillingErrorCode";

/**
 * Household billing wrappers — server-authoritative surfaces with NO local
 * fallback: they hit billing-svc through the BFF proxy, surface the
 * service's structured error codes (QUOTE_STALE, DUPLICATE_SUBSCRIPTION,
 * PROVIDER_CANNOT_REPRESENT_DISCOUNT) via householdBillingErrorCode, and
 * fail LOUD when billing is unreachable — never fabricated economics.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

function routeFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
  return { calls };
}

const json = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

describe("getHouseholdBillingCatalog", () => {
  it("adapts served plans + the household discount policy (no embedded values)", async () => {
    const { calls } = routeFetch((url) => {
      if (url.includes("/api/bff/billing/api/billing/plans")) {
        return json(200, {
          plans: [
            { id: "free", name: "Aivo Free", amountCents: 0, annualAmountCents: null, selfServeCheckout: false },
            {
              id: "pro",
              name: "Aivo Pro",
              amountCents: 11900,
              annualAmountCents: 119000,
              selfServeCheckout: true,
              annualCheckoutAvailable: true,
            },
          ],
          addons: [],
          householdDiscountPolicy: {
            version: "household-graduated.v3",
            tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 }],
          },
        });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const res = await getHouseholdBillingCatalog();
    expect(res.status).toBe("success");
    expect(res.data?.policy?.version).toBe("household-graduated.v3");
    expect(res.data?.plans.find((p) => p.id === "pro")?.annualAmountCents).toBe(119000);
    // P12: the served flag is carried; an absent flag (older billing-svc) reads false.
    expect(res.data?.plans.find((p) => p.id === "pro")?.annualCheckoutAvailable).toBe(true);
    expect(res.data?.plans.find((p) => p.id === "free")?.annualCheckoutAvailable).toBe(false);
    expect(calls).toHaveLength(1);
  });
});

describe("getHouseholdSummary", () => {
  it("reads the caller's own household through the BFF proxy", async () => {
    const { calls } = routeFetch((url) => {
      if (url.includes("/api/bff/billing/api/billing/households/mine/summary")) {
        return json(200, {
          householdId: "hh-1",
          currency: "USD",
          status: "active",
          discountPolicyVersion: "household-graduated.v3",
          priceState: "fresh",
          householdTotalCents: 18395,
          annualHouseholdTotalCents: 0,
          calculatedAt: "2026-08-31T00:00:00.000Z",
          subscriptions: [],
        });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const res = await getHouseholdSummary();
    expect(res.status).toBe("success");
    expect(res.data?.householdTotalCents).toBe(18395);
    expect(calls[0].url).toContain("/households/mine/summary");
  });

  it("fails loud when billing-svc is unconfigured (no fabricated household)", async () => {
    routeFetch(() => json(503, { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "no url" } }));
    const res = await getHouseholdSummary();
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SERVICE_UNCONFIGURED");
  });
});

describe("getLearnerPricePreview / startHouseholdLearnerCheckout", () => {
  it("POSTs only planId+interval for the preview and only previewId+consent for checkout", async () => {
    const { calls } = routeFetch((url) => {
      if (url.includes("/api/billing/learners/L1/price-preview")) {
        return json(200, { previewId: "id.sig", netAmountCents: 2399, paidLearnerPosition: 6 });
      }
      if (url.includes("/api/billing/learners/L1/checkout")) {
        return json(200, { checkoutUrl: "https://stripe.test/hh", sessionId: "cs_1" });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const preview = await getLearnerPricePreview("L1", { planId: "pro", billingInterval: "monthly" });
    expect(preview.status).toBe("success");
    expect(preview.data?.previewId).toBe("id.sig");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ planId: "pro", billingInterval: "monthly" });

    const checkout = await startHouseholdLearnerCheckout("L1", { previewId: "id.sig", termsAccepted: true });
    expect(checkout.status).toBe("success");
    expect(checkout.data?.checkoutUrl).toBe("https://stripe.test/hh");
    const body = JSON.parse(String(calls[1].init?.body)) as Record<string, unknown>;
    expect(body).toEqual({ previewId: "id.sig", termsAccepted: true });
    // The client can never send an amount, discount, position, or count.
    for (const forbidden of ["amount", "price", "discount", "learnerCount", "position"]) {
      expect(body).not.toHaveProperty(forbidden);
    }
  });

  it("surfaces the service's structured codes for E6/E1 branching", async () => {
    routeFetch((url) => {
      if (url.includes("/price-preview")) {
        return json(409, { error: "This learner already has a live subscription", code: "DUPLICATE_SUBSCRIPTION" });
      }
      if (url.includes("/checkout")) {
        return json(409, { error: "Price preview has expired", code: "QUOTE_STALE" });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const dup = await getLearnerPricePreview("L1", { planId: "pro", billingInterval: "monthly" });
    expect(dup.status).toBe("error");
    expect(householdBillingErrorCode(dup)).toBe("DUPLICATE_SUBSCRIPTION");

    const stale = await startHouseholdLearnerCheckout("L1", { previewId: "old.sig", termsAccepted: true });
    expect(stale.status).toBe("error");
    expect(householdBillingErrorCode(stale)).toBe("QUOTE_STALE");
    expect(stale.error?.message).toContain("expired");
  });
});

describe("cancellation surfaces", () => {
  it("fetches the server impact preview and schedules the cancel", async () => {
    const { calls } = routeFetch((url) => {
      if (url.includes("/cancellation-preview")) {
        return json(200, {
          learnerId: "L2",
          currentHouseholdTotalCents: 18395,
          projectedHouseholdTotalCents: 14496,
          projectedRemainingLearners: [],
        });
      }
      if (url.includes("/api/billing/learners/L2/cancel")) {
        return json(200, { status: "cancel_scheduled", cancelAtPeriodEnd: true, effectiveAt: "2026-09-12T00:00:00.000Z" });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const preview = await getLearnerCancellationPreview("L2");
    expect(preview.status).toBe("success");
    expect(preview.data?.projectedHouseholdTotalCents).toBe(14496);

    const cancel = await cancelHouseholdLearnerSubscription("L2");
    expect(cancel.status).toBe("success");
    expect(cancel.data?.cancelAtPeriodEnd).toBe(true);
    expect(calls.map((c) => c.init?.method)).toEqual(["POST", "POST"]);
  });
});
