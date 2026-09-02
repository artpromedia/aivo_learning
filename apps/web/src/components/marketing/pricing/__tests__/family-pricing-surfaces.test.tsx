// @vitest-environment jsdom
/**
 * Family-pricing surfaces rendered from the shared view model.
 *
 * Renders the async server compositions to static HTML (resolving nested
 * async components) and asserts the state matrix in DESIGN_SPEC §5:
 *   • homepage families column: per-learner heading, list-price tags on paid
 *     plans only, policy-derived compact ladder (any tier count, open tier
 *     once), CTAs with correct destinations; no ladder for a flat/unavailable
 *     policy; degraded ⇒ copy + Compare CTA only;
 *   • FamilyPricingExperience: plan-intent CTAs, no interval control unless
 *     annual is available, ladder/estimator/examples only when savings are
 *     live, Focus card only when served, degraded panel with safe CTAs;
 *   • no "Family plan", no "Most families choose", no literal percentages
 *     other than the served ones.
 */
import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "../../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
const translator = (ns: string) => {
  const t = (key: string, vals?: Record<string, unknown>) => {
    const raw = lookup(`${ns}.${key}`);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  (t as unknown as { raw: (k: string) => unknown }).raw = (key: string) => {
    const raw = lookup(`${ns}.${key}`);
    if (raw === undefined) throw new Error(`Missing i18n key: ${ns}.${key}`);
    return raw;
  };
  return t;
};
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: (ns: string) => translator(ns) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en", getTranslations: async (ns: string) => translator(ns) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));

import { FamilyCommercialSummary } from "../FamilyCommercialSummary";
import { FamilyPricingExperience } from "../FamilyPricingExperience";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";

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
    return React.cloneElement(el, undefined, children);
  }
  return el;
}
const html = async (node: React.ReactNode) => renderToStaticMarkup(<>{await resolveAsync(node)}</>);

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
  ...over,
});
const PLANS = [plan({ id: "free", name: "AIVO Free", amountCents: 0 }), plan({ id: "pro", name: "AIVO Pro", amountCents: 3999 }), plan({ id: "premium", name: "AIVO Premium", amountCents: 5999 })];
const POLICY = {
  version: "household-graduated.v3",
  tiers: [
    { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
    { paidLearnerPositionFrom: 2, paidLearnerPositionTo: 2, percentageOff: 15 },
    { paidLearnerPositionFrom: 3, paidLearnerPositionTo: 3, percentageOff: 25 },
    { paidLearnerPositionFrom: 4, paidLearnerPositionTo: 4, percentageOff: 35 },
    { paidLearnerPositionFrom: 5, paidLearnerPositionTo: null, percentageOff: 40 },
  ],
};
const base: FamilyPricingViewModel = {
  degraded: false,
  degradedReason: null,
  catalogVersion: "2026-08-15.1",
  plans: PLANS,
  annualAvailable: false,
  policy: POLICY,
  policyState: "active",
  focus: null,
  facts: { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false },
};
const flat: FamilyPricingViewModel = { ...base, policy: { version: "household-flat-list.v1", tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }] }, policyState: "flat" };
const degraded: FamilyPricingViewModel = { ...base, degraded: true, degradedReason: "catalog_mismatch", plans: [], policy: null, policyState: "unavailable" };

describe("homepage families column (FamilyCommercialSummary)", () => {
  it("leads with one plan per learner, tags paid list prices, derives the compact ladder from the served tiers", async () => {
    const out = await html(<FamilyCommercialSummary vm={base} />);
    expect(out).toContain("One plan per learner. More savings as your family grows.");
    expect(out).toContain("$39.99");
    expect(out).toContain("$59.99");
    expect((out.match(/list · \/learner\/mo/g) ?? []).length).toBe(2); // paid plans only
    expect(out).toContain('data-testid="household-savings-compact"');
    expect(out).toContain('data-policy-version="household-graduated.v3"');
    for (const [pos, pct] of [["2nd", 15], ["3rd", 25], ["4th", 35]] as const) {
      expect(out).toContain(`${pos} learner`);
      expect(out).toContain(`save ${pct}%`);
    }
    expect(out).toContain("5th+ learner");
    expect(out).toContain("save 40%");
    expect((out.match(/<li[^>]*>/g) ?? []).length).toBeGreaterThanOrEqual(3 + 5);
    expect(out).toContain("Savings change the price only.");
    expect(out).toContain('href="https://app.aivolearning.com/signup"');
    expect(out).toContain('href="/families/pricing"');
    expect(out).toContain("Compare family plans");
    expect(out).toContain("14-day free trial");
    expect(out).not.toMatch(/Most families choose|Family plan/);
  });

  it("supports a different tier count without assuming five cells", async () => {
    const three = { ...base, policy: { version: "x.v9", tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: 2, percentageOff: 0 }, { paidLearnerPositionFrom: 3, paidLearnerPositionTo: null, percentageOff: 10 }] } };
    const out = await html(<FamilyCommercialSummary vm={three} />);
    expect(out).toContain("1st learner");
    expect(out).toContain("2nd learner");
    expect(out).toContain("3rd+ learner");
    expect(out).toContain("save 10%");
    expect(out).not.toContain("4th");
  });

  it("flat or unavailable policy → no ladder, generic support line, no gap", async () => {
    for (const vm of [flat, { ...base, policy: null, policyState: "unavailable" as const }]) {
      const out = await html(<FamilyCommercialSummary vm={vm} />);
      expect(out).not.toContain("household-savings-compact");
      expect(out).not.toMatch(/save \d+%/);
      expect(out).toContain("Every learner keeps their own subscription");
      // No served discount → the heading may not promise savings either.
      expect(out).toContain("One plan per learner. Add as many learners as you like.");
      expect(out).not.toContain("More savings as your family grows");
      expect(out).toContain("$39.99");
    }
  });

  it("degraded → explanatory copy + Compare CTA, no figures", async () => {
    const out = await html(<FamilyCommercialSummary vm={degraded} />);
    expect(out).toContain("Plan details are loading");
    expect(out).toContain('href="/families/pricing"');
    expect(out).not.toMatch(/\$\d/);
    expect(out).not.toContain("signup");
  });
});

