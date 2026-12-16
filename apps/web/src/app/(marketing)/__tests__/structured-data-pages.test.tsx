// @vitest-environment jsdom
/**
 * Rendered JSON-LD for the public commerce surfaces (/pricing,
 * /families/pricing, /aivo-pad) — the pages behind the Search Console
 * "Merchant listings" issues.
 *
 * The whole page trees render to static HTML (async server components
 * resolved) and the emitted <script type="application/ld+json"> graph is
 * parsed and asserted:
 *   • subscription plans never emit a merchant Product/ProductGroup — their
 *     prices live on the ONE SoftwareApplication node, from the same view
 *     model as the visible cards;
 *   • Enterprise is quote-only in schema (no "Custom", no price-less spec,
 *     no zero) while its card still renders for humans;
 *   • degraded pricing emits no figures; annual offers exist only when the
 *     served model says annual checkout is live;
 *   • the AIVO Pad Product keeps a Brand object, real images, and — during
 *     the waitlist stage — no offer, price, availability, shipping or return
 *     markup, and the refundable deposit never appears as a price;
 *   • canonical URLs, hreflang alternates, and signup CTAs are preserved,
 *     and the structured data is identical across locale variants.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "../../../../messages/en.json";

let currentLocale = "en";

const lookup = (path: string): unknown =>
  path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
const translator = (ns: string) => {
  const t = (key: string, vals?: Record<string, unknown>) => {
    const raw = lookup(`${ns}.${key}`);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  const rich = t as unknown as { raw: (k: string) => unknown; has: (k: string) => boolean };
  rich.raw = (key: string) => {
    const raw = lookup(`${ns}.${key}`);
    if (raw === undefined) throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw;
  };
  rich.has = (key: string) => lookup(`${ns}.${key}`) !== undefined;
  return t;
};
vi.mock("next-intl", () => ({ useLocale: () => currentLocale, useTranslations: (ns: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => currentLocale, getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

import PricingPage, { generateMetadata as pricingMetadata } from "../../(approved-marketing)/pricing/page";
import FamilyPricingPage from "../families/pricing/page";
import AivoPadPage from "../aivo-pad/page";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { SITE_URL } from "@/lib/seo";
import { AIVO_PAD_CONFIG } from "@/lib/aivo-pad";
import { locales } from "@/i18n/config";
import { planDecision } from "@/lib/marketing/plan-decision";

// These tests describe the page with its switch off. Pin it, so a run with
// the switches on (switch-on.yml) tests the same screen; the switch-on
// screen has its own tests.
beforeEach(() => {
  vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE", "false");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/* ----------------------------------------------------------------- render */

/** Recursively resolve async server components so renderToStaticMarkup can print the tree. */
async function resolveAsync(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!React.isValidElement(node)) return node;
  const el = node as React.ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === "function" && (type as { constructor: { name: string } }).constructor.name === "AsyncFunction") {
    const out = await (type as (p: Record<string, unknown>) => Promise<React.ReactNode>)(el.props);
    return resolveAsync(out);
  }
  const props: Record<string, unknown> = {};
  if ("children" in el.props) props.children = await resolveAsync(el.props.children as React.ReactNode);
  if ("pricingContent" in el.props) props.pricingContent = await resolveAsync(el.props.pricingContent as React.ReactNode);
  return React.cloneElement(el, props);
}
const html = async (node: React.ReactNode) => renderToStaticMarkup(<>{await resolveAsync(node)}</>);

/* ------------------------------------------------------------ graph tools */

