/**
 * Structured-data helpers (Google Search Console "Merchant listings" fixes).
 *
 * The six reported issues (missing image / priceSpecification.price /
 * shippingDetails / availability / hasMerchantReturnPolicy, invalid brand
 * type) all traced to merchant-Product markup emitted for recurring
 * subscription plans, plus an Organization reference used as `brand`. The fix
 * is structural, and these tests pin it:
 *   • subscription plans are offers on the ONE SoftwareApplication node,
 *     priced from catalog cents — never a merchant Product/ProductGroup, so
 *     no shipping/return/availability markup is owed or invented;
 *   • Enterprise stays quote-only: no price-less PriceSpecification, no
 *     "Custom", no zero, no invented number;
 *   • the AIVO Pad is the one genuine merchant-shaped Product: Brand object,
 *     real images, and a purchasable offer ONLY when the price is confirmed
 *     AND a real order/preorder channel exists (never from a price flag or
 *     the refundable deposit).
 */
import { describe, it, expect, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));

import { SITE_URL, organizationSchema, softwareApplicationSchema, familyPlanSoftwareOffers, padProductSchema } from "../seo";
import { AIVO_PAD_CONFIG, AIVO_PAD_VARIANTS, type AivoPadConfig } from "@/lib/aivo-pad";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { planDecision } from "@/lib/marketing/plan-decision";

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../public");

/* ---------------------------------------------------------------- fixtures */

const plan = (over: Partial<FamilyPlanVM> & Pick<FamilyPlanVM, "id" | "name" | "amountCents">): FamilyPlanVM => ({
  annualAmountCents: null,
  displayPrice: over.amountCents === 0 ? "$0" : `$${(over.amountCents / 100).toFixed(2)}`,
  annualDisplayPrice: null,
  trialDays: over.amountCents === 0 ? 0 : 14,
  requiresCardForTrial: false,
  weeklyMinutes: over.amountCents === 0 ? 60 : null,
  coreSubjectCount: 2,
  includedTutorCount: over.id === "premium" ? 14 : 2,
  selectableSubjectLimit: over.id === "pro" ? 2 : 0,
  seats: { parent: 1, caregiver: 1, therapist: 1, teacher: 1 },
  selfServeCheckout: over.amountCents > 0,
  featured: over.id === "pro",
  signupHref: `https://app.aivolearning.com/signup?plan=${over.id}`,
  decision: planDecision(over.id, { annualAmountCents: null }),
  ...over,
});
const PLANS = [
  plan({ id: "free", name: "Aivo Free", amountCents: 0 }),
  plan({ id: "pro", name: "Aivo Pro", amountCents: 3999 }),
  plan({ id: "premium", name: "Aivo Premium", amountCents: 5999 }),
];
const baseVm: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-08-15.1",
  plans: PLANS,
  annualAvailable: false,
  policy: null,
  policyState: "unavailable",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false },
};
const annualVm: FamilyPricingViewModel = {
  ...baseVm,
  annualAvailable: true,
  plans: PLANS.map((p) => (p.amountCents > 0 ? { ...p, annualAmountCents: p.amountCents * 10, annualDisplayPrice: `$${((p.amountCents * 10) / 100).toFixed(2)}` } : p)),
};
const FOCUS = { id: "focus" as const, name: "Aivo Focus", amountCents: 999, displayPrice: "$9.99", catalogVersion: "2026-08-01.1", learnMoreHref: "/focus", ctaHref: "https://app.aivolearning.com/signup" };
const focusVm: FamilyPricingViewModel = { ...baseVm, focus: FOCUS };
const degradedVm: FamilyPricingViewModel = { ...baseVm, degraded: true, degradedReason: "catalog_mismatch", plans: [] };

const padCfg = (over: Partial<AivoPadConfig>): AivoPadConfig => ({ ...AIVO_PAD_CONFIG, ...over });

/* ----------------------------------------------------------------- helpers */

type Node = Record<string, unknown>;
function walk(root: unknown, visit: (o: Node) => void): void {
  if (Array.isArray(root)) {
    for (const n of root) walk(n, visit);
    return;
  }
  if (root && typeof root === "object") {
    visit(root as Node);
    for (const v of Object.values(root as Node)) walk(v, visit);
  }
}
function priceBearers(root: unknown): Node[] {
  const out: Node[] = [];
  walk(root, (o) => {
    if ("price" in o) out.push(o);
  });
  return out;
}
const json = (v: unknown) => JSON.stringify(v);

/* -------------------------------------------------- softwareApplicationSchema */

it("uses the public brand name in the organization and optional plan descriptions", () => {
  expect(organizationSchema().description).toContain("Aivo Learning");
  const offers = familyPlanSoftwareOffers(focusVm, "/pricing") as Node[];
  expect(offers[3].description).toContain("Aivo Learning");
});

