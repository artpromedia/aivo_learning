import { describe, it, expect, vi, afterEach } from "vitest";
import { startLearnerCheckout, listTutorsForLearner } from "./index";

/**
 * WS-B unit coverage for the BFF-side resilience fallbacks:
 *   - F-34: startLearnerCheckout falls back to the BFF's own Stripe Checkout
 *           route when billing-svc is unconfigured, and fails LOUD (never a
 *           silent/blank success) when checkout itself is unavailable.
 *   - F-10: listTutorsForLearner resolves REAL tutors from the local billing
 *           plan when tutor-svc is unconfigured, instead of erroring the stage.
 *
 * We drive everything through global.fetch so no service needs to run. The BFF
 * proxy for an unconfigured service returns 503 { error: { code:
 * "SERVICE_UNCONFIGURED" } } — exactly what these fallbacks branch on.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

const UNCONFIGURED = {
  ok: false,
  status: 503,
  json: async () => ({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "no url" } }),
} as unknown as Response;

/** Route fetch calls by URL to a handler, recording every request. */
function routeFetch(handler: (url: string, init?: RequestInit) => Response): { calls: string[] } {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

describe("F-34 startLearnerCheckout fallback", () => {
  it("prefers billing-svc when it returns a checkout URL", async () => {
    routeFetch((url) => {
      if (url.includes("/api/bff/billing/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ checkoutUrl: "https://stripe.test/svc-session" }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await startLearnerCheckout("tenant-1", { planId: "pro", learnerId: "L1", termsAccepted: true });
    expect(res.status).toBe("success");
    if (res.status === "success") expect(res.data?.checkoutUrl).toBe("https://stripe.test/svc-session");
  });

  it("falls back to the BFF checkout route when billing-svc is unconfigured", async () => {
    const { calls } = routeFetch((url) => {
      // billing-svc proxy → unconfigured
      if (url.includes("/api/bff/billing/")) return UNCONFIGURED;
      // local BFF checkout route → real Stripe session url
      if (url.endsWith("/api/billing/checkout/session")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: "success",
            data: { checkoutUrl: "https://stripe.test/bff-session", sessionId: "cs_test_1" },
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await startLearnerCheckout("tenant-1", {
      planId: "premium",
      learnerId: "L1",
      selectedSubjects: ["science"],
      termsAccepted: true,
    });

    expect(res.status).toBe("success");
    if (res.status === "success") expect(res.data?.checkoutUrl).toBe("https://stripe.test/bff-session");
    // Must have actually hit the local BFF route, not returned a blank success.
    expect(calls.some((u) => u.endsWith("/api/billing/checkout/session"))).toBe(true);
  });

  it("fails LOUD (surfaces the actionable error) when the BFF checkout is unconfigured", async () => {
    routeFetch((url) => {
      if (url.includes("/api/bff/billing/")) return UNCONFIGURED;
      if (url.endsWith("/api/billing/checkout/session")) {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            status: "error",
            error: {
              code: "CHECKOUT_UNCONFIGURED",
              message: "Checkout is unavailable: no payment provider is configured.",
              ref: "AIVO-503-CHECKOUT_UNCONFIGURED",
            },
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await startLearnerCheckout("tenant-1", { planId: "pro", learnerId: "L1", termsAccepted: true });
    expect(res.status).toBe("error");
    if (res.status === "error") {
      expect(res.error?.code).toBe("CHECKOUT_UNCONFIGURED");
      expect(res.error?.message).toMatch(/no payment provider is configured/i);
    }
  });

  it("D18 T1 (MK-1): carries reserved couponCode on the wire to billing-svc checkout", async () => {
    // Assigned inside the fetch callback; the cast keeps the compiler from narrowing it to null.
    let sentBody = null as Record<string, unknown> | null;
    routeFetch((url, init) => {
      if (url.includes("/api/bff/billing/")) {
        sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return {
          ok: true,
          status: 200,
          json: async () => ({ checkoutUrl: "https://stripe.test/discounted-session" }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await startLearnerCheckout("tenant-1", {
      planId: "pro",
      learnerId: "L1",
      termsAccepted: true,
      couponCode: " SAVE20 ",
    });
    expect(res.status).toBe("success");
    expect(sentBody).not.toBeNull();
    expect(sentBody?.couponCode).toBe("SAVE20");
  });
});

describe("F-10 listTutorsForLearner fallback", () => {
  it("returns REAL tutors from the local plan when tutor-svc is unconfigured (free → core only)", async () => {
    routeFetch((url) => {
      // tutor-svc proxy → unconfigured
      if (url.includes("/api/bff/tutor/")) return UNCONFIGURED;
      // local plan lookup (billing) → free plan
      if (url.includes("/api/bff/billing/") && url.includes("/plan")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            learnerId: "L1",
            planId: "free",
            planVersion: "v1",
            displayName: "Aivo Free",
            priceLabel: "$0",
            sponsorshipType: "free",
            status: "active",
            source: "assignment",
            cancelAtPeriodEnd: false,
            currentPeriodEnd: null,
            selectedSubjects: [],
            selectableSubjectLimit: 0,
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await listTutorsForLearner("L1");
    expect(res.status).toBe("success");
    if (res.status === "success") {
      const tutors = res.data ?? [];
      expect(tutors).toHaveLength(14); // full catalog rendered
      const unlocked = tutors.filter((t) => t.unlocked).map((t) => t.id).sort();
      expect(unlocked).toEqual(["nova", "sage"]); // ELA + Math core only
    }
  });

  it("unlocks core + selected subjects for a Pro plan", async () => {
    routeFetch((url) => {
      if (url.includes("/api/bff/tutor/")) return UNCONFIGURED;
      if (url.includes("/api/bff/billing/") && url.includes("/plan")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            learnerId: "L1",
            planId: "pro",
            planVersion: "v1",
            displayName: "Aivo Pro",
            priceLabel: "$39.99",
            sponsorshipType: "consumer",
            status: "active",
            source: "assignment",
            cancelAtPeriodEnd: false,
            currentPeriodEnd: null,
            selectedSubjects: ["science", "coding"],
            selectableSubjectLimit: 2,
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await listTutorsForLearner("L1");
    expect(res.status).toBe("success");
    if (res.status === "success") {
      const unlocked = (res.data ?? []).filter((t) => t.unlocked).map((t) => t.id).sort();
      // core (nova=math, sage=ela) + spark=science + pixel=coding
      expect(unlocked).toEqual(["nova", "pixel", "sage", "spark"]);
    }
  });

  it("unlocks all 14 tutors for an active Premium plan", async () => {
    routeFetch((url) => {
      if (url.includes("/api/bff/tutor/")) return UNCONFIGURED;
      if (url.includes("/api/bff/billing/") && url.includes("/plan")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            learnerId: "L1",
            planId: "premium",
            planVersion: "v1",
            displayName: "Aivo Premium",
            priceLabel: "$59.99",
            sponsorshipType: "consumer",
            status: "active",
            source: "assignment",
            cancelAtPeriodEnd: false,
            currentPeriodEnd: null,
            selectedSubjects: [],
            selectableSubjectLimit: 0,
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await listTutorsForLearner("L1");
    expect(res.status).toBe("success");
    if (res.status === "success") {
      const unlocked = (res.data ?? []).filter((t) => t.unlocked);
      expect(unlocked).toHaveLength(14);
    }
  });

  it("collapses a lapsed (past_due) Pro plan to core-only tutors", async () => {
    routeFetch((url) => {
      if (url.includes("/api/bff/tutor/")) return UNCONFIGURED;
      if (url.includes("/api/bff/billing/") && url.includes("/plan")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            learnerId: "L1",
            planId: "pro",
            planVersion: "v1",
            displayName: "Aivo Pro",
            priceLabel: "$39.99",
            sponsorshipType: "consumer",
            status: "past_due",
            source: "assignment",
            cancelAtPeriodEnd: false,
            currentPeriodEnd: null,
            selectedSubjects: ["science"],
            selectableSubjectLimit: 2,
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await listTutorsForLearner("L1");
    expect(res.status).toBe("success");
    if (res.status === "success") {
      const unlocked = (res.data ?? []).filter((t) => t.unlocked).map((t) => t.id).sort();
      expect(unlocked).toEqual(["nova", "sage"]);
    }
  });
});