type Node = Record<string, unknown>;
function graphOf(out: string): unknown[] {
  const scripts = [...out.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
  expect(scripts.length).toBe(1); // one graph per page — never competing entity sets
  return (JSON.parse(scripts[0][1]) as { "@graph": unknown[] })["@graph"];
}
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
function nodesOfType(root: unknown, type: string): Node[] {
  const out: Node[] = [];
  walk(root, (o) => {
    if (o["@type"] === type) out.push(o);
  });
  return out;
}
function priceBearers(root: unknown): Node[] {
  const out: Node[] = [];
  walk(root, (o) => {
    if ("price" in o) out.push(o);
  });
  return out;
}
const json = (v: unknown) => JSON.stringify(v);

/* --------------------------------------------------------------- fixtures */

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
const PLANS = [plan({ id: "free", name: "Aivo Free", amountCents: 0 }), plan({ id: "pro", name: "Aivo Pro", amountCents: 3999 }), plan({ id: "premium", name: "Aivo Premium", amountCents: 5999 })];
const base: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-08-15.1",
  plans: PLANS,
  annualAvailable: false,
  policy: {
    version: "household-graduated.v3",
    tiers: [
      { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
      { paidLearnerPositionFrom: 2, paidLearnerPositionTo: null, percentageOff: 15 },
    ],
  },
  policyState: "active",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false },
};
const annual: FamilyPricingViewModel = {
  ...base,
  annualAvailable: true,
  plans: PLANS.map((p) => (p.amountCents > 0 ? { ...p, annualAmountCents: p.amountCents * 10, annualDisplayPrice: `$${((p.amountCents * 10) / 100).toFixed(2)}` } : p)),
};
const withFocus: FamilyPricingViewModel = {
  ...base,
  focus: { id: "focus", name: "Aivo Focus", amountCents: 999, displayPrice: "$9.99", catalogVersion: "2026-08-01.1", learnMoreHref: "/focus", ctaHref: "https://app.aivolearning.com/signup" },
};
const degraded: FamilyPricingViewModel = { ...base, degraded: true, degradedReason: "catalog_mismatch", plans: [], policy: null, policyState: "unavailable", focus: null };

const vmMock = vi.mocked(getFamilyPricingViewModel);
beforeEach(() => {
  currentLocale = "en";
  vmMock.mockReset();
});

/* ---------------------------------------------------------------- /pricing */

