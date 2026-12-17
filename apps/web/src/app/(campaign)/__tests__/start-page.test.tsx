// @vitest-environment jsdom
/**
 * The campaign landing page (/start) inside its route-group chrome, rendered
 * to static HTML with the async server components resolved, and asserted as
 * a DOM:
 *   • the three plan rows and the hero support line bind the view model's
 *     prices and facts — a VM with unusual figures renders those figures, so
 *     nothing commercial lives in copy;
 *   • every signup CTA (hero, band, top bar) is the app-host Free signup, and
 *     the school route is institutional discovery, never signup;
 *   • the synthetic hero art carries the synthetic badge;
 *   • a degraded VM renders no price and no digit-bearing plan row, while both
 *     routes remain;
 *   • landmarks: exactly one banner / main#main / contentinfo, skip link first;
 *   • the footer prints no bare compliance acronym row;
 *   • metadata: noindex,follow with canonical + hreflang alternates.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "../../../../messages/en.json";
import esMessages from "../../../../messages/es.json";
import arMessages from "../../../../messages/ar.json";
import { track } from "@/lib/marketing/analytics";

const messages = { en: enMessages, es: esMessages, ar: arMessages };
let currentLocale: keyof typeof messages = "en";

const lookup = (path: string): unknown =>
  path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages[currentLocale] as Record<string, unknown>);
// Same throwing translator as structured-data-pages.test.tsx, plus the bare
// `getTranslations()` form the shared SkipLink uses.
const translator = (ns?: string) => {
  const full = (key: string) => (ns ? `${ns}.${key}` : key);
  const t = (key: string, vals?: Record<string, unknown>) => {
    const raw = lookup(full(key));
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full(key)}`);
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  const rich = t as unknown as { raw: (k: string) => unknown; has: (k: string) => boolean };
  rich.raw = (key: string) => {
    const raw = lookup(full(key));
    if (raw === undefined) throw new Error(`Missing i18n key: ${full(key)}`);
    return raw;
  };
  rich.has = (key: string) => lookup(full(key)) !== undefined;
  return t;
};
vi.mock("next-intl", () => ({ useLocale: () => currentLocale, useTranslations: (ns?: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => currentLocale, getTranslations: async (ns?: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, priority: _priority, unoptimized: _unoptimized, ...rest }: {
    src: string; alt: string; width: number; height: number; priority?: boolean; unoptimized?: boolean;
  }) => (
    <img src={src} alt={alt} width={width} height={height} {...rest} />
  ),
}));
vi.mock("@/lib/marketing/analytics", () => ({
  track: vi.fn(),
  getConsent: vi.fn(() => "unknown"),
  setConsent: vi.fn(),
  setAttribution: vi.fn(),
  initMarketingCollector: vi.fn(),
}));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

import CampaignLayout from "../layout";
import StartPage, { generateMetadata } from "../start/page";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
import { SITE_URL } from "@/lib/seo";
import { locales } from "@/i18n/config";
import { planDecision } from "@/lib/marketing/plan-decision";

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
  if (el.props && "children" in el.props) {
    const children = await resolveAsync(el.props.children as React.ReactNode);
    // Keep static JSX children positional as in the other marketing route fixtures.
    return React.cloneElement(el, undefined, ...(Array.isArray(children) ? children.flat(Infinity) : [children]));
  }
  return el;
}
const html = async (node: React.ReactNode) => renderToStaticMarkup(<>{await resolveAsync(node)}</>);

/** The whole route: the (campaign) layout's element tree with the page as its children, as a DOM. */
async function renderRoute(): Promise<HTMLElement> {
  document.body.innerHTML = await html(CampaignLayout({ children: <StartPage /> }));
  return document.body;
}
const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const must = <T extends Element>(el: T | null, what: string): T => {
  if (!el) throw new Error(`missing ${what}`);
  return el;
};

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
  policy: null,
  policyState: "flat",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false },
};
/** Figures no copy would ever carry — if they render, they came from the VM. */
const unusual: FamilyPricingViewModel = {
  ...base,
  plans: [
    plan({ id: "free", name: "Aivo Free", amountCents: 0, includedTutorCount: 3, weeklyMinutes: 45 }),
    plan({ id: "pro", name: "Aivo Pro", amountCents: 4150, trialDays: 21 }),
    plan({ id: "premium", name: "Aivo Premium", amountCents: 7777, trialDays: 21, includedTutorCount: 17 }),
  ],
  facts: { ...base.facts, freeTutors: 3, freeWeeklyMinutes: 45, trialDays: 21, totalTutors: 17 },
};
const degraded: FamilyPricingViewModel = {
  ...base,
  degraded: true,
  degradedReason: "catalog_mismatch",
  plans: [],
  policyState: "unavailable",
  facts: { totalTutors: null, freeTutors: null, freeWeeklyMinutes: null, proSelectableSubjects: null, trialDays: null, trialNeedsCard: null },
};

