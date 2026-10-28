// @vitest-environment jsdom
/**
 * The marketing homepage, rendered as the REAL page tree (D01 §1 "Homepage").
 *
 * A source-string test cannot prove a band renders, so this suite resolves the
 * whole async server-component tree to static HTML and asserts the composition
 * contract on the DOM:
 *   • exactly one h1, carrying the positioning line;
 *   • the eight content bands, in D01 order, each a <section data-testid>,
 *     with the audience router directly after band 2;
 *   • no retired copy anywhere in the rendered text (first week / by Friday /
 *     wedge / one sitting);
 *   • every synthetic card wears its label (hero proof card + the two example
 *     cards = 3) and the unmeasured metric renders "Not yet measured", never 0%;
 *   • the families column renders the served view model's figures and none at
 *     all when the model is degraded;
 *   • the hero's one primary action targets app-host signup while the schools
 *     and partners links target their own routes, never signup;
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
const PLANS = [plan({ id: "free", name: "AIVO Free", amountCents: 0 }), plan({ id: "pro", name: "AIVO Pro", amountCents: 3999 }), plan({ id: "premium", name: "AIVO Premium", amountCents: 5999 })];
const served: FamilyPricingViewModel = {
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
  "home-band-example",
  "home-band-ongoing",
  "home-band-continuity",
  "home-band-shop",
  "home-band-plans",
  "home-band-faq-trust",
] as const;
const POSITIONING = "Every learner understood. Every lesson adapted. Every adult aligned.";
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

  it("renders the eight content bands as sections, in D01 order, with the audience router right after band 2", async () => {
    const doc = dom(await html(<HomePage />));
    const bands = [...doc.querySelectorAll('[data-testid^="home-band-"]')];
    expect(bands.map((el) => el.getAttribute("data-testid"))).toEqual([...BANDS]);
    for (const el of bands) expect(el.tagName, `${el.getAttribute("data-testid")} must be a <section>`).toBe("SECTION");
    // No nested bands: each band is a top-level landmark of the page, not a child of another band.
    for (const el of bands) expect(el.parentElement?.closest('[data-testid^="home-band-"]')).toBeNull();

    const ordered = [...doc.querySelectorAll('[data-testid^="home-band-"], [data-testid="home-audience-router"]')].map((el) =>
      el.getAttribute("data-testid"),
    );
    expect(ordered).toEqual([BANDS[0], BANDS[1], "home-audience-router", ...BANDS.slice(2)]);
    expect(doc.querySelector('[data-testid="home-audience-router"]')?.tagName).toBe("SECTION");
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
    // hero proof card + example result card + example adapted-lesson card = 3 synthetic cards, 3 labels
    expect(spansWithText(doc, label).length).toBe(3);
    expect(spansWithText(doc.querySelector('[data-testid="home-band-hero"]')!, label).length).toBe(1);
    expect(spansWithText(doc.querySelector('[data-testid="home-band-example"]')!, label).length).toBe(2);
    expect(spansWithText(doc, en("marketing.common.notYetMeasured")).length).toBeGreaterThanOrEqual(1);
    expect(doc.querySelector('[data-testid="home-band-example"]')?.textContent).toContain(en("marketing.common.notYetMeasured"));
    expect(text(doc)).not.toMatch(/\b0\s?%/);
  });

  it("hero: one primary action to app-host signup, the tour as tertiary, schools/partners routed to their own pages", async () => {
    const doc = dom(await html(<HomePage />));
    const hero = doc.querySelector('[data-testid="home-band-hero"]')!;
    const primaries = [...hero.querySelectorAll('a[class*="bg-gradient-primary"]')];
    expect(primaries.length).toBe(1);
    expect(primaries[0].getAttribute("href")).toBe(appHostUrl("/signup"));
    expect(primaries[0].textContent).toBe(en("marketing.cta.startMyChildFreeAssessment"));

    const byHref = (href: string) => hero.querySelector(`a[href="${href}"]`);
    expect(byHref("/platform/tour")?.textContent).toContain(en("marketing.cta.seeFirstJourney"));
    const schools = byHref("/institutions/schools-districts");
    const partners = byHref("/partners/foundations");
    expect(schools?.textContent).toBe(en("marketing.home.hero.forSchools"));
    expect(partners?.textContent).toBe(en("marketing.home.hero.forPartners"));
    for (const a of [schools, partners]) {
      expect(a?.getAttribute("href")).not.toContain("signup");
      expect(a?.className).not.toContain("bg-gradient-primary");
      expect(a?.closest("p"), "subordinate links are inline text links").not.toBeNull();
    }
    // The honesty line sits in the hero with the action.
    expect(hero.textContent).toContain(en("marketing.home.hero.offerDetails"));
    expect(hero.textContent).toContain(en("marketing.home.hero.scopeLine"));
    // No discovery-call CTA competes in the hero any more; schools route out via their own page.
    expect(hero.querySelector('a[href="/institutions/discovery"]')).toBeNull();
  });

  it("band 2 explains the free assessment (what you receive + the five-step journey + no prerequisites)", async () => {
    const doc = dom(await html(<HomePage />));
    const band = doc.querySelector('[data-testid="home-band-free-assessment"]')!;
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.title"));
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.noPrerequisites"));
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.includes.honestyNote"));
    expect(band.querySelectorAll("ol > li").length).toBe(5);
    expect(band.textContent).toContain(en("marketing.home.freeAssessment.steps.steps.choosePlan.title"));
  });

  it("bands 3–5 link out honestly: tour walkthrough, comparison footnote, implementation + homeschool routes", async () => {
    const doc = dom(await html(<HomePage />));
    const example = doc.querySelector('[data-testid="home-band-example"]')!;
    expect(example.querySelector('a[href="/platform/tour"]')?.textContent).toContain(en("marketing.home.freeAssessment.example.walkthrough"));

    const ongoing = doc.querySelector('[data-testid="home-band-ongoing"]')!;
    expect(ongoing.textContent).toContain(en("marketing.home.ongoing.adapt.title"));
    expect(ongoing.textContent).toContain(en("marketing.home.ongoing.loop.title"));
    expect(ongoing.querySelector("table")).not.toBeNull(); // supporting detail inside the band
    expect(ongoing.textContent).toContain(en("marketing.home.difference.footnote"));

    const continuity = doc.querySelector('[data-testid="home-band-continuity"]')!;
    expect(continuity.querySelector('a[href="/institutions/implementation"]')).not.toBeNull();
    expect(continuity.querySelector('a[href="/families/homeschool"]')).not.toBeNull();
    const c = continuity.textContent ?? "";
    expect(c).toContain("Connect a supported LMS where available");
    expect(c).toContain("syllabus and weekly-plan uploads");
    expect(c).toContain("Teachers do not approve routine coursework");
    expect(c).toContain("No LMS or district account is required");
  });

  it("band 7 keeps the FAQ CTA and the flag-governed trust statuses with no completion wording", async () => {
    const doc = dom(await html(<HomePage />));
    const band = doc.querySelector('[data-testid="home-band-faq-trust"]')!;
    expect(band.querySelectorAll("details").length).toBe(4);
    expect(band.querySelector(`a[href="${appHostUrl("/signup")}"]`)?.textContent).toBe(en("marketing.cta.startMyChildFreeAssessment"));
    const trust = [...band.querySelectorAll("h3")].find((h) => h.textContent === en("marketing.home.evidence.trustTitle"))?.parentElement;
    expect(trust).toBeDefined();
    const trustText = trust!.textContent ?? "";
    expect(trustText).toMatch(/in progress/i);
    expect(trustText).toMatch(/planned/i);
    expect(trustText).not.toMatch(/soc 2[^.]{0,40}(certified|complete|achieved)/i);
    expect(trustText).not.toMatch(/independently verified/i);
  });

  it("families column renders the served view model's figures, and none when degraded", async () => {
    const withFigures = dom(await html(<HomePage />));
    const col = withFigures.querySelector('[data-testid="home-band-plans"] [data-testid="home-family-summary"]')!;
    expect(col).not.toBeNull();
    for (const p of served.plans) {
      expect(col.textContent).toContain(p.name);
      expect(col.textContent).toContain(p.displayPrice);
    }
    expect(col.textContent).toContain(en("marketing.home.paths.families.trial").replace("{days}", String(served.facts.trialDays)));
    expect(col.querySelector(`a[href="${appHostUrl("/signup")}"]`)).not.toBeNull();

    vmMock.mockResolvedValue(degraded);
    const without = dom(await html(<HomePage />));
    const degradedCol = without.querySelector('[data-testid="home-family-summary"]')!;
    const t = degradedCol.textContent ?? "";
    expect(t).toContain(en("marketing.home.paths.families.degraded"));
    expect(t).not.toMatch(/\$\s?\d/);
    expect(t).not.toMatch(/\b(39\.99|59\.99|14)\b/);
    expect(t).not.toContain("AIVO Pro");
    expect(degradedCol.querySelector('a[href="/families/pricing"]')).not.toBeNull();
    // The rest of the page is unaffected by a degraded catalog.
    expect([...without.querySelectorAll('[data-testid^="home-band-"]')].length).toBe(8);
  });
});

describe("homepage renders in every shipped locale with a strict translator", () => {
  for (const loc of locales) {
    it(`${loc}: every key the tree renders resolves, and the eight bands are present`, async () => {
      currentLocale = loc;
      const doc = dom(await html(<HomePage />));
      expect([...doc.querySelectorAll('[data-testid^="home-band-"]')].map((el) => el.getAttribute("data-testid"))).toEqual([...BANDS]);
      expect(doc.querySelectorAll("h1").length).toBe(1);
      expect(spansWithText(doc, en("marketing.common.notYetMeasured")).length + spansWithText(doc, lookup("marketing.common.notYetMeasured") as string).length).toBeGreaterThanOrEqual(1);
      expect(text(doc)).not.toMatch(/\b0\s?%/);
    });
  }
});