describe("/pricing structured data", () => {
  it("server-renders the family and school audience split", async () => {
    vmMock.mockResolvedValue(base);
    const families = await html(<PricingPage searchParams={Promise.resolve({ for: "families" })} />);
    const schools = await html(<PricingPage searchParams={Promise.resolve({ for: "schools" })} />);

    expect(families).toContain("Choose the support");
    const doc = new DOMParser().parseFromString(families, "text/html");
    const cards = doc.querySelector('[data-testid="family-plan-cards"]');
    expect(cards?.textContent).toContain("$39.99");
    expect(cards?.textContent).toContain("$59.99");
    expect(cards?.textContent).not.toContain("$119");
    for (const plan of base.plans) {
      expect(doc.querySelector(`[data-testid="plan-cta-${plan.id}"]`)?.getAttribute("href")).toBe(plan.signupHref);
    }
    expect(doc.querySelector('[aria-label="Family plan comparison"]')?.textContent).toContain("$39.99");
    expect(schools).toContain("For educators and school teams");
    expect(schools).toContain("Discuss a school pilot");
    expect(schools).not.toContain("$119");
  });

  it("emits no merchant Product/ProductGroup for subscription plans — served prices ride the one SoftwareApplication node", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<PricingPage />);
    const graph = graphOf(out);

    expect(nodesOfType(graph, "Product").length).toBe(0);
    expect(nodesOfType(graph, "ProductGroup").length).toBe(0);

    const apps = nodesOfType(graph, "SoftwareApplication");
    expect(apps.length).toBe(1);
    const app = apps[0];
    expect(app["@id"]).toBe(`${SITE_URL}/#software`);

    const offers = app.offers as Node[];
    expect(offers.map((o) => o.name)).toEqual(["Aivo Free", "Aivo Pro", "Aivo Premium"]);
    expect(offers.map((o) => o.price)).toEqual(["0", "39.99", "59.99"]);
    for (const o of offers) expect(o.priceCurrency).toBe("USD");

    // subscriptions are not merchant listings: no merchant fields, no brand override
    const appJson = json(app);
    expect(appJson).not.toContain("availability");
    expect(appJson).not.toContain("shippingDetails");
    expect(appJson).not.toContain("hasMerchantReturnPolicy");
    expect(appJson).not.toContain('"brand"');

    // page scaffolding survives the removal
    expect(nodesOfType(graph, "Organization").length).toBe(1);
    expect(nodesOfType(graph, "WebSite").length).toBe(1);
    expect(nodesOfType(graph, "WebPage").length).toBe(1);
    expect(nodesOfType(graph, "BreadcrumbList").length).toBe(1);
    expect(nodesOfType(graph, "FAQPage").length).toBe(1);
  });

  it("keeps Enterprise quote-only in schema while its card still renders: no Custom, no price-less spec, no zeroed contract", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<PricingPage />);
    const graph = graphOf(out);

    expect(json(graph)).not.toContain('"Custom"');
    walk(graph, (o) => {
      if (typeof o["@type"] === "string" && (o["@type"] as string).endsWith("PriceSpecification")) {
        expect(o.price).toBeDefined();
      }
    });
    const zeroOffers = nodesOfType(graph, "Offer").filter((o) => o.price === "0" || o.price === 0);
    expect(zeroOffers.length).toBe(1);
    expect(zeroOffers[0].name).toBe("Aivo Free"); // only the genuinely free plan is 0 — Enterprise is never zeroed

    // humans see the approved family pricing plans and school/educator path
    expect(out).toContain("Aivo Free");
    expect(out).toContain("Aivo Pro");
    expect(out).toContain("Aivo Premium");
  });

  it("structured prices agree with the view model, and free signup link is live", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<PricingPage />);
    const graph = graphOf(out);
    const offers = nodesOfType(graph, "SoftwareApplication")[0].offers as Node[];

    for (const p of base.plans.filter((x) => x.amountCents > 0)) {
      const offer = offers.find((o) => o.name === p.name) as Node;
      expect(offer.price).toBe((p.amountCents / 100).toFixed(2)); // same catalog cents
    }
    expect(out).toContain('href="https://app.aivolearning.com/signup"');
  });

  it("annual offers appear only when annual checkout is live, at the actual annual totals", async () => {
    vmMock.mockResolvedValue(annual);
    const withAnnual = graphOf(await html(<PricingPage />));
    const offers = nodesOfType(withAnnual, "SoftwareApplication")[0].offers as Node[];
    expect(offers.length).toBe(5);
    const annuals = offers.filter((o) => (o.name as string).includes("(annual)"));
    expect(annuals.map((o) => o.price)).toEqual(["399.90", "599.90"]);
    for (const o of annuals) expect((o.priceSpecification as Node).billingDuration).toBe("P1Y");

    vmMock.mockResolvedValue(base);
    const withoutAnnual = graphOf(await html(<PricingPage />));
    expect(json(withoutAnnual)).not.toContain("P1Y");
  });

  it("serves Focus as a per-learner add-on offer, never a fourth interchangeable plan", async () => {
    vmMock.mockResolvedValue(withFocus);
    const graph = graphOf(await html(<PricingPage />));
    const offers = nodesOfType(graph, "SoftwareApplication")[0].offers as Node[];
    expect(offers.length).toBe(4);
    const focus = offers.find((o) => o.name === "Aivo Focus") as Node;
    expect(focus.price).toBe("9.99");
    expect(focus.description).toContain("add-on");
    expect(focus.description).toContain("not a standalone plan");
  });

  it("degraded catalog → the plain application node with the free entry offer, and no figures anywhere in the graph", async () => {
    vmMock.mockResolvedValue(degraded);
    const out = await html(<PricingPage />);
    const graph = graphOf(out);

    expect(nodesOfType(graph, "Product").length).toBe(0);
    const app = nodesOfType(graph, "SoftwareApplication")[0];
    expect(app.offers).toMatchObject({ "@type": "Offer", price: "0", priceCurrency: "USD" });
    const s = json(graph);
    expect(s).not.toContain("39.99");
    expect(s).not.toContain("59.99");
    expect(s).not.toContain("Custom");
    expect(out).toContain('data-testid="family-pricing-degraded"');
    expect(out).not.toContain('data-testid="family-plan-cards"');
    expect(out).not.toContain("$119");
    expect(out).not.toContain("$149.99");
  });

  it("emits identical structured data across locale variants (canonical URLs, no locale drift)", async () => {
    vmMock.mockResolvedValue(base);
    const enGraph = graphOf(await html(<PricingPage />));
    currentLocale = "es";
    const esGraph = graphOf(await html(<PricingPage />));
    expect(esGraph).toEqual(enGraph);
    walk(enGraph, (o) => {
      if (typeof o.url === "string") expect(o.url.startsWith(SITE_URL)).toBe(true);
    });
  });

  it("preserves the canonical + hreflang alternates for every shipped locale", async () => {
    vmMock.mockResolvedValue(base);
    const en = await pricingMetadata({});
    expect(en.alternates?.canonical).toBe(`${SITE_URL}/pricing`);
    const languages = en.alternates?.languages as Record<string, string>;
    expect(Object.keys(languages).length).toBe(locales.length + 1); // + x-default
    expect(languages["x-default"]).toBe(`${SITE_URL}/pricing`);

    currentLocale = "es";
    const es = await pricingMetadata({});
    expect(es.alternates?.canonical).toBe(`${SITE_URL}/es/pricing`);
  });
});

