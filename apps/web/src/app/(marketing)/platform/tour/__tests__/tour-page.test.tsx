// @vitest-environment jsdom
/**
 * /platform/tour rendered as the REAL page tree (InnerPage scaffold + the
 * server tour section + the client island), resolved to static HTML with a
 * STRICT translator in every shipped locale:
 *   • one h1 (the hero title), the structured sections and FAQ, and the tour
 *     section with its seven tabs and the Free step open — the tour mounts
 *     through `children`, so it precedes the sections whose copy describes it;
 *   • the Free step's figures come from the served view model and vanish
 *     when it is degraded, while the Free signup + pricing links remain;
 *   • the learner strip wears the real SyntheticBadge in the server render;
 *   • no retired copy anywhere in the rendered text, in any locale.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn(), getConsent: vi.fn(() => null), setConsent: vi.fn() }));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

import TourPage from "../page";
import { GtmSubPage } from "@/components/marketing/gtm/GtmSubPage";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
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

/** Recursively resolve async server components (including element-valued props) so renderToStaticMarkup can print the tree. */
async function resolveAsync(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) {
    const resolved = await Promise.all(node.map(resolveAsync));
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
const text = (doc: Document | Element) => {
  const root = (doc instanceof Document ? doc.body : doc).cloneNode(true) as HTMLElement;
  for (const el of root.querySelectorAll("script, style, noscript")) el.remove();
  return (root.textContent ?? "").replace(/\s+/g, " ");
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
const served: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-08-15.1",
  plans: [plan({ id: "free", name: "Aivo Free", amountCents: 0 }), plan({ id: "pro", name: "Aivo Pro", amountCents: 3999 }), plan({ id: "premium", name: "Aivo Premium", amountCents: 5999 })],
  annualAvailable: false,
  policy: null,
  policyState: "flat",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false },
};
const degraded: FamilyPricingViewModel = {
  ...served,
  degraded: true,
  degradedReason: "catalog_mismatch",
  plans: [],
  policyState: "unavailable",
  facts: { totalTutors: null, freeTutors: null, freeWeeklyMinutes: null, proSelectableSubjects: null, trialDays: null, trialNeedsCard: null },
};

const vmMock = vi.mocked(getFamilyPricingViewModel);
beforeEach(() => {
  currentLocale = "en";
  vmMock.mockReset();
  vmMock.mockResolvedValue(served);
});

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
const SIGNUP = appHostUrl("/signup?plan=free");

/** Retired phrasing per locale (the strings the rebuild replaced) plus the word for video. */
const RETIRED: Record<string, string[]> = {
  en: ["no video", "one sitting", "first week", "by friday", "wedge", "video"],
  es: ["no hay un video", "de una sola vez", "video"],
  fr: ["pas encore de vidéo", "en une fois", "vidéo"],
  de: ["kein video", "dauert eine sitzung", "video"],
  pt: ["não há um vídeo", "leva uma sessão", "vídeo"],
  zh: ["没有视频", "一次即可完成", "视频"],
  ja: ["動画がない", "1回で終わり", "動画"],
  ko: ["영상이 없는", "한 번에 끝나며", "영상"],
  ar: ["لا يوجد فيديو", "سوى جلسة واحدة", "فيديو"],
  hi: ["कोई वीडियो", "एक ही बैठक में", "वीडियो"],
};

/* ------------------------------------------------------------------ tests */

