import { describe, expect, it } from "vitest";
import { checkoutStateFromSummary } from "../checkout-status";
import { createTranslator } from "next-intl";
import en from "../../../../../messages/en.json";
import { campaignErrorMessage, campaignReasonMessage } from "@/components/parent/billing/AddLearnerJourney";

const t = createTranslator({ locale: "en", messages: en, namespace: "billing.addLearner" }) as unknown as (
  key: string,
  values?: Record<string, string | number>,
) => string;

const ok = (subscriptions: { learnerId: string; status: string }[]) => ({ status: "success" as const, data: { subscriptions } });

describe("authoritative checkout status (household summary)", () => {
  it("is ready only when billing lists the learner as active or trialing", () => {
    expect(checkoutStateFromSummary(ok([{ learnerId: "l1", status: "active" }]), "l1")).toBe("access_ready");
    expect(checkoutStateFromSummary(ok([{ learnerId: "l1", status: "trialing" }]), "l1")).toBe("access_ready");
  });

  it("a provider-pending, past-due or missing row is still pending, never paid", () => {
    expect(checkoutStateFromSummary(ok([{ learnerId: "l1", status: "pending_provider" }]), "l1")).toBe("checkout_pending");
    expect(checkoutStateFromSummary(ok([{ learnerId: "l1", status: "past_due" }]), "l1")).toBe("checkout_pending");
    expect(checkoutStateFromSummary(ok([{ learnerId: "l2", status: "active" }]), "l1")).toBe("checkout_pending");
  });

  it("an unreadable summary is unknown, not a confirmation", () => {
    expect(checkoutStateFromSummary({ status: "error", error: { code: "SVC_503", message: "x" } }, "l1")).toBe("unknown");
  });
});

describe("campaign copy (billing-svc campaign.<reason>)", () => {
  it("maps checkout campaign codes and ignores other codes", () => {
    expect(campaignErrorMessage("campaign.exhausted", t)).toMatch(/redemption limit/);
    expect(campaignErrorMessage("campaign.something_new", t)).toMatch(/can't be applied/);
    expect(campaignErrorMessage("QUOTE_STALE", t)).toBeNull();
  });

  it("explains the non-stacking selection reasons", () => {
    expect(campaignReasonMessage("household_discount_selected", t)).toMatch(/household discount applies instead/);
    expect(campaignReasonMessage("household_pending_verification", t)).toMatch(/verified/);
    expect(campaignReasonMessage(null, t)).toBeNull();
  });
});