/* ------------------------------------------------------- /families/pricing */

describe("/families/pricing structured data", () => {
  it("carries no merchant Product markup and no competing application entity", async () => {
    vmMock.mockResolvedValue(base);
    const out = await html(<FamilyPricingPage />);
    const graph = graphOf(out);

    expect(nodesOfType(graph, "Product").length).toBe(0);
    expect(nodesOfType(graph, "ProductGroup").length).toBe(0);
    const apps = nodesOfType(graph, "SoftwareApplication");
    expect(apps.length).toBe(1);
    expect(apps[0]["@id"]).toBe(`${SITE_URL}/#software`);
    expect(apps[0].offers).toMatchObject({ "@type": "Offer", price: "0", priceCurrency: "USD" });
    expect(nodesOfType(graph, "WebPage")[0]["@id"]).toBe(`${SITE_URL}/families/pricing#webpage`);

    // the visible family cards still render from the same view model
    expect(out).toContain('data-testid="family-plan-cards"');
  });
});

/* ---------------------------------------------------------------- /aivo-pad */

describe("/aivo-pad structured data (live waitlist config)", () => {
  it("keeps the Pad a descriptive Product: Brand object, real images, and no offer while no order channel exists", async () => {
    const out = await html(<AivoPadPage />);
    const graph = graphOf(out);

    const products = nodesOfType(graph, "Product");
    expect(products.length).toBe(1);
    const pad = products[0];
    expect(pad.name).toBe("Aivo Pad");
    expect(pad.brand).toEqual({ "@type": "Brand", name: "Aivo" });
    expect(json(pad.brand)).not.toContain("@id"); // never the Organization reference
    expect((pad.image as string[]).length).toBe(AIVO_PAD_CONFIG.variants.length);
    for (const url of pad.image as string[]) expect(url.startsWith(`${SITE_URL}/assets/pad/`)).toBe(true);

    // waitlist stage: nothing purchasable, nothing invented
    expect("offers" in pad).toBe(false);
    const s = json(graph);
    expect(s).not.toContain("shippingDetails");
    expect(s).not.toContain("hasMerchantReturnPolicy");
    expect(s).not.toContain("PreOrder");
    expect(s).not.toContain("InStock");
    expect(priceBearers(graph).length).toBe(0); // no price fields at all — the $75 deposit stays FAQ prose

    expect(nodesOfType(graph, "FAQPage").length).toBe(1);
    expect(nodesOfType(graph, "Organization").length).toBe(1);
  });
});
