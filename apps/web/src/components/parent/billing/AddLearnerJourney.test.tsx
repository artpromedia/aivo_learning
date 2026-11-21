// @vitest-environment jsdom
/**
 * P12 (owner accepted the recommended default on 2026-11-15): the
 * add-learner journey offers the annual interval only when billing-svc
 * reports an annual Stripe Price for every plan on offer
 * (STRIPE_PRICE_PRO_ANNUAL and STRIPE_PRICE_PREMIUM_ANNUAL). Without them
 * the toggle is not rendered and the quote is requested monthly; setting the
 * prices (the served annualCheckoutAvailable flag) brings it back with no
 * code change.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../../messages/en.json";
import { AddLearnerJourney } from "./AddLearnerJourney";

const PARENT = "bbbbbbbb-2222-4222-8222-222222222222";
const LEARNER = "dddddddd-4444-4444-8444-444444444401";

function plans(annual: { pro: boolean; premium: boolean } | null) {
  const flag = (id: "pro" | "premium") => (annual ? { annualCheckoutAvailable: annual[id] } : {});
  return {
    plans: [
      { id: "free", name: "Aivo Free", amountCents: 0, annualAmountCents: null, selfServeCheckout: false },
      { id: "pro", name: "Aivo Pro", amountCents: 11900, annualAmountCents: 119000, selfServeCheckout: true, ...flag("pro") },
      {
        id: "premium",
        name: "Aivo Premium",
        amountCents: 14999,
        annualAmountCents: 149990,
        selfServeCheckout: true,
        ...flag("premium"),
      },
    ],
    addons: [],
    householdDiscountPolicy: {
      version: "household-graduated.v3",
      tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }],
    },
  };
}

const SUMMARY = {
  householdId: "hh-1",
  currency: "USD",
  status: "active",
  discountPolicyVersion: "household-graduated.v3",
  priceState: "fresh",
  householdTotalCents: 0,
  annualHouseholdTotalCents: 0,
  heldMonthlySavingsCents: null,
  calculatedAt: "2026-11-15T00:00:00.000Z",
  subscriptions: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let requests: Array<{ url: string; body: string | null }> = [];
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  requests = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

async function renderJourney(annual: { pro: boolean; premium: boolean } | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, body: typeof init?.body === "string" ? init.body : null });
      if (url.includes("/api/bff/billing/api/billing/plans")) return json(200, plans(annual));
      if (url.includes("/api/bff/billing/api/billing/households/mine/summary")) return json(200, SUMMARY);
      if (url.includes("/api/parent/learners")) {
        return json(200, { status: "success", data: [{ id: LEARNER, firstName: "Maya", lastName: "", age: 9 }] });
      }
      // The signed quote is not under test: answer it as unavailable.
      return json(503, { error: { code: "SERVICE_UNREACHABLE" } });
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={en as unknown as AbstractIntlMessages}>
        <AddLearnerJourney parentId={PARENT} preselectedLearnerId={LEARNER} />
      </NextIntlClientProvider>,
    );
  });
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

const toggle = () => container!.querySelector('[data-testid="add-learner-interval-toggle"]');
const quoteBodies = () =>
  requests.filter((r) => r.body && r.body.includes("billingInterval")).map((r) => JSON.parse(r.body!));

describe("AddLearnerJourney annual toggle (P12)", () => {
  it("is not rendered while the annual prices are not configured, and the quote is monthly", async () => {
    await renderJourney({ pro: false, premium: false });
    expect(container!.textContent).toContain("Aivo Pro");
    expect(toggle()).toBeNull();
    expect(container!.textContent).not.toContain(en.billing.addLearner.plan.annualFree);
    expect(quoteBodies().length).toBeGreaterThan(0);
    for (const body of quoteBodies()) expect(body.billingInterval).toBe("monthly");
  });

  it("is not rendered when only one plan has an annual price", async () => {
    await renderJourney({ pro: true, premium: false });
    expect(toggle()).toBeNull();
  });

  it("is not rendered when billing-svc does not serve the flag at all", async () => {
    await renderJourney(null);
    expect(toggle()).toBeNull();
  });

  it("renders once both annual prices are configured, and choosing annual requests an annual quote", async () => {
    await renderJourney({ pro: true, premium: true });
    const group = toggle();
    expect(group).toBeTruthy();
    const annualButton = [...group!.querySelectorAll("button")].find(
      (b) => b.textContent === en.billing.addLearner.plan.annualFree,
    );
    expect(annualButton).toBeTruthy();
    await act(async () => {
      annualButton!.click();
    });
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await Promise.resolve();
      });
    }
    expect(annualButton!.getAttribute("aria-pressed")).toBe("true");
    expect(quoteBodies().some((b) => b.billingInterval === "annual")).toBe(true);
  });
});
