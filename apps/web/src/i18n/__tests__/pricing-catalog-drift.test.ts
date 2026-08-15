import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PLAN_CATALOG, ALL_PLAN_IDS, ADDON_CATALOG, getAddOnDisplayPrice } from "@aivo/billing-entitlements";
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

/** The AIVO Focus add-on card rendered BELOW the tiers (never a 4th column). */
interface AddOnCard {
  id: string;
  name: string;
  price: string;
  per: string;
  statements: string[];
  cta: string;
  learnMore: string;
}

const dir = path.join(process.cwd(), "messages");
const readPricing = (loc: string): { tiers: Tier[]; addon?: AddOnCard } => {
  const obj = JSON.parse(fs.readFileSync(path.join(dir, `${loc}.json`), "utf8")) as {
    marketing?: { pricing?: { tiers?: Tier[]; addon?: AddOnCard } };
  };
  return { tiers: obj.marketing?.pricing?.tiers ?? [], addon: obj.marketing?.pricing?.addon };
};
const readTiers = (loc: string): Tier[] => readPricing(loc).tiers;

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

  it("paid tiers advertise the catalog trial (14 days, no card required)", () => {
    expect(PLAN_CATALOG.pro.trialDays).toBe(14);
    expect(PLAN_CATALOG.premium.trialDays).toBe(14);
    expect(PLAN_CATALOG.pro.requiresPaymentMethodForTrial).toBe(false);
    expect(PLAN_CATALOG.premium.requiresPaymentMethodForTrial).toBe(false);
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

/**
 * AIVO Focus add-on drift gate: the add-on card below the tiers must show the
 * ADDON_CATALOG price (same source self-serve checkout charges from) in EVERY
 * locale, must never appear as a plan tier, and must keep the 8 required
 * purchase-card statements from the design handoff.
 */
describe("marketing.pricing.addon matches ADDON_CATALOG (AIVO Focus)", () => {
  const focus = ADDON_CATALOG.focus;
  /** "$9.99" derived from catalog cents — the only allowed price source. */
  const addonCatalogPrice = `$${(focus.amountCents / 100).toFixed(2)}`;
  const enAddon = readPricing(defaultLocale).addon!;

  it("en carries the add-on card with the catalog identity and price", () => {
    expect(enAddon, "marketing.pricing.addon missing in en").toBeTruthy();
    expect(enAddon.id).toBe(focus.id);
    expect(enAddon.name).toBe(focus.displayName); // "AIVO Focus"
    expect(enAddon.price).toBe(addonCatalogPrice); // "$9.99"
    expect(enAddon.per).toBe("/learner/mo");
    // The display-price helper agrees with the composed card price.
    expect(getAddOnDisplayPrice("focus")).toBe(`${addonCatalogPrice}/learner/month`);
  });

  it("the catalog facts the card advertises still hold (trial, eligibility, content)", () => {
    // No trial — the card must never grow trial copy without the catalog changing.
    expect(focus.trialDays).toBe(0);
    expect(focus.requiresPaymentMethodForTrial).toBe(false);
    // Works with Free, Pro, and Premium; enterprise is contract-resolved.
    expect([...focus.eligibleBasePlans]).toEqual(["free", "pro", "premium"]);
    expect(focus.enterpriseContractEligible).toBe(true);
    // Per-learner monthly, self-serve, and structurally content-neutral.
    expect(focus.pricingModel).toBe("per_learner");
    expect(focus.billingInterval).toBe("month");
    expect(focus.selfServeCheckout).toBe(true);
    expect(focus.active).toBe(true);
    expect(focus.doesNotModifyContentEntitlements).toBe(true);
  });

  it("en carries the 8 required purchase-card statements", () => {
    expect(enAddon.statements).toHaveLength(8);
  });

  for (const loc of locales) {
    it(`${loc}: add-on price is the (unlocalized) catalog price and never a plan tier`, () => {
      const { tiers, addon } = readPricing(loc);
      expect(addon, `${loc} marketing.pricing.addon missing`).toBeTruthy();
      // Price is not translated: every locale shows exactly the catalog price.
      expect(addon!.price, `${loc} addon.price`).toBe(addonCatalogPrice);
      expect(addon!.id).toBe(focus.id);
      expect(addon!.name).toBe(focus.displayName);
      expect(addon!.statements, `${loc} addon.statements`).toHaveLength(8);
      // The add-on renders separate from the plan tiers everywhere — it must
      // never join the tier list as a 4th pricing column.
      expect(tiers).toHaveLength(4);
      expect(tiers.map((t) => t.plan)).not.toContain(focus.id);
    });
  }
});
