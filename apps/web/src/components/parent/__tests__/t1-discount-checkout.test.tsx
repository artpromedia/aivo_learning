// @vitest-environment jsdom
/**
 * D18 T1 (MK-1): end-to-end parent card-to-checkout integration test.
 *
 * Exercises the real `LearnerPlanManager` + `CouponRedemptionCard` + `lib/api`
 * wire client (only `fetch` and `window.location.assign` are stubbed):
 *   1. Parent validates and reserves a DISCOUNT code on the plan page.
 *   2. Parent checks the plan terms checkbox and starts Pro checkout.
 *   3. The outgoing `/api/bff/billing/api/billing/checkout/session` request
 *      carries `couponCode: "SAVE20"` and redirects to the returned checkout URL.
 *   4. A non-DISCOUNT (SUBSCRIPTION) redemption does NOT forward `couponCode`
 *      into a later checkout request.
 *
 * Fails on pre-`bfc92ef4` base where `CouponRedemptionCard` had no
 * `onDiscountReserved` callback and `startLearnerCheckout` omitted `couponCode`.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import { LearnerPlanManager } from "../LearnerPlanManager";

const messages = en as unknown as AbstractIntlMessages;
const assignSpy = vi.fn();
const origLocation = window.location;

beforeEach(() => {
  assignSpy.mockReset();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...origLocation, assign: assignSpy },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: origLocation,
  });
});

function stubPlanAndCouponFetch(options: {
  couponType: "DISCOUNT" | "SUBSCRIPTION";
  code: string;
  onCheckout: (body: Record<string, unknown>) => Response | void;
}) {
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (url.endsWith("/plan")) {
      return Response.json({
        planId: "free",
        displayName: "Aivo Free",
        status: "active",
        priceLabel: "$0/month",
        canManagePlan: true,
        sponsorshipType: null,
      });
    }
    if (url.endsWith("/usage")) {
      return Response.json({ weeklyLimitSeconds: 3600, usedSeconds: 600 });
    }
    if (url.endsWith("/subjects")) {
      return Response.json({ selectedSubjects: [] });
    }
    if (url.includes("/focus/")) {
      return Response.json({ entitled: false, status: "inactive" });
    }
    if (url.endsWith("/coupons/validate")) {
      return Response.json({
        valid: true,
        code: options.code,
        couponType: options.couponType,
        discountPct: options.couponType === "DISCOUNT" ? 20 : 0,
        grantsDurationDays: options.couponType === "SUBSCRIPTION" ? 30 : null,
      });
    }
    if (url.endsWith("/coupons/redeem")) {
      return Response.json({
        ok: true,
        code: options.code,
        couponType: options.couponType,
        discountPct: options.couponType === "DISCOUNT" ? 20 : 0,
        reservationExpiresAt: "2026-12-14T22:00:00.000Z",
      });
    }
    if (url.includes("/checkout/session")) {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      const custom = options.onCheckout(parsed);
      if (custom) return custom;
      return Response.json({ checkoutUrl: "https://checkout.stripe.test/cs_discounted_1" });
    }
    return Response.json({}, { status: 200 });
  });
}

describe("D18 T1 (MK-1) — parent CouponRedemptionCard to checkout wire", () => {
  it("carries a reserved DISCOUNT code from CouponRedemptionCard into the checkout session request", async () => {
    let checkoutBody: Record<string, unknown> | null = null;
    const fetchMock = stubPlanAndCouponFetch({
      couponType: "DISCOUNT",
      code: "SAVE20",
      onCheckout: (body) => {
        checkoutBody = body;
      },
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <LearnerPlanManager learnerId="learner-t1" tenantId="tenant-t1" />
      </NextIntlClientProvider>,
    );

    const proCard = await screen.findByTestId("billing-plan-pro");
    const codeInput = screen.getByLabelText(en.billing.coupon.inputLabel);
    fireEvent.change(codeInput, { target: { value: "SAVE20" } });
    fireEvent.click(screen.getByRole("button", { name: en.billing.coupon.apply }));

    const redeemBtn = await screen.findByRole("button", { name: en.billing.coupon.redeem });
    fireEvent.click(redeemBtn);

    await screen.findByText(en.billing.coupon.redeemed.discountTitle);

    const consentCheckbox = within(proCard).getByRole("checkbox");
    fireEvent.click(consentCheckbox);
    fireEvent.click(within(proCard).getByRole("button", { name: "Upgrade to Pro" }));

    await waitFor(() => {
      expect(checkoutBody).not.toBeNull();
    });

    expect(checkoutBody).toMatchObject({
      tenantId: "tenant-t1",
      planId: "pro",
      learnerId: "learner-t1",
      termsAccepted: true,
      couponCode: "SAVE20",
    });
    expect(assignSpy).toHaveBeenCalledWith("https://checkout.stripe.test/cs_discounted_1");
  });

  it("does not forward couponCode to checkout after redeeming a non-DISCOUNT code", async () => {
    let checkoutBody: Record<string, unknown> | null = null;
    vi.stubGlobal(
      "fetch",
      stubPlanAndCouponFetch({
        couponType: "SUBSCRIPTION",
        code: "SUB30",
        onCheckout: (body) => {
          checkoutBody = body;
        },
      }),
    );

    render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <LearnerPlanManager learnerId="learner-t1" tenantId="tenant-t1" />
      </NextIntlClientProvider>,
    );

    const proCard = await screen.findByTestId("billing-plan-pro");
    fireEvent.change(screen.getByLabelText(en.billing.coupon.inputLabel), { target: { value: "SUB30" } });
    fireEvent.click(screen.getByRole("button", { name: en.billing.coupon.apply }));
    fireEvent.click(await screen.findByRole("button", { name: en.billing.coupon.redeem }));
    await screen.findByText(en.billing.coupon.redeemed.pilotTitle);

    fireEvent.click(within(proCard).getByRole("checkbox"));
    fireEvent.click(within(proCard).getByRole("button", { name: "Upgrade to Pro" }));

    await waitFor(() => {
      expect(checkoutBody).not.toBeNull();
    });

    expect(checkoutBody).not.toHaveProperty("couponCode");
  });

  it("surfaces 422 campaign.plan_not_eligible in role=alert without redirecting when reserved code is for a different plan", async () => {
    const requests: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      stubPlanAndCouponFetch({
        couponType: "DISCOUNT",
        code: "PROONLY20",
        onCheckout: (body) => {
          requests.push(body);
          if (body.planId === "premium") {
            return Response.json(
              {
                error: "Campaign code cannot be applied",
                code: "campaign.plan_not_eligible",
                reason: "plan_not_eligible",
              },
              { status: 422 },
            );
          }
          return Response.json({ checkoutUrl: "https://checkout.stripe.test/cs_pro_only_ok" });
        },
      }),
    );

    render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <LearnerPlanManager learnerId="learner-t1" tenantId="tenant-t1" />
      </NextIntlClientProvider>,
    );

    const proCard = await screen.findByTestId("billing-plan-pro");
    const premiumCard = await screen.findByTestId("billing-plan-premium");

    // Reserve Pro-only discount code on the parent billing page.
    fireEvent.change(screen.getByLabelText(en.billing.coupon.inputLabel), { target: { value: "PROONLY20" } });
    fireEvent.click(screen.getByRole("button", { name: en.billing.coupon.apply }));
    fireEvent.click(await screen.findByRole("button", { name: en.billing.coupon.redeem }));
    await screen.findByText(en.billing.coupon.redeemed.discountTitle);

    // Attempt to buy Premium (mismatched plan): refused with 422, alert shown, no redirect.
    fireEvent.click(within(premiumCard).getByRole("checkbox"));
    fireEvent.click(within(premiumCard).getByRole("button", { name: "Upgrade to Premium" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Campaign code cannot be applied");
    expect(assignSpy).not.toHaveBeenCalled();
    expect(requests[0]).toMatchObject({
      planId: "premium",
      couponCode: "PROONLY20",
      termsAccepted: true,
    });

    // Parent can immediately switch to the eligible Pro plan and proceed.
    fireEvent.click(within(proCard).getByRole("checkbox"));
    fireEvent.click(within(proCard).getByRole("button", { name: "Upgrade to Pro" }));

    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith("https://checkout.stripe.test/cs_pro_only_ok");
    });
    expect(requests[1]).toMatchObject({
      planId: "pro",
      couponCode: "PROONLY20",
      termsAccepted: true,
    });
  });

  it("shows the refusal alert without redirecting when a server-held live reservation mismatches the chosen plan after reload", async () => {
    let checkoutBody: Record<string, unknown> | null = null;
    vi.stubGlobal(
      "fetch",
      stubPlanAndCouponFetch({
        couponType: "DISCOUNT",
        code: "PROONLY20",
        onCheckout: (body) => {
          checkoutBody = body;
          return Response.json(
            {
              error: "Campaign code cannot be applied",
              code: "campaign.plan_not_eligible",
              reason: "plan_not_eligible",
            },
            { status: 422 },
          );
        },
      }),
    );

    render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <LearnerPlanManager learnerId="learner-t1" tenantId="tenant-t1" />
      </NextIntlClientProvider>,
    );

    // No code typed on this mount — simulates reload with an active server-side reservation.
    const premiumCard = await screen.findByTestId("billing-plan-premium");
    fireEvent.click(within(premiumCard).getByRole("checkbox"));
    fireEvent.click(within(premiumCard).getByRole("button", { name: "Upgrade to Premium" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Campaign code cannot be applied");
    expect(assignSpy).not.toHaveBeenCalled();
    expect(checkoutBody).not.toHaveProperty("couponCode");
  });
});