describe("/platform/tour composition (rendered tree)", () => {
  it("omits the family-pricing CTA on its own route but retains it on other family routes", async () => {
    const pricingPage = dom(await html(<GtmSubPage ns="familyPricing" path="/families/pricing" audience="family" />));
    expect(pricingPage.querySelector('a[href="/families/pricing"]')).toBeNull();

    const familiesPage = dom(await html(<GtmSubPage ns="families" path="/families" audience="family" />));
    expect(familiesPage.querySelector('a[href="/families/pricing"]')).not.toBeNull();
  });

  it("outside English: exactly one h1, the hero title, and the InnerPage scaffold around the tour", async () => {
    // English renders the redesigned Platform surface (next test); every other
    // locale keeps the catalog-driven InnerPage scaffold.
    currentLocale = "es";
    const en = (key: string): string => {
      const v = lookup(key);
      if (typeof v !== "string") throw new Error(`fixture key missing: ${key}`);
      return v;
    };
    const doc = dom(await html(<TourPage />));
    const h1s = doc.querySelectorAll("h1");
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toBe(en("marketing.gtm.tour.hero.title"));
    // Structured sections + FAQ from the rewritten namespace.
    expect(text(doc)).toContain(en("marketing.gtm.tour.sections.1.title"));
    // The tour comes BEFORE the intro section, so that section may not say "below" (the catalog gate checks the words; this pins the order).
    const tour = doc.querySelector('[data-testid="product-tour"]')!;
    const intro = [...doc.querySelectorAll("h2")].find((h) => h.textContent === en("marketing.gtm.tour.sections.0.title"))!.closest("section")!;
    expect(tour.compareDocumentPosition(intro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(text(intro)).toContain(en("marketing.gtm.tour.sections.0.body"));
    expect(doc.querySelectorAll("details").length).toBe(3);
    expect(text(doc)).toContain(en("marketing.gtm.tour.close.title"));
    const graph = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? "").join("\n");
    expect(graph).toContain("FAQPage");
    // Platform audience CTA row: app-host signup + discovery call, never a partner enquiry.
    expect(doc.querySelector(`a[href="${appHostUrl("/signup")}"]`)).not.toBeNull();
  });

  it("in English: the redesigned Platform surface leads with one h1, keeps the tour and its structured data", async () => {
    const doc = dom(await html(<TourPage />));
    expect(doc.querySelectorAll("h1").length).toBe(1);
    expect(doc.querySelector('[data-testid="product-tour"]')).not.toBeNull();
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts.length).toBe(1);
    expect(scripts[0].textContent).toContain(`${"/platform/tour"}#webpage`);
    // FAQ markup must mirror visible questions; this surface shows none of the catalog FAQ.
    expect(scripts[0].textContent).not.toContain("FAQPage");
  });

  it("mounts the tour with seven tabs, the Free step open, its figures from the served view model, and the badged learner strip", async () => {
    const doc = dom(await html(<TourPage />));
    const tour = doc.querySelector('[data-testid="product-tour"]')!;
    expect(tour.tagName).toBe("SECTION");
    expect(tour.querySelectorAll('[role="tab"]').length).toBe(7);
    expect(tour.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain(en("marketing.gtm.tour.walkthrough.tabs.free"));
    const panel = tour.querySelector('[role="tabpanel"]')!;
    expect(text(panel)).toContain("Aivo Free: $0 per learner, per month");
    expect(text(panel)).toContain("2 tutors · 60 minutes of instruction a week");
    expect(text(panel)).not.toMatch(/trial|-day/i);
    expect(panel.querySelector(`a[href="${SIGNUP}"]`)?.textContent).toBe(en("marketing.gtm.tour.walkthrough.steps.free.cta"));
    expect(panel.querySelector('a[href="/families/pricing"]')).not.toBeNull();
    expect(spansWithText(tour.querySelector('[data-testid="tour-learner"]')!, en("marketing.common.synthetic")).length).toBe(1);
    expect(text(tour)).toContain(en("marketing.gtm.tour.walkthrough.disclaimer"));
  });

  it("degraded pricing: the tour states no figure and keeps the safe Free CTA", async () => {
    vmMock.mockResolvedValue(degraded);
    const doc = dom(await html(<TourPage />));
    const tour = doc.querySelector('[data-testid="product-tour"]')!;
    expect(text(tour)).toContain(en("marketing.gtm.tour.walkthrough.steps.free.degraded"));
    expect(text(tour)).not.toMatch(/\$|\b60\b|\b14\b/);
    expect(tour.querySelector(`a[href="${SIGNUP}"]`)).not.toBeNull();
  });

  it("carries no retired copy anywhere in the rendered text", async () => {
    const body = text(dom(await html(<TourPage />))).toLowerCase();
    for (const term of RETIRED.en) expect(body, `retired term present: ${term}`).not.toContain(term);
    expect(body).not.toMatch(/\b0\s?%/);
  });

  for (const loc of locales) {
    it(`${loc}: renders the whole tree with a strict translator and none of that locale's retired phrasing`, async () => {
      currentLocale = loc;
      const doc = dom(await html(<TourPage />));
      expect(doc.querySelectorAll("h1").length).toBe(1);
      const tour = doc.querySelector('[data-testid="product-tour"]')!;
      expect(tour.querySelectorAll('[role="tab"]').length).toBe(7);
      expect(tour.querySelector(`a[href="${SIGNUP}"]`)).not.toBeNull();
      const body = text(doc).toLowerCase();
      for (const term of RETIRED[loc] ?? []) expect(body, `${loc}: retired phrasing present: ${term}`).not.toContain(term.toLowerCase());
    });
  }
});
