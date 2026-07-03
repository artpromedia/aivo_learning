import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PLAN_CATALOG, ALL_PLAN_IDS } from "@aivo/billing-entitlements";
import { locales, defaultLocale } from "../config";

/**
 * Marketing-pricing drift gate: the tier cards on /pricing render from the
 * message catalogs, so the prices there MUST match the canonical plan catalog
 * (@aivo/billing-entitlements PLAN_CATALOG) — the same source Stripe checkout
 * charges from. This gate fails loudly if either side changes without the
 * other, in every locale (prices are intentionally not localized).
 */

interface Tier {
  name: string;
  plan?: string;
  price: string;
  per: string;
  features: string[];
  cta: string;
  featured: boolean;
  contact?: boolean;
}

const dir = path.join(process.cwd(), "messages");
const readTiers = (loc: string): Tier[] => {
  const obj = JSON.parse(fs.readFileSync(path.join(dir, `${loc}.json`), "utf8")) as {
    marketing?: { pricing?: { tiers?: Tier[] } };
  };
  return obj.marketing?.pricing?.tiers ?? [];
};

/** "$39.99" derived from catalog cents — the only allowed price source. */
const catalogPrice = (planId: "free" | "pro" | "premium"): string =>
  `$${((PLAN_CATALOG[planId].amountCents ?? 0) / 100).toFixed(2)}`.replace(/\.00$/, "");

const enTiers = readTiers(defaultLocale);

describe("marketing.pricing tiers match PLAN_CATALOG", () => {
  it("en advertises the canonical 4-plan lineup, in catalog order", () => {
    expect(enTiers.map((t) => t.plan ?? "enterprise-contact")).toEqual([
      "free",
      "pro",
      "premium",
      "enterprise-contact",
    ]);
    expect(ALL_PLAN_IDS).toEqual(["free", "pro", "premium", "enterprise"]);
  });

  it("en tier prices equal PLAN_CATALOG amountCents", () => {
    const byPlan = new Map(enTiers.map((t) => [t.plan, t]));
    expect(byPlan.get("free")!.price).toBe(catalogPrice("free")); // "$0"
    expect(byPlan.get("pro")!.price).toBe(catalogPrice("pro")); // "$39.99"
    expect(byPlan.get("premium")!.price).toBe(catalogPrice("premium")); // "$59.99"
  });

  it("the enterprise tier is contact-sales with no numeric price (contract pricing)", () => {
    const enterprise = enTiers[3];
    expect(enterprise.contact).toBe(true);
    expect(PLAN_CATALOG.enterprise.amountCents).toBeNull();
    expect(enterprise.price).not.toMatch(/\d/);
  });

  it("paid tiers advertise the catalog trial (30 days, card required)", () => {
    expect(PLAN_CATALOG.pro.trialDays).toBe(30);
    expect(PLAN_CATALOG.premium.trialDays).toBe(30);
    expect(PLAN_CATALOG.pro.requiresPaymentMethodForTrial).toBe(true);
    expect(PLAN_CATALOG.premium.requiresPaymentMethodForTrial).toBe(true);
    // Free never needs a card — the catalog agrees.
    expect(PLAN_CATALOG.free.requiresPaymentMethodForTrial).toBe(false);
    expect(PLAN_CATALOG.free.trialDays).toBe(0);
  });

  for (const loc of locales.filter((l) => l !== defaultLocale)) {
    it(`${loc}: tier structure and (unlocalized) prices match en`, () => {
      const tiers = readTiers(loc);
      expect(tiers.length, `${loc} has 4 tiers`).toBe(enTiers.length);
      expect(tiers.map((t) => t.plan)).toEqual(enTiers.map((t) => t.plan));
      expect(tiers.map((t) => t.contact)).toEqual(enTiers.map((t) => t.contact));
      // Prices are not translated: every locale shows exactly the catalog price.
      for (let i = 0; i < 3; i++) {
        expect(tiers[i].price, `${loc} tiers[${i}].price`).toBe(enTiers[i].price);
      }
      expect(tiers[3].price, `${loc} enterprise price is non-numeric`).not.toMatch(/\d/);
    });
  }
});