describe("softwareApplicationSchema", () => {
  it("is the one application entity, under a stable @id, with the genuinely-free entry offer by default", () => {
    const node = softwareApplicationSchema();
    expect(node["@id"]).toBe(`${SITE_URL}/#software`);
    expect(node["@type"]).toBe("SoftwareApplication");
    expect(node.offers).toMatchObject({ "@type": "Offer", price: "0", priceCurrency: "USD" });
  });

  it("replaces (not duplicates) the offer list when a page supplies served offers", () => {
    const offers = familyPlanSoftwareOffers(baseVm, "/pricing");
    const node = softwareApplicationSchema({ offers: offers ?? undefined });
    expect(Array.isArray(node.offers)).toBe(true);
    expect((node.offers as unknown[]).length).toBe(3);
    expect(node["@id"]).toBe(`${SITE_URL}/#software`);
  });
});

/* ---------------------------------------------------- familyPlanSoftwareOffers */

describe("familyPlanSoftwareOffers", () => {
  it("prices every plan from amountCents (never display strings) with currency, interval and per-learner basis", () => {
    const offers = familyPlanSoftwareOffers(baseVm, "/pricing") as Node[];
    expect(offers.map((o) => o.name)).toEqual(["Aivo Free", "Aivo Pro", "Aivo Premium"]);
    expect(offers.map((o) => o.price)).toEqual(["0", "39.99", "59.99"]);
    for (const o of offers) {
      expect(o.priceCurrency).toBe("USD");
      expect(o.url).toBe(`${SITE_URL}/pricing`);
      const spec = o.priceSpecification as Node;
      expect(spec["@type"]).toBe("UnitPriceSpecification");
      expect(spec.price).toBe(o.price); // every PriceSpecification carries its price
      expect(spec.billingDuration).toBe("P1M");
      expect(spec.referenceQuantity).toEqual({ "@type": "QuantitativeValue", value: 1, unitText: "learner" });
    }
    // exact catalog math, two decimals — not a re-parse of "$39.99"
    expect(offers[1].price).toBe((3999 / 100).toFixed(2));
  });

  it("keeps Free genuinely free and never zeroes or prices Enterprise (no Custom, no price-less spec)", () => {
    const offers = familyPlanSoftwareOffers(baseVm, "/pricing") as Node[];
    const zeroed = offers.filter((o) => o.price === "0");
    expect(zeroed.length).toBe(1);
    expect(zeroed[0].name).toBe("Aivo Free");
    const s = json(offers);
    expect(s).not.toContain("Enterprise");
    expect(s).not.toContain("Custom");
    walk(offers, (o) => {
      if (typeof o["@type"] === "string" && (o["@type"] as string).endsWith("PriceSpecification")) {
        expect(o.price).toBeDefined();
      }
    });
  });

  it("emits no merchant-listing fields: subscriptions carry no availability, shipping or return markup", () => {
    const s = json(familyPlanSoftwareOffers(focusVm, "/pricing"));
    expect(s).not.toContain("availability");
    expect(s).not.toContain("shippingDetails");
    expect(s).not.toContain("hasMerchantReturnPolicy");
    expect(s).not.toContain('"Product"');
    expect(s).not.toContain("ProductGroup");
  });

  it("adds annual offers only when annual checkout is live, at the actual annual total (never a monthly equivalent)", () => {
    const offers = familyPlanSoftwareOffers(annualVm, "/pricing") as Node[];
    expect(offers.length).toBe(5);
    const annuals = offers.filter((o) => (o.name as string).includes("(annual)"));
    expect(annuals.map((o) => o.price)).toEqual(["399.90", "599.90"]);
    for (const o of annuals) expect((o.priceSpecification as Node).billingDuration).toBe("P1Y");
    // monthly offers stay monthly
    expect(offers.filter((o) => (o.priceSpecification as Node).billingDuration === "P1M").length).toBe(3);
  });

  it("suppresses annual offers when the flag is off, even if annual amounts leak into the vm", () => {
    const leaky = { ...annualVm, annualAvailable: false };
    const offers = familyPlanSoftwareOffers(leaky, "/pricing") as Node[];
    expect(offers.length).toBe(3);
    expect(json(offers)).not.toContain("P1Y");
  });

  it("keeps Focus identifiable as a per-learner add-on to a plan, not an interchangeable subscription", () => {
    const offers = familyPlanSoftwareOffers(focusVm, "/pricing") as Node[];
    expect(offers.length).toBe(4);
    const focus = offers[3];
    expect(focus.name).toBe("Aivo Focus");
    expect(focus.price).toBe("9.99");
    expect(focus.url).toBe(`${SITE_URL}/focus`);
    expect(focus.description).toContain("add-on");
    expect(focus.description).toContain("not a standalone plan");
  });

  it("fails closed: degraded or empty view models produce no offers at all", () => {
    expect(familyPlanSoftwareOffers(degradedVm, "/pricing")).toBeNull();
    expect(familyPlanSoftwareOffers({ ...baseVm, plans: [] }, "/pricing")).toBeNull();
  });

  it("fails closed on any unserializable amount instead of inventing a price", () => {
    for (const bad of [3999.5, -100, Number.NaN, Number.POSITIVE_INFINITY]) {
      const vm = { ...baseVm, plans: [PLANS[0], { ...PLANS[1], amountCents: bad }, PLANS[2]] };
      expect(familyPlanSoftwareOffers(vm, "/pricing")).toBeNull();
    }
    const badFocus = { ...focusVm, focus: { ...FOCUS, amountCents: 9.99 } };
    expect(familyPlanSoftwareOffers(badFocus, "/pricing")).toBeNull();
  });
});

