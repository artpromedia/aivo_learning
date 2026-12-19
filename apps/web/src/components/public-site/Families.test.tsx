// @vitest-environment jsdom
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAMILY_TRIAL, FAMILY_TRIAL_OFFER_VERSION } from "@aivo/billing-entitlements";
import { loadCatalog } from "@/i18n/catalog";
import { dirForLocale, locales, localePath, type Locale } from "@/i18n/config";
import { planDecision } from "@/lib/marketing/plan-decision";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPlanVM, FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import * as reads from "@/lib/marketing/public-site-reads";
import Families, { generateMetadata as familyMeta } from "@/app/(marketing)/families/page";
import Pricing, { generateMetadata as pricingMeta } from "@/app/(marketing)/families/pricing/page";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import gate3Family from "@/components/gate3/Family.module.css";
import families from "./Families.module.css";

let enabled: boolean;
let locale: Locale;
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => locale,
  getTranslations: async (namespace: string) =>
    createTranslator({ locale, messages: await loadCatalog(locale), namespace, timeZone: "UTC" }),
}));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@/components/gate3/Family", () => ({
  default: ({ children, path }: { children?: React.ReactNode; path: string }) => <div data-legacy={path}>{children}</div>,
}));
vi.mock("@/lib/marketing/family-pricing", () => ({ getFamilyPricingViewModel: vi.fn() }));

const offerVersion = FAMILY_TRIAL_OFFER_VERSION;
function plan(id: FamilyPlanVM["id"], cents: number): FamilyPlanVM {
  return {
    id, name: "Aivo " + id, amountCents: cents, displayPrice: "USD " + cents / 100,
    annualAmountCents: null, annualDisplayPrice: null, offerVersion,
    trialDays: 0, requiresCardForTrial: false, weeklyMinutes: null, coreSubjectCount: 2,
    includedTutorCount: 2, selectableSubjectLimit: 0, featured: id === "pro", selfServeCheckout: cents > 0,
    seats: { parent: 2, caregiver: 1, teacher: 0, therapist: 0 },
    signupHref: "/signup?plan=" + id,
    familyTrial: cents ? FAMILY_TRIAL : null,
    trialHref: cents ? "/signup?plan=" + id + "&intent=trial" : null,
    decision: planDecision(id, { annualAmountCents: null, offerVersion }),
  };
}
const model: FamilyPricingViewModel = {
  degraded: false, degradedReason: null, catalogVersion: offerVersion, offerVersion,
  plans: [plan("free", 0), plan("pro", 11900), plan("premium", 14999)],
  annualAvailable: false, policy: null, policyState: "unavailable", focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 0, trialNeedsCard: false },
};

// Resolve only server components. Client islands render under the real locale provider.
async function resolve(node: React.ReactNode): Promise<React.ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return node;
  if (typeof node.type === "function" && node.type.constructor.name === "AsyncFunction") {
    return resolve(await (node.type as React.FunctionComponent<{ children?: React.ReactNode }>)(node.props));
  }
  if (!("children" in node.props)) return node;
  const children = await resolve(node.props.children);
  return React.cloneElement(node, {}, ...(Array.isArray(children) ? children : [children]));
}

async function doc(page: React.ReactNode) {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={await loadCatalog(locale)} timeZone="UTC">
      {await resolve(page)}
    </NextIntlClientProvider>,
  );
  return new DOMParser().parseFromString(html, "text/html");
}