const SIGNUP = appHostUrl("/signup?plan=free");
const en = enMessages.marketing.start;

const vmMock = vi.mocked(getFamilyPricingViewModel);
beforeEach(() => {
  currentLocale = "en";
  vmMock.mockReset();
});

/* ------------------------------------------------------------------ tests */

describe("/start campaign landing page", () => {
  it("renders the three plan rows from the VM: display price plus the ICU-bound facts", async () => {
    vmMock.mockResolvedValue(base);
    const body = await renderRoute();

    const rows = [...body.querySelectorAll('[data-testid^="start-plan-"]')];
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual(["start-plan-free", "start-plan-pro", "start-plan-premium"]);
    expect(text(rows[0])).toContain("Aivo Free");
    expect(text(rows[0])).toContain("2 tutors · 60 min/week");
    expect(text(rows[0])).toContain("$0");
    expect(text(rows[1])).toContain("Aivo Pro");
    expect(text(rows[1])).not.toMatch(/trial|-day/i);
    expect(text(rows[1])).toContain("$39.99");
    expect(text(rows[2])).toContain("Aivo Premium");
    expect(text(rows[2])).toContain("All 14 tutors");
    expect(text(rows[2])).not.toMatch(/trial|-day/i);
    expect(text(rows[2])).toContain("$59.99");

    const plans = must(body.querySelector('[data-testid="start-plans"]'), "plans card");
    expect(text(plans)).not.toMatch(/trial|-day/i);

    const hero = must(body.querySelector('[data-testid="start-hero"]'), "hero");
    expect(text(hero)).toContain("2 tutors · 60 minutes weekly");
    expect(text(hero)).toContain("No credit card required");
  });

  it("prints no 0 and no null: an uncapped Free row says unlimited, a paid plan without a trial has no trial clause", async () => {
    vmMock.mockResolvedValue({
      ...base,
      plans: [
        plan({ id: "free", name: "Aivo Free", amountCents: 0, weeklyMinutes: null }),
        plan({ id: "pro", name: "Aivo Pro", amountCents: 3999, trialDays: 0 }),
        PLANS[2],
      ],
      facts: { ...base.facts, freeWeeklyMinutes: null },
    });
    const body = await renderRoute();
    const rows = [...body.querySelectorAll('[data-testid^="start-plan-"]')];
    expect(text(rows[0])).toContain("2 tutors · unlimited time");
    expect(text(rows[0])).not.toMatch(/0 min|null/);
    expect(text(rows[1])).toContain("More subjects");
    expect(text(rows[1])).toContain("$39.99");
    expect(text(rows[1])).not.toMatch(/-day|trial|null/i);
    expect(text(rows[2])).toContain("All 14 tutors");
    expect(text(rows[2])).not.toMatch(/trial|-day/i);
  });

  it("does not surface trial terms for a card-authorizing pricing view model", async () => {
    vmMock.mockResolvedValue({ ...base, plans: PLANS.map((p) => (p.id === "pro" ? { ...p, requiresCardForTrial: true } : p)) });
    const body = await renderRoute();
    const plans = must(body.querySelector('[data-testid="start-plans"]'), "plans card");
    expect(text(plans)).not.toMatch(/trial|-day|card required/i);
  });

  it("carries no commercial figure in copy: a VM with unusual figures renders exactly those", async () => {
    vmMock.mockResolvedValue(unusual);
    const body = await renderRoute();

    const plans = must(body.querySelector('[data-testid="start-plans"]'), "plans card");
    expect(text(plans)).toContain("3 tutors · 45 min/week");
    expect(text(plans)).toContain("$41.50");
    expect(text(plans)).toContain("All 17 tutors");
    expect(text(plans)).toContain("$77.77");
    expect(text(plans)).not.toMatch(/trial|-day/i);
    expect(text(plans)).not.toContain("14");
    expect(text(plans)).not.toContain("39.99");
    expect(text(plans)).not.toContain("59.99");

    const hero = must(body.querySelector('[data-testid="start-hero"]'), "hero");
    expect(text(hero)).toContain("3 tutors · 45 minutes weekly");
  });

  it("points every signup CTA (hero, band, top bar) at the app-host Free signup, and the school route at discovery — never signup", async () => {
    vmMock.mockResolvedValue(base);
    const body = await renderRoute();

    const signups = [...body.querySelectorAll("a")].filter((a) => (a.getAttribute("href") ?? "").includes("/signup"));
    expect(signups.length).toBe(3);
    for (const a of signups) expect(a.getAttribute("href")).toBe(SIGNUP);
    // one per placement
    for (const scope of ['header[role="banner"]', '[data-testid="start-hero"]', '[data-testid="start-band"]']) {
      const inScope = [...must(body.querySelector(scope), scope).querySelectorAll("a")].filter((a) => a.getAttribute("href") === SIGNUP);
      expect(inScope.length, scope).toBe(1);
    }
    expect(text(must(body.querySelector('header[role="banner"]'), "header"))).toContain(enMessages.marketing.cta.startFree);

    const discovery = must(body.querySelector('[data-testid="start-discovery-cta"]'), "discovery CTA");
    expect(discovery.getAttribute("href")).toBe("/institutions/discovery");
    expect(discovery.outerHTML).not.toContain("signup");
    expect(text(discovery)).toContain(en.school.cta);
    // the school card links nowhere near the parent signup
    const schoolCard = must(discovery.closest("div.rounded-lg"), "school card");
    expect([...schoolCard.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/institutions/discovery"]);
  });

  it("badges the hero art as synthetic", async () => {
    vmMock.mockResolvedValue(base);
    const body = await renderRoute();

    const art = must(body.querySelector('[data-testid="start-hero-art"]'), "hero art");
    const img = must(art.querySelector("img"), "hero image");
    expect(img.getAttribute("src")).toBe("/assets/family-hero.png");
    expect(img.getAttribute("width")).toBe("1600");
    expect(img.getAttribute("height")).toBe("1080");
    expect(img.getAttribute("alt")).toBe(en.hero.imageAlt);
    expect(text(art)).toContain(enMessages.marketing.common.synthetic);
  });

  it("degraded VM: no price, no digit-bearing plan row, no hero figures — copy plus the same two routes", async () => {
    vmMock.mockResolvedValue(degraded);
    const body = await renderRoute();

    expect(body.textContent).not.toContain("$");
    expect(body.querySelectorAll('[data-testid^="start-plan-"]').length).toBe(0);

    const plans = must(body.querySelector('[data-testid="start-plans"]'), "plans card");
    expect(text(plans)).not.toMatch(/\d/);
    expect(text(plans)).toContain(en.plans.degraded);
    expect(plans.getAttribute("data-degraded-reason")).toBe("catalog_mismatch");

    const hero = must(body.querySelector('[data-testid="start-hero"]'), "hero");
    expect(text(hero)).not.toMatch(/\d/);
    expect(text(hero)).toContain("No credit card required");

    const signups = [...body.querySelectorAll("a")].filter((a) => a.getAttribute("href") === SIGNUP);
    expect(signups.length).toBe(3);
    expect(must(body.querySelector('[data-testid="start-discovery-cta"]'), "discovery CTA").getAttribute("href")).toBe("/institutions/discovery");
  });

  it("landmarks: exactly one banner, main#main and contentinfo, with the skip link as the first tab stop", async () => {
    vmMock.mockResolvedValue(base);
    const body = await renderRoute();

    expect(body.querySelectorAll('header[role="banner"]').length).toBe(1);
    expect(body.querySelectorAll("main#main").length).toBe(1);
    expect(body.querySelectorAll('footer[role="contentinfo"]').length).toBe(1);
    expect(body.querySelectorAll("h1").length).toBe(1);

    const first = must(body.querySelector("a, button, input, select, textarea, [tabindex]"), "first focusable");
    expect(first.tagName).toBe("A");
    expect(first.getAttribute("href")).toBe("#main");
    expect(text(first)).toBe(enMessages.nav.skipToContent);
    // the page lives off the shared shell: no mega menu / drawer / language switcher
    expect(body.querySelector('[aria-label="Open menu"]')).toBeNull();
  });

  it("footer carries the scope line and a trust link — never a bare compliance acronym row", async () => {
    vmMock.mockResolvedValue(base);
    const body = await renderRoute();

    const footer = must(body.querySelector('footer[role="contentinfo"]'), "footer");
    expect(text(footer)).not.toMatch(/\bSOC\s?2\b|\bCOPPA\b|\bFERPA\b/);
    expect(text(footer)).toContain(en.footer.scope);
    expect(text(footer)).toContain(`© ${new Date().getFullYear()} Aivo Learning`);
    const trust = must(footer.querySelector('a[href="/trust"]'), "trust link");
    expect(text(trust)).toBe(en.footer.trust);
  });

  it("metadata: noindex,follow with canonical + hreflang alternates for every shipped locale", async () => {
    const meta = await generateMetadata();
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.title).toEqual({ absolute: en.meta.title });
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/start`);
    const languages = meta.alternates?.languages as Record<string, string>;
    expect(Object.keys(languages).length).toBe(locales.length + 1); // + x-default
    expect(languages["x-default"]).toBe(`${SITE_URL}/start`);

    currentLocale = "es";
    const es = await generateMetadata();
    expect(es.alternates?.canonical).toBe(`${SITE_URL}/es/start`);
    expect(es.robots).toEqual({ index: false, follow: true });
  });
});

describe("public-site campaign body", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  const hrefs = (main: Element) => Array.from(main.querySelectorAll("a"), a => a.getAttribute("href"));
  const markers = (main: Element) => Array.from(main.querySelectorAll("[data-testid]"), el => [
    el.getAttribute("data-testid"), el.getAttribute("data-degraded-reason"),
  ]);
  const labels = (main: Element) => Array.from(main.querySelectorAll("h1, h2, h3, a"), el => [el.tagName, text(el)]);

  for (const locale of ["en", "es", "ar"] as const) {
    it.each([["priced", unusual], ["degraded", degraded]] as const)(
      `keeps the %s ${locale} campaign's copy, markers and handoffs when switched on`,
      async (_kind, vm) => {
        currentLocale = locale;
        vmMock.mockResolvedValue(vm);
        vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE", "false");
        const old = must((await renderRoute()).querySelector("main"), "legacy campaign");
        expect(old.querySelector('[class*="--workspace-warm-"]')).toBeTruthy();
        expect(hrefs(old)).toEqual([SIGNUP, "/institutions/discovery", SIGNUP]);

        vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE", "true");
        const body = await renderRoute();
        const main = must(body.querySelector("[data-public-site] main#main"), "public campaign");
        const page = must(main.querySelector(`[lang="${locale}"]`), "localized campaign");
        expect(page.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
        expect(main.querySelector("h1")?.textContent).toBe(messages[locale].marketing.start.hero.title);
        expect(hrefs(main)).toEqual(hrefs(old));
        expect(markers(main)).toEqual(markers(old));
        expect(labels(main)).toEqual(labels(old));
        expect(text(main)).toEqual(text(old));
        expect(vmMock).toHaveBeenCalledTimes(2);
        expect(main.querySelector("[data-marketing-surface], [data-gate3]")).toBeNull();
        expect(main.querySelector('[class*="--workspace-warm-"]')).toBeNull();
        expect(main.innerHTML).not.toMatch(/focus(?:-visible)?:(?:ring|outline)-(?:primary|action|ink|violet|purple|brand)|!bg-action/);
      },
    );
  }

  it("keeps campaign attribution and the original event for each rebuilt signup", async () => {
    vi.stubEnv("AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE", "true");
    vmMock.mockResolvedValue(base);
    vi.mocked(track).mockClear();
    const previous = window.location.href;
    window.history.replaceState({}, "", "/start?utm_source=sample&plan=pro&learner=ignored");
    try {
      const { container } = render(<>{await resolveAsync(<StartPage />)}</>);
      container.addEventListener("click", e => e.preventDefault());
      for (const place of ["hero", "band"]) {
        const signup = must(container.querySelector(`[data-testid="start-${place}"] a`), place);
        expect(signup.getAttribute("href")).toBe(SIGNUP + "&utm_source=sample");
        fireEvent.click(signup);
      }
      expect(vi.mocked(track).mock.calls).toEqual([
        [{ name: "landing_page_viewed", route: "/start" }],
        [{ name: "family_signup_started", from: "start_hero" }],
        [{ name: "family_signup_started", from: "start_band" }],
      ]);
      expect(container.querySelector('[class*="--workspace-warm-"]')).toBeNull();
    } finally {
      window.history.replaceState({}, "", previous);
    }
  });
});
