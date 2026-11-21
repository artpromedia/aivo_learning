// @vitest-environment jsdom
/**
 * The marketing homepage, rendered as the real page tree.
 *
 * A source-string test cannot prove a band renders, so this suite resolves the
 * whole async server-component tree to static HTML and asserts the composition
 * contract on the DOM:
 *   • exactly one h1, carrying the positioning line;
 *   • six content sections in the required order;
 *   • no retired copy anywhere in the rendered text (first week / by Friday /
 *     wedge / one sitting);
 *   • the hero routes families to signup and schools to institutions;
 *   • the price teaser uses the served view model and fails closed when degraded;
 *   • the tree renders in every shipped locale with a STRICT translator (no
 *     English fallback), so a missing key in any catalog fails here.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";

const MESSAGES = path.join(process.cwd(), "messages");
const catalogs = new Map<string, Record<string, unknown>>();
const catalog = (loc: string): Record<string, unknown> => {
  let c = catalogs.get(loc);
  if (!c) {
    c = JSON.parse(fs.readFileSync(path.join(MESSAGES, `${loc}.json`), "utf8")) as Record<string, unknown>;
    catalogs.set(loc, c);
  }
  return c;
};

let currentLocale = "en";

/** Strict lookup in the CURRENT locale only — a missing key throws instead of falling back. */
const lookup = (p: string): unknown =>
  p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), catalog(currentLocale));