beforeEach(() => {
  locale = "en";
  enabled = true;
  vi.mocked(getFamilyPricingViewModel).mockReset().mockResolvedValue(model);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("public family pages", () => {
  it("keeps both old wrappers, plan links and approved comparison when off", async () => {
    enabled = false;
    const claim = vi.spyOn(reads, "readGovernedPublicClaim");
    expect((await doc(await Families())).querySelector('[data-legacy="/families"]')).toBeTruthy();
    const pricing = await doc(await Pricing());
    expect(pricing.querySelector('[data-legacy="/families/pricing"] .family-comparison')).toBeTruthy();
    expect(pricing.querySelector('[data-testid="plan-cta-pro"]')?.getAttribute("href")).toBe(model.plans[1].signupHref);
    expect(claim).not.toHaveBeenCalled();
  });

  it.each(locales)("renders the sample and real checkout choices in %s", async (lang) => {
    locale = lang;
    const family = await doc(await Families());
    expect(family.querySelector("h1")?.closest("[dir]")?.getAttribute("dir")).toBe(dirForLocale(lang));
    expect(family.querySelector("a[href='#observations']")).toBeTruthy();
    expect(family.querySelectorAll("#observations tbody th[scope=row]")).toHaveLength(2);
    expect(family.querySelector("#observations caption")?.textContent).toBeTruthy();
    for (const anchor of ["#homeschool", "#iep"]) expect(family.querySelector(anchor + " summary")).toBeTruthy();
    const profile = reads.readGovernedPublicClaim("virtual-brain-governance");
    if (profile.status !== "available") throw new Error("Missing profile fixture");
    expect(family.querySelector('[data-claim-id="virtual-brain-governance"]')?.textContent).toContain(profile.text);
    for (const path of ["/platform/tour#preview", "/families/pricing", "/families/recover", "/families/welcome-back"]) {
      expect(family.querySelector('a[href="' + localePath(lang, path) + '"]')).toBeTruthy();
    }
    const pricing = await doc(await Pricing());
    expect(pricing.querySelector("h1")?.closest("[dir]")?.getAttribute("dir")).toBe(dirForLocale(lang));
    expect(getFamilyPricingViewModel).toHaveBeenCalledTimes(1);
    expect(pricing.querySelectorAll("[data-aivo-plan-card]")).toHaveLength(model.plans.length);
    for (const p of model.plans) {
      expect(pricing.querySelector('[data-plan="' + p.id + '"]')?.textContent).toContain(p.displayPrice);
      expect(pricing.querySelector('[data-testid="plan-cta-' + p.id + '"]')?.getAttribute("href")).toBe(p.signupHref);
    }
    expect(pricing.querySelector('[data-testid="plan-trial-cta-pro"]')?.getAttribute("href")).toBe(model.plans[1].trialHref);
    expect(pricing.querySelector('[data-claim-id="pricing-trial"]')?.getAttribute("lang")).toBe("en");
    expect(pricing.body.textContent).not.toMatch(/\bAivo\b(?! Learning)|14 tutors|16 subjects/i);
    for (const meta of [await familyMeta(), await pricingMeta()]) {
      expect(meta.title).toEqual({ absolute: expect.stringContaining("Aivo Learning") });
      expect(meta.description).not.toMatch(/\bAivo\b(?! Learning)/i);
    }
  });

  it("shows no trial claims or stale numbers on catalog failure and leaves the retry target intact", async () => {
    vi.mocked(getFamilyPricingViewModel).mockResolvedValue({ ...model, degraded: true, degradedReason: "catalog_mismatch", plans: [] });
    const pricing = await doc(await Pricing());
    expect(pricing.querySelector("[data-claim-id], [data-aivo-plan-card]")).toBeNull();
    expect(pricing.querySelector('[data-testid="family-pricing-degraded"] a[href="/families/pricing"]')).toBeTruthy();
    expect(pricing.body.textContent).not.toMatch(/USD|\$/);
  });

  it("opens the family FAQ targeted by redirects on arrival and on hash changes", async () => {
    const original = location.href;
    const scroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn();
    history.replaceState(null, "", "/families#iep");
    const view = render(await Families());
    try {
      expect(view.container.querySelector("details#iep")?.hasAttribute("open")).toBe(true);
      history.replaceState(null, "", "/families#homeschool");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      expect(view.container.querySelector("details#homeschool")?.hasAttribute("open")).toBe(true);
    } finally {
      view.unmount();
      Element.prototype.scrollIntoView = scroll;
      history.replaceState(null, "", original);
    }
  });

  it("styles the family FAQ with its own D1 rules, not the gate3 Family module", async () => {
    const group = (await doc(await Families())).querySelector("details#iep")?.parentElement;
    expect(group?.classList.contains(families.questions)).toBe(true);
    expect(group?.classList.contains(gate3Family.questions)).toBe(false);
    // gate3 .questions uses var(--line), which only the gate3 .root defines.
    const css = readFileSync(join(__dirname, "Families.module.css"), "utf8");
    const rules = [...css.matchAll(/([^{}]*\.questions[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.some(([, sel, body]) => /details/.test(sel) && /1px solid var\(--access-line\)/.test(body))).toBe(true);
    expect(rules.some(([, sel, body]) => /summary/.test(sel) && /min-block-size:\s*(44px|var\(--access-adult-target\))/.test(body))).toBe(true);
    expect(css).not.toMatch(/var\(--line\)/);
  });

  it("preserves the served interval, estimator and Focus links in the new presentation", async () => {
    locale = "ar";
    vi.mocked(getFamilyPricingViewModel).mockResolvedValue({
      ...model, annualAvailable: true, policyState: "active",
      policy: { version: "served", tiers: [
        { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
        { paidLearnerPositionFrom: 2, paidLearnerPositionTo: null, percentageOff: 12 },
      ] },
      plans: model.plans.map(p => ({ ...p, annualAmountCents: p.amountCents ? p.amountCents * 10 : null })),
      focus: { id: "focus", name: "Aivo Focus", displayPrice: "USD 8", amountCents: 800, catalogVersion: "served",
        learnMoreHref: "/focus", ctaHref: "/signup" },
    });
    const pricing = await doc(await Pricing());
    expect(pricing.querySelector('[data-testid="family-plan-cards"] [role="group"]')).toBeTruthy();
    expect(pricing.querySelector('[data-policy-version="served"] [data-testid="household-estimator"]')).toBeTruthy();
    expect(pricing.querySelector('[data-testid="focus-addon"] a[href="/ar/focus"]')).toBeTruthy();
    expect(pricing.querySelector('[data-testid="focus-addon"] a[href="/signup"]')?.textContent).toContain("التسجيل");
    expect(pricing.body.textContent).not.toMatch(/\bAivo\b(?! Learning)/i);
  });

  it("suppresses withdrawn claims and does not advertise the trial on a different offer", async () => {
    const claim = vi.spyOn(reads, "readGovernedPublicClaim").mockImplementation((claimId) => ({
      status: "unavailable", reason: "not_renderable", claimId,
    }));
    expect((await doc(await Families())).querySelector("[data-claim-id]")).toBeNull();
    expect(claim).toHaveBeenCalledWith("virtual-brain-governance");
    expect((await doc(await Pricing())).querySelector("[data-claim-id]")).toBeNull();
    claim.mockRestore();
    vi.mocked(getFamilyPricingViewModel).mockResolvedValue({
      ...model, offerVersion: "other", plans: model.plans.map(p => ({ ...p, familyTrial: null, trialHref: null })),
    });
    const pricing = await doc(await Pricing());
    expect(pricing.querySelector('[data-claim-id], [data-testid="plan-trial-cta-pro"]')).toBeNull();
  });
});
