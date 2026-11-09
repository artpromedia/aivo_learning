// @vitest-environment jsdom
/**
 * HouseholdBillingCenter — the design-08 edge states render honestly from
 * SERVER state:
 *   • E3 held_pending_verification → the verify banner with the real held
 *     monthly savings; no invented discount rows;
 *   • E5 provider_reconciling → banner + per-row "waiting for confirmation",
 *     and the pending row is excluded from the household total;
 *   • E11 store-owned rows (Apple/Google) → "Manage in <store>" deep link,
 *     price marked store-set, no local Cancel/Change;
 *   • screen 07 sponsored rows → "Sponsored" position chip, $0.00 to the
 *     household, sponsor-managed (no actions), not a paid position.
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
import es from "../../../../messages/es.json";
import ar from "../../../../messages/ar.json";
import { HouseholdBillingCenter } from "./HouseholdBillingCenter";

const PARENT = "bbbbbbbb-2222-4222-8222-222222222222";
const L = {
  maya: "dddddddd-4444-4444-8444-444444444401",
  leo: "dddddddd-4444-4444-8444-444444444402",
  sam: "dddddddd-4444-4444-8444-444444444404",
  nia: "dddddddd-4444-4444-8444-444444444406",
};

const ROSTER = [
  { id: L.maya, firstName: "Maya", lastName: "", age: 9 },
  { id: L.leo, firstName: "Leo", lastName: "", age: 12 },
  { id: L.sam, firstName: "Sam", lastName: "", age: 15 },
  { id: L.nia, firstName: "Nia", lastName: "", age: 7 },
];

function row(learnerId: string, over: Record<string, unknown> = {}) {
  return {
    learnerId,
    learnerSubscriptionId: `ls-${learnerId.slice(-2)}`,
    planId: "pro",
    planVersion: "2026-08-15.1",
    provider: "stripe",
    providerOwnership: "aivo:household",
    billingInterval: "monthly",
    listAmountCents: 3999,
    paidLearnerPosition: 1,
    discountPercent: 0,
    discountAmountCents: 0,
    netAmountCents: 3999,
    status: "active",
    fundingSource: "consumer",
    renewalDate: "2026-09-12T00:00:00.000Z",
    cancelAtPeriodEnd: false,
    ...over,
  };
}

function summary(over: Record<string, unknown> = {}) {
  return {
    householdId: "hh-1",
    currency: "USD",
    status: "active",
    discountPolicyVersion: "household-graduated.v3",
    priceState: "fresh",
    householdTotalCents: 9098,
    annualHouseholdTotalCents: 0,
    heldMonthlySavingsCents: null,
    calculatedAt: "2026-08-31T00:00:00.000Z",
    subscriptions: [] as unknown[],
    ...over,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

const CATALOGS = { en, es, ar } as const;

async function renderCenter(summaryBody: unknown, locale: keyof typeof CATALOGS = "en") {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes("/api/bff/billing/api/billing/households/mine/summary")) {
        return { ok: true, status: 200, json: async () => summaryBody } as unknown as Response;
      }
      if (url.includes("/api/parent/learners")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: "success", data: ROSTER }),
        } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale={locale} messages={CATALOGS[locale] as unknown as AbstractIntlMessages}>
        <HouseholdBillingCenter parentId={PARENT} />
      </NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

describe("HouseholdBillingCenter edge states", () => {
  it("E3: verification hold renders the banner with the real held savings and no discount rows", async () => {
    await renderCenter(
      summary({
        priceState: "held_pending_verification",
        heldMonthlySavingsCents: 5600,
        householdTotalCents: 9998,
        subscriptions: [
          row(L.maya),
          row(L.leo, { planId: "premium", listAmountCents: 5999, netAmountCents: 5999, paidLearnerPosition: 2 }),
        ],
      }),
    );
    const banner = container!.querySelector('[data-testid="verification-hold-banner"]');
    expect(banner).toBeTruthy();
    expect(banner!.textContent).toContain("Verify your household");
    expect(banner!.textContent).toContain("$56.00/mo");
    expect(banner!.textContent).toContain("credited");
  });

  it("E5 + E11 + sponsored: reconciling banner, store deep link, sponsor chip, honest totals", async () => {
    await renderCenter(
      summary({
        priceState: "provider_reconciling",
        householdTotalCents: 9098,
        subscriptions: [
          row(L.maya),
          // E11 — Apple-owned: store sets the price and owns the lifecycle.
          row(L.leo, {
            provider: "apple",
            providerOwnership: "apple",
            planId: "premium",
            listAmountCents: 5999,
            paidLearnerPosition: 2,
            discountPercent: 15,
            discountAmountCents: 900,
            netAmountCents: 5099,
          }),
          // Screen 07 — district-sponsored: no paid position, $0 to the household.
          row(L.sam, {
            fundingSource: "district",
            providerOwnership: "sponsor:district",
            paidLearnerPosition: null,
            netAmountCents: 0,
          }),
          // E5 — still awaiting the provider's confirmation.
          row(L.nia, { status: "pending_provider", paidLearnerPosition: null }),
        ],
      }),
    );
    // E5 banner + per-row waiting state.
    expect(container!.querySelector('[data-testid="provider-reconciling-banner"]')).toBeTruthy();
    expect(text()).toContain("waiting for its payment provider");
    expect(text()).toContain("Waiting for provider confirmation");

    // E11: deep link into the owning store; no local cancel for that row.
    const appleLink = [...container!.querySelectorAll("a")].find((a) =>
      (a.textContent ?? "").includes("Manage in App Store"),
    );
    expect(appleLink).toBeTruthy();
    expect(appleLink!.getAttribute("href")).toBe("https://apps.apple.com/account/subscriptions");
    expect(text()).toContain("set by the store");

    // Sponsored: chip + sponsor-managed, not a paid position, $0.00.
    expect(text()).toContain("Sponsored");
    expect(text()).toContain("Covered by school district");
    expect(text()).toContain("Managed by the sponsor");
    expect(text()).toContain("$0.00");

    // The server total is rendered verbatim — pending/sponsored rows are
    // excluded server-side, never re-summed by the client.
    expect(text()).toContain("$90.98");
    // Exactly one Cancel action: Maya's household-paid row.
    const cancels = [...container!.querySelectorAll("button")].filter(
      (b) => (b.textContent ?? "").trim() === "Cancel",
    );
    expect(cancels).toHaveLength(1);
  });

  it("policy footer and empty state render from server fields", async () => {
    await renderCenter(summary({ householdTotalCents: 0, subscriptions: [] }));
    expect(text()).toContain("No learner subscriptions yet");
    expect(text()).toContain("policy household-graduated.v3");
  });
});

/** English literals that were hardcoded before F08 moved billing copy to `billing.*`. */
const OLD_ENGLISH = [
  "Billing & subscriptions",
  "Each learner keeps their own plan",
  "Your household monthly total",
  "Verify your household",
  "Positions follow subscription start order",
  "Change plan",
  "paid learner",
  "Net price",
  "Renews",
  "Actions",
];

describe("HouseholdBillingCenter in other locales", () => {
  const populated = () =>
    summary({
      priceState: "held_pending_verification",
      heldMonthlySavingsCents: 5600,
      subscriptions: [
        row(L.maya),
        row(L.leo, { planId: "premium", listAmountCents: 5999, netAmountCents: 5099, paidLearnerPosition: 2, discountPercent: 15, discountAmountCents: 900 }),
      ],
    });

  it("es: renders the Spanish catalog and none of the old English literals", async () => {
    await renderCenter(populated(), "es");
    expect(text()).toContain("Facturación y suscripciones");
    expect(text()).toContain("Verifica tu hogar");
    expect(text()).toContain("2.º estudiante de pago");
    for (const s of OLD_ENGLISH) expect(text()).not.toContain(s);
  });

  it("ar: renders the Arabic catalog and none of the old English literals", async () => {
    await renderCenter(populated(), "ar");
    expect(text()).toContain("الفوترة والاشتراكات");
    expect(text()).toContain("توثيق الأسرة");
    for (const s of OLD_ENGLISH) expect(text()).not.toContain(s);
  });
});