describe("FamilyPricingExperience (shared by /pricing and /families/pricing)", () => {
  it("full state: plan-intent CTAs, no annual control, ladder + estimator + examples, catalog + policy versions", async () => {
    const out = await html(<FamilyPricingExperience vm={base} retryHref="/families/pricing" />);
    for (const id of ["free", "pro", "premium"]) expect(out).toContain(`href="https://app.aivolearning.com/signup?plan=${id}"`);
    expect(out).toContain("Try AIVO Pro free for 14 days");
    expect(out).toContain("Start on AIVO Free");
    expect(out).toContain("No card required.");
    expect(out).toContain("List price — household savings apply automatically");
    expect(out).not.toContain('aria-label="Billing interval"');
    expect(out).toContain("Annual pricing appears when annual checkout is available");
    expect(out).toContain('data-testid="household-savings"');
    expect(out).toContain('data-testid="household-estimator"');
    expect(out).toContain('data-testid="mixed-plan-examples"');
    expect(out).toContain("Two learners on AIVO Pro");
    expect(out).toContain("AIVO Pro + AIVO Premium");
    // mixed example: 3999 + (5999 − 900) = 9098 → $90.98, saves $9.00
    expect(out).toContain("$90.98");
    expect(out).toContain("saves $9.00");
    expect(out).toContain("2026-08-15.1");
    expect(out).toContain("household-graduated.v3");
    expect(out).not.toContain('data-testid="focus-addon"');
    expect(out).not.toMatch(/Family plan|Most popular|sibling/i);
  });

  it("annual available → real pressed-button selector on the cards and the estimator", async () => {
    const annual = { ...base, annualAvailable: true, plans: PLANS.map((p) => (p.amountCents > 0 ? { ...p, annualAmountCents: p.amountCents * 10, annualDisplayPrice: `$${((p.amountCents * 10) / 100).toFixed(2)}` } : p)) };
    const out = await html(<FamilyPricingExperience vm={annual} retryHref="/families/pricing" />);
    expect((out.match(/aria-label="Billing interval"/g) ?? []).length).toBe(2);
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain("Annual billing includes 2 months free");
    expect(out).not.toContain("Annual pricing appears when annual checkout is available");
  });

  it("flat policy → cards only; no ladder, estimator or examples; list-price tag hidden", async () => {
    const out = await html(<FamilyPricingExperience vm={flat} retryHref="/families/pricing" />);
    expect(out).toContain('data-testid="family-plan-cards"');
    expect(out).not.toContain('data-testid="household-savings"');
    expect(out).not.toContain('data-testid="mixed-plan-examples"');
    expect(out).not.toContain("household savings apply automatically");
    expect(out).not.toMatch(/save \d+%/);
  });

  it("Focus add-on renders below the cards from the view model, never as a plan card", async () => {
    const withFocus = { ...base, focus: { id: "focus" as const, name: "AIVO Focus", amountCents: 999, displayPrice: "$9.99", catalogVersion: "2026-08-01.1", learnMoreHref: "/focus", ctaHref: "https://app.aivolearning.com/signup" } };
    const out = await html(<FamilyPricingExperience vm={withFocus} retryHref="/families/pricing" />);
    const cards = out.indexOf('data-testid="family-plan-cards"');
    const focus = out.indexOf('data-testid="focus-addon"');
    expect(focus).toBeGreaterThan(cards);
    expect(out).toContain("$9.99");
    expect((out.match(/data-plan="/g) ?? []).length).toBe(3);
    expect(out).toContain('href="/focus"');
  });

  it("degraded → explanatory copy with Contact + Try again, no figures", async () => {
    const out = await html(<FamilyPricingExperience vm={degraded} retryHref="/pricing" />);
    expect(out).toContain('data-testid="family-pricing-degraded"');
    expect(out).toContain('data-degraded-reason="catalog_mismatch"');
    expect(out).toContain('href="/contact"');
    expect(out).toContain('href="/pricing"');
    expect(out).toContain("Try again");
    expect(out).not.toMatch(/\$\d|\d+%/);
  });
});
