// @vitest-environment jsdom
/**
 * HouseholdSavingsSection — the pricing-page ladder explainer + interactive
 * estimator (design 01).
 *   • renders NOTHING until the served catalog+policy arrive (never invented
 *     percentages), and nothing at all when billing is unreachable;
 *   • ladder tiles and row discounts come from the SERVED policy tiers;
 *   • the dark total bar is a polite live region ("Your household monthly
 *     total" + "Household savings") whose numbers re-derive on add/remove —
 *     using the same half-up math the server prices with;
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
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
    // The estimator localizes position badges via useLocale; this suite pins
    // the English rendering against the real en.json.
    useLocale: () => "en",
  };
});

import { HouseholdSavingsSection } from "./HouseholdEstimator";

const CATALOG = {
  plans: [
    { id: "free", name: "AIVO Free", amountCents: 0, annualAmountCents: null, selfServeCheckout: false },
    { id: "pro", name: "AIVO Pro", amountCents: 3999, annualAmountCents: 39990, selfServeCheckout: true },
    { id: "premium", name: "AIVO Premium", amountCents: 5999, annualAmountCents: 59990, selfServeCheckout: true },
    { id: "enterprise", name: "AIVO Enterprise", amountCents: null, annualAmountCents: null, selfServeCheckout: false },
  ],
  addons: [],
  householdDiscountPolicy: {
    version: "household-graduated.v3",
    tiers: [
      { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
      { paidLearnerPositionFrom: 2, paidLearnerPositionTo: 2, percentageOff: 15 },
      { paidLearnerPositionFrom: 3, paidLearnerPositionTo: 3, percentageOff: 25 },
      { paidLearnerPositionFrom: 4, paidLearnerPositionTo: 4, percentageOff: 35 },
      { paidLearnerPositionFrom: 5, paidLearnerPositionTo: null, percentageOff: 40 },
    ],
  },
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

async function renderSection(catalogBody: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      ({ ok: status >= 200 && status < 300, status, json: async () => catalogBody }) as unknown as Response,
    ),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<HouseholdSavingsSection />);
  });
  // Flush the useResult fetch → setState cycle.
  await act(async () => {
    await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

describe("HouseholdSavingsSection", () => {
  it("renders the served ladder (0/15/25/35/40) with example nets on the first paid plan", async () => {
    await renderSection(CATALOG);
    expect(text()).toContain("Household savings");
    expect(text()).toContain("full list price");
    for (const pct of [15, 25, 35, 40]) expect(text()).toContain(`save ${pct}%`);
    // Example nets on Pro: 2nd $33.99 · 3rd $29.99 · 4th $25.99 · 5th+ $23.99.
    for (const net of ["$33.99", "$29.99", "$25.99", "$23.99"]) expect(text()).toContain(net);
    // The retired flat plan never reappears.
    expect(text()).not.toContain("Family plan");
  });

  it("estimates two Pro learners by default and announces totals in a polite live region", async () => {
    await renderSection(CATALOG);
    const region = container!.querySelector('[role="status"][aria-live="polite"]');
    expect(region).toBeTruthy();
    // 3999 + 3399 → $73.98 total, $6.00 household savings.
    expect(region!.textContent).toContain("$73.98");
    expect(region!.textContent).toContain("$6.00");
    expect(text()).toContain("2nd paid learner");
  });

  it("re-derives totals when a learner is added (3rd at 25%)", async () => {
    await renderSection(CATALOG);
    const add = [...container!.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("Add another learner"),
    )!;
    await act(async () => {
      add.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const region = container!.querySelector('[role="status"][aria-live="polite"]')!;
    // 3999 + 3399 + 2999 → $103.97, savings $16.00.
    expect(region.textContent).toContain("$103.97");
    expect(region.textContent).toContain("$16.00");
    expect(text()).toContain("3rd paid learner");
  });

  it("renders nothing without a served policy — no invented percentages", async () => {
    await renderSection({ plans: CATALOG.plans, addons: [] });
    expect(text()).toBe("");
  });

  it("renders nothing when billing is unreachable", async () => {
    await renderSection({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "no url" } }, 503);
    expect(text()).toBe("");
  });
});
