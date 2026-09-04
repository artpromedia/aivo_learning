// @vitest-environment jsdom
/**
 * HouseholdSavingsSection — the family-pricing ladder explainer + interactive
 * estimator (design board 1b).
 *   • props-driven from the shared FamilyPricingViewModel: it never fetches,
 *     and renders NOTHING (no wrapper) when the served policy is absent or
 *     grants no discount — never invented percentages;
 *   • ladder tiles and row discounts come from the SERVED policy tiers, with
 *     the open-ended tier rendered once ("5th+");
 *   • the dark total bar is a polite live region whose numbers re-derive on
 *     add/remove using the same half-up math the server prices with;
 *   • the monthly/annual control exists ONLY when annual is available;
 *   • copy rules: "per learner" phrasing lives in the catalogs; the section
 *     never says "Family plan".
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    // The estimator localizes position badges via useLocale; this suite pins
    // the English rendering against the real en.json.
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { HouseholdSavingsSection } from "./HouseholdEstimator";

const POLICY = {
  version: "household-graduated.v3",
  tiers: [
    { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
    { paidLearnerPositionFrom: 2, paidLearnerPositionTo: 2, percentageOff: 15 },
    { paidLearnerPositionFrom: 3, paidLearnerPositionTo: 3, percentageOff: 25 },
    { paidLearnerPositionFrom: 4, paidLearnerPositionTo: 4, percentageOff: 35 },
    { paidLearnerPositionFrom: 5, paidLearnerPositionTo: null, percentageOff: 40 },
  ],
};
const PLANS = [
  { id: "pro", name: "AIVO Pro", amountCents: 3999, annualAmountCents: 39990 },
  { id: "premium", name: "AIVO Premium", amountCents: 5999, annualAmountCents: 59990 },
];

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

async function render(props: Partial<React.ComponentProps<typeof HouseholdSavingsSection>> = {}) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<HouseholdSavingsSection policy={POLICY} plans={PLANS} annualAvailable={false} {...props} />);
  });
}

const text = () => container!.textContent ?? "";

describe("HouseholdSavingsSection", () => {
  it("renders the served ladder (0/15/25/35/40, open tier once) with example nets on the first paid plan", async () => {
    await render();
    expect(text()).toContain("Household savings");
    expect(text()).toContain("full list price");
    for (const pct of [15, 25, 35, 40]) expect(text()).toContain(`save ${pct}%`);
    expect(text()).toContain("5th+ learner");
    expect(container!.querySelectorAll('[data-testid="household-savings"] li').length).toBeGreaterThanOrEqual(5);
    // Example nets on Pro: 2nd $33.99 · 3rd $29.99 · 4th $25.99 · 5th+ $23.99.
    for (const net of ["$33.99", "$29.99", "$25.99", "$23.99"]) expect(text()).toContain(net);
    expect(container!.querySelector('[data-testid="household-savings"]')?.getAttribute("data-policy-version")).toBe("household-graduated.v3");
    expect(text()).not.toContain("Family plan");
  });

  it("estimates two Pro learners by default and announces totals in a polite live region", async () => {
    await render();
    const region = container!.querySelector('[role="status"][aria-live="polite"]');
    expect(region).toBeTruthy();
    // 3999 + 3399 → $73.98 total, $6.00 household savings.
    expect(region!.textContent).toContain("$73.98");
    expect(region!.textContent).toContain("$6.00");
    expect(text()).toContain("2nd paid learner");
  });

  it("re-derives totals when a learner is added (3rd at 25%) and a plan is switched (each learner's OWN list)", async () => {
    await render();
    const add = [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Add another learner"))!;
    await act(async () => {
      add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    let region = container!.querySelector('[role="status"][aria-live="polite"]')!;
    // 3999 + 3399 + 2999 → $103.97, savings $16.00.
    expect(region.textContent).toContain("$103.97");
    expect(region.textContent).toContain("$16.00");
    expect(text()).toContain("3rd paid learner");

    // Switch the 2nd learner to Premium: 15% of 5999 → 900 → net 5099; total 3999+5099+2999 = 12097.
    const rows = container!.querySelectorAll('[data-testid="household-estimator"] li');
    const premiumBtn = [...rows[1].querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("AIVO Premium"))!;
    await act(async () => {
      premiumBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    region = container!.querySelector('[role="status"][aria-live="polite"]')!;
    expect(region.textContent).toContain("$120.97");
    expect(region.textContent).toContain("$19.00");
  });

  it("shows the monthly/annual control ONLY when annual is available", async () => {
    await render({ annualAvailable: false });
    expect(container!.querySelector('[aria-label="Billing interval"]')).toBeNull();
    expect(text()).not.toContain("/yr");

    await act(async () => {
      root!.render(<HouseholdSavingsSection policy={POLICY} plans={PLANS} annualAvailable />);
    });
    const group = container!.querySelector('[aria-label="Billing interval"]');
    expect(group).toBeTruthy();
    const annualBtn = [...group!.querySelectorAll("button")].find((b) => b.textContent === "Annual")!;
    expect(annualBtn.getAttribute("aria-pressed")).toBe("false");
    await act(async () => {
      annualBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(annualBtn.getAttribute("aria-pressed")).toBe("true");
    // Annual list ×10 with the same percentages and the same half-up rule:
    // 15% of 39990 = 5998.5 → 5999 → net 33991; total 73981 → $739.81 /yr, savings $59.99.
    const region = container!.querySelector('[role="status"][aria-live="polite"]')!;
    expect(region.textContent).toContain("$739.81");
    expect(region.textContent).toContain("$59.99");
    expect(region.textContent).toContain("/yr");
  });

  it("renders nothing without a served policy, and nothing for a flat (no-discount) policy", async () => {
    await render({ policy: null });
    expect(text()).toBe("");
    expect(container!.innerHTML).toBe("");
    await act(async () => {
      root!.render(
        <HouseholdSavingsSection
          policy={{ version: "household-flat-list.v1", tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }] }}
          plans={PLANS}
          annualAvailable={false}
        />,
      );
    });
    expect(container!.innerHTML).toBe("");
  });
});
