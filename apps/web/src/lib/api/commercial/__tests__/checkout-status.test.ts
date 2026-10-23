import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptCheckoutStatus, getCheckoutStatus, isRealSessionId, CHECKOUT_SESSION_PLACEHOLDER } from "../checkout-status";
import { campaignErrorMessage } from "@/components/parent/billing/AddLearnerJourney";

describe("authoritative checkout status", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never reads an unknown state as paid", () => {
    expect(adaptCheckoutStatus({ state: "succeeded" }).state).toBe("unknown");
    expect(adaptCheckoutStatus(null).state).toBe("unknown");
    expect(adaptCheckoutStatus({ state: "access_ready", learnerId: "l1" })).toMatchObject({ state: "access_ready", learnerId: "l1" });
  });

  it("rejects the unsubstituted Stripe placeholder and junk ids", () => {
    expect(isRealSessionId(CHECKOUT_SESSION_PLACEHOLDER)).toBe(false);
    expect(isRealSessionId("../../etc")).toBe(false);
    expect(isRealSessionId(null)).toBe(false);
    expect(isRealSessionId("cs_test_a1B2c3")).toBe(true);
  });

  it("an unshipped status route is an error, not a confirmation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const r = await getCheckoutStatus("cs_test_123456");
    expect(r.status).toBe("error");
  });

  it("maps campaign evaluation codes to plain language and ignores other codes", () => {
    expect(campaignErrorMessage("CAMPAIGN_EXPIRED")).toMatch(/expired/);
    expect(campaignErrorMessage("CAMPAIGN_SOMETHING_NEW")).toMatch(/can't be applied/);
    expect(campaignErrorMessage("QUOTE_STALE")).toBeNull();
  });
});