const translator = (ns: string) => {
  const t = (key: string, vals?: Record<string, unknown>) => {
    const raw = lookup(`${ns}.${key}`);
    if (typeof raw !== "string") throw new Error(`Missing i18n key (${currentLocale}): ${ns}.${key}`);
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  const rich = t as unknown as { raw: (k: string) => unknown; has: (k: string) => boolean };
  rich.raw = (key: string) => {
    const raw = lookup(`${ns}.${key}`);
    if (raw === undefined) throw new Error(`Missing i18n key (${currentLocale}): ${ns}.${key}`);
    return raw;
  };
  rich.has = (key: string) => lookup(`${ns}.${key}`) !== undefined;
  return t;
};
vi.mock("next-intl", () => ({ useLocale: () => currentLocale, useTranslations: (ns: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => currentLocale, getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, className }: { src: string; alt: string; width?: number; height?: number; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

import HomePage from "../page";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
import { locales } from "@/i18n/config";
import { planDecision } from "@/lib/marketing/plan-decision";

/* ----------------------------------------------------------------- render */

/**
 * Recursively resolve async server components so renderToStaticMarkup can
 * print the tree. Unlike the structured-data helper this also walks
 * element-valued props (the final CTA band receives its app-download module
 * as an `appDownload` slot, not as children).
 */
async function resolveAsync(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) {
    const resolved = await Promise.all(node.map(resolveAsync));
    // Cloned static children lose React's "already validated" mark; give
    // keyless elements an index key so the static render stays warning-free.
    return resolved.map((child, i) => (React.isValidElement(child) && child.key == null ? React.cloneElement(child, { key: `resolved-${i}` }) : child));
  }
  if (!React.isValidElement(node)) return node;
  const el = node as React.ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === "function" && (type as { constructor: { name: string } }).constructor.name === "AsyncFunction") {
    const out = await (type as (p: Record<string, unknown>) => Promise<React.ReactNode>)(el.props);
    return resolveAsync(out);
  }
  const next: Record<string, unknown> = {};
  let changed = false;
  for (const [key, value] of Object.entries(el.props)) {
    if (React.isValidElement(value) || Array.isArray(value)) {
      next[key] = await resolveAsync(value as React.ReactNode);
      changed = true;
    }
  }
  return changed ? React.cloneElement(el, next) : el;
}
const html = async (node: React.ReactNode) => renderToStaticMarkup(<>{await resolveAsync(node)}</>);
const dom = (out: string): Document => new DOMParser().parseFromString(`<!doctype html><html><body>${out}</body></html>`, "text/html");
/** Visible text only — like Playwright's innerText, the JSON-LD <script> never counts as page copy. */
const text = (doc: Document) => {
  const body = doc.body.cloneNode(true) as HTMLElement;
  for (const el of body.querySelectorAll("script, style, noscript")) el.remove();
  return (body.textContent ?? "").replace(/\s+/g, " ");
};
const spansWithText = (root: ParentNode, label: string) => [...root.querySelectorAll("span")].filter((s) => s.textContent === label);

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
  seats: { parent: 1, caregiver: over.id === "free" ? 0 : 1, therapist: over.id === "free" ? 0 : 1, teacher: over.id === "free" ? 0 : 1 },
  selfServeCheckout: over.amountCents > 0,
  featured: over.id === "pro",
  signupHref: `https://app.aivolearning.com/signup?plan=${over.id}`,
  decision: planDecision(over.id, { annualAmountCents: null }),
  ...over,
});
const PLANS = [
  plan({ id: "free", name: "Aivo Free", amountCents: 0 }),
  plan({ id: "pro", name: "Aivo Pro", amountCents: 11900 }),
  plan({ id: "premium", name: "Aivo Premium", amountCents: 14999 }),
];
const served: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-11-20.1",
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
const degraded: FamilyPricingViewModel = {
  ...served,
  degraded: true,
  degradedReason: "catalog_mismatch",
  plans: [],
  policy: null,
  policyState: "unavailable",
  facts: { totalTutors: null, freeTutors: null, freeWeeklyMinutes: null, proSelectableSubjects: null, trialDays: null, trialNeedsCard: null },
};

const vmMock = vi.mocked(getFamilyPricingViewModel);
beforeEach(() => {
  currentLocale = "en";
  vmMock.mockReset();
  vmMock.mockResolvedValue(served);
});

const BANDS = [
  "home-band-hero",
  "home-band-free-assessment",
  "home-band-price-teaser",
  "home-band-proof",
  "home-band-audience",
  "home-band-final-cta",
] as const;
const POSITIONING = "Homework help that starts where your child gets stuck.";
const en = (key: string): string => {
  const saved = currentLocale;
  currentLocale = "en";
  try {
    const v = lookup(key);
    if (typeof v !== "string") throw new Error(`fixture key missing: ${key}`);
    return v;
  } finally {
    currentLocale = saved;
  }
};

/* ------------------------------------------------------------------ tests */

describe("homepage composition (rendered tree)", () => {
  it("has exactly one h1, and it is the positioning line", async () => {
    const doc = dom(await html(<HomePage />));
    const h1s = doc.querySelectorAll("h1");
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toBe(POSITIONING);
    expect(h1s[0].closest('[data-testid="home-band-hero"]')).not.toBeNull();
  });

  it("renders a mathematically exact equal-whole fraction comparison diagram (3/4 vs 2/3) in the hero", async () => {
    const doc = dom(await html(<HomePage />));
    const hero = doc.querySelector('[data-testid="home-band-hero"]')!;
    const svg = hero.querySelector('[data-testid="fraction-comparison-svg"]')!;
    expect(svg).not.toBeNull();
    const w34Whole = Number(hero.querySelector('[data-testid="whole-bar-3-4"]')?.getAttribute("width"));
    const w23Whole = Number(hero.querySelector('[data-testid="whole-bar-2-3"]')?.getAttribute("width"));
    const w34Shaded = Number(hero.querySelector('[data-testid="shaded-bar-3-4"]')?.getAttribute("width"));
    const w23Shaded = Number(hero.querySelector('[data-testid="shaded-bar-2-3"]')?.getAttribute("width"));
    expect(w34Whole).toBe(w23Whole);
    expect(w34Shaded / w34Whole).toBeCloseTo(3 / 4, 6);
    expect(w23Shaded / w23Whole).toBeCloseTo(2 / 3, 6);
    expect(w34Shaded).toBeGreaterThan(w23Shaded);
  });

  it("renders six content sections in the required order", async () => {
    const doc = dom(await html(<HomePage />));
    const bands = [...doc.querySelectorAll('[data-testid^="home-band-"]')];
    expect(bands.map((el) => el.getAttribute("data-testid"))).toEqual([...BANDS]);
    for (const el of bands) expect(el.tagName, `${el.getAttribute("data-testid")} must be a <section>`).toBe("SECTION");
    // No nested bands: each band is a top-level landmark of the page, not a child of another band.
    for (const el of bands) expect(el.parentElement?.closest('[data-testid^="home-band-"]')).toBeNull();

    expect(bands.map((el) => el.getAttribute("data-testid"))).toEqual([...BANDS]);
    // The hero is the first section in document order (the e2e hero locator relies on it).
    expect(doc.querySelector("section")?.getAttribute("data-testid")).toBe("home-band-hero");
  });

  it("carries no retired copy anywhere in the rendered text", async () => {
    const body = text(dom(await html(<HomePage />))).toLowerCase();
    for (const term of ["first week", "by friday", "wedge", "one sitting", "brain clone", "virtual brain", "cloud coach", "iep generator"]) {
      expect(body, `retired term present: ${term}`).not.toContain(term);
    }
  });

  it("labels every synthetic card and marks the unmeasured metric honestly — never 0%", async () => {
    const doc = dom(await html(<HomePage />));
    const label = en("marketing.common.synthetic");
    expect(spansWithText(doc, label).length).toBe(1);
    expect(spansWithText(doc.querySelector('[data-testid="home-band-hero"]')!, label).length).toBe(1);
    expect(text(doc)).not.toMatch(/\b0\s?%/);
  });

  it("hero: primary assessment action and secondary schools/districts action", async () => {
    const doc = dom(await html(<HomePage />));
    const hero = doc.querySelector('[data-testid="home-band-hero"]')!;
    const primaries = [...hero.querySelectorAll('a[class*="bg-action"]')];
    expect(primaries.length).toBe(1);
    expect(primaries[0].getAttribute("href")).toBe(appHostUrl("/signup"));
    expect(primaries[0].textContent).toBe(en("marketing.cta.startMyChildFreeAssessment"));

    const byHref = (href: string) => hero.querySelector(`a[href="${href}"]`);
    const schools = byHref("/institutions");
    expect(schools?.textContent).toBe(en("marketing.home.hero.forSchools"));
    expect(schools?.className).toContain("border");
    for (const a of [schools]) {
      expect(a?.getAttribute("href")).not.toContain("signup");
      expect(a?.className).not.toContain("bg-ink");
    }
    // The honesty line sits in the hero with the action.
    expect(hero.textContent).toContain(en("marketing.home.hero.offerDetails"));
    expect(hero.textContent).toContain(en("marketing.home.hero.scopeLine"));
    // No discovery-call CTA competes in the hero any more; schools route out via their own page.
    expect(hero.querySelector('a[href="/institutions/discovery"]')).toBeNull();
  });

  it("assessment section explains the offer, three-step journey, and worked IEP preview", async () => {
    const doc = dom(await html(<HomePage />));
    const band = doc.querySelector('[data-testid="home-band-free-assessment"]')!;
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.title"));
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.noPrerequisites"));
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.honestyNote"));
    expect(band.querySelectorAll("ol > li").length).toBe(3);
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.steps.steps.account.title"));
    expect(band.querySelector('[data-testid="home-worked-iep-preview"]')).not.toBeNull();
  });

  it("price teaser renders live Free, Pro, and Premium family prices, plus quoted school pricing", async () => {
    const doc = dom(await html(<HomePage />));
    const teaser = doc.querySelector('[data-testid="home-band-price-teaser"]')!;
    expect(teaser.textContent).toContain(en("marketing.home.priceTeaser.free"));
    expect(teaser.textContent).toContain("$0");
    expect(teaser.textContent).toContain("Aivo Pro");
    expect(teaser.textContent).toContain("$119.00");
    expect(teaser.textContent).toContain("Aivo Premium");
    expect(teaser.textContent).toContain("$149.99");
    expect(teaser.textContent).toContain(en("marketing.home.priceTeaser.schoolQuoted"));
    expect(teaser.querySelector('a[href="/pricing"]')).not.toBeNull();
    expect(teaser.querySelector('a[href="/testimonials"]')).not.toBeNull();

    vmMock.mockResolvedValue(degraded);
    const without = dom(await html(<HomePage />));
    const unavailable = without.querySelector('[data-testid="home-band-price-teaser"]')!;
    expect(unavailable.textContent).toContain(en("marketing.home.priceTeaser.unavailable"));
    expect(unavailable.textContent).not.toContain("$119.00");
  });

  it("audience section routes families and institutions to their own pages", async () => {
    const doc = dom(await html(<HomePage />));
    const audience = doc.querySelector('[data-testid="home-band-audience"]')!;
    expect(audience.querySelector('a[href="/families"]')).not.toBeNull();
    expect(audience.querySelector('a[href="/institutions"]')).not.toBeNull();
  });

  it("final CTA closes every visitor with Start free and a discovery call (no audience re-weighting)", async () => {
    const doc = dom(await html(<HomePage />));
    const band = doc.querySelector('[data-testid="home-band-final-cta"]')!;
    expect(band.querySelector("h2")?.textContent).toBe(en("marketing.home.finalCta.unselected.title"));
    expect(band.querySelector(`a[href="${appHostUrl("/signup")}"]`)?.textContent).toContain(en("marketing.cta.startFree"));
    expect(band.querySelector('a[href="/institutions/discovery"]')?.textContent).toContain(en("marketing.cta.bookDiscoveryCall"));
  });
});

describe("homepage renders in every shipped locale with a strict translator", () => {
  for (const loc of locales) {
    it(`${loc}: every key the tree renders resolves, and the six sections are present`, async () => {
      currentLocale = loc;
      const doc = dom(await html(<HomePage />));
      expect([...doc.querySelectorAll('[data-testid^="home-band-"]')].map((el) => el.getAttribute("data-testid"))).toEqual([...BANDS]);
      expect(doc.querySelectorAll("h1").length).toBe(1);
      expect(text(doc)).not.toMatch(/\b0\s?%/);
    });
  }
});