/* ------------------------------------------------------------ padProductSchema */

describe("padProductSchema", () => {
  const description = "Aivo Pad — a calmer, more personal way to learn.";

  it("live config (waitlist, unannounced): descriptive Product with Brand object and real images — no offer, price, shipping or returns", () => {
    const node = padProductSchema(AIVO_PAD_CONFIG, { description });
    expect(node.brand).toEqual({ "@type": "Brand", name: "Aivo" });
    expect(json(node.brand)).not.toContain("@id"); // never the Organization reference
    expect(node.image).toHaveLength(AIVO_PAD_VARIANTS.length);
    expect("offers" in node).toBe(false);
    const s = json(node);
    expect(s).not.toContain('"price"');
    expect(s).not.toContain("availability");
    expect(s).not.toContain("shippingDetails");
    expect(s).not.toContain("hasMerchantReturnPolicy");
  });

  it("a confirmed price ALONE does not publish an offer while the only channel is the waitlist", () => {
    const node = padProductSchema(padCfg({ pricingStatus: "confirmed", basePrice: 449 }), { description });
    expect("offers" in node).toBe(false);
  });

  it("an estimated price never publishes an offer, even with an order channel open", () => {
    const node = padProductSchema(padCfg({ pricingStatus: "estimated", basePrice: 449, orderChannel: "preorder" }), { description });
    expect("offers" in node).toBe(false);
  });

  it("confirmed price + real preorder channel → offer with the device price and PreOrder availability", () => {
    const node = padProductSchema(padCfg({ pricingStatus: "confirmed", basePrice: 449, orderChannel: "preorder" }), { description });
    expect(node.offers).toMatchObject({
      "@type": "Offer",
      price: "449",
      priceCurrency: "USD",
      availability: "https://schema.org/PreOrder",
      url: `${SITE_URL}/aivo-pad`,
    });
  });

  it("confirmed price + open ordering → InStock availability derived from the channel, never hardcoded", () => {
    const node = padProductSchema(padCfg({ pricingStatus: "confirmed", basePrice: 449, orderChannel: "order" }), { description });
    expect((node.offers as Node).availability).toBe("https://schema.org/InStock");
  });

  it("guards against a broken confirmed state (missing/zero price) instead of emitting a wrong offer", () => {
    for (const basePrice of [null, 0, Number.NaN]) {
      const node = padProductSchema(padCfg({ pricingStatus: "confirmed", basePrice, orderChannel: "preorder" }), { description });
      expect("offers" in node).toBe(false);
    }
  });

  it("the refundable reservation deposit never becomes a product purchase price", () => {
    for (const cfg of [AIVO_PAD_CONFIG, padCfg({ pricingStatus: "confirmed", basePrice: 449, orderChannel: "preorder" })]) {
      const node = padProductSchema(cfg, { description });
      for (const bearer of priceBearers(node)) {
        expect(bearer.price).not.toBe(String(cfg.minDeposit));
        expect(bearer.price).not.toBe(cfg.minDeposit);
      }
    }
  });

  it("every referenced product image resolves to a real file under public/", () => {
    const node = padProductSchema(AIVO_PAD_CONFIG, { description });
    for (const url of node.image as string[]) {
      expect(url.startsWith(`${SITE_URL}/`)).toBe(true);
      const rel = url.slice(SITE_URL.length);
      expect(fs.existsSync(path.join(PUBLIC_DIR, rel))).toBe(true);
    }
  });
});

/* ------------------------------------------------------------- shared assets */

describe("marketing structured-data assets", () => {
  it("the logo used as primaryImageOfPage exists and is publicly served", () => {
    expect(fs.existsSync(path.join(PUBLIC_DIR, "assets/aivo-logo-purple.png"))).toBe(true);
  });
});
