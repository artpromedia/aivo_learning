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
 *     other than the served ones;
 *   • plan cards: the "what is included" rows carry the VM's subject, minute
 *     and seat figures through ICU (changing the fixture changes the rows),
 *     an unset seat count is explicit, and a degraded VM renders no rows.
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
import { FamilyPlanCards } from "../FamilyPlanCards";
import type { FamilyPricingViewModel, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { planDecision } from "@/lib/marketing/plan-decision";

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
  decision: planDecision(over.id, { annualAmountCents: null, offerVersion: "2026-11-21.1" }),
  ...over,
});
const PLANS = [
  plan({ id: "free", name: "Aivo Free", amountCents: 0 }),
  plan({ id: "pro", name: "Aivo Pro", amountCents: 11900 }),
  plan({ id: "premium", name: "Aivo Premium", amountCents: 14999 }),
];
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
  catalogVersion: "2026-11-21.1",
  offerVersion: "2026-11-21.1",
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
    expect(out).toContain("$119.00");
    expect(out).toContain("$149.99");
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
    expect(out).not.toMatch(/trial|-day/i);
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
      expect(out).toContain("One plan per learner. Add as many learners as you like.");
      expect(out).not.toContain("More savings as your family grows");
      expect(out).toContain("$119.00");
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
  it("full state: plan-intent CTAs, $30.99 diff banner, cost comparison table, ladder + estimator + examples, catalog + policy versions", async () => {
    const out = await html(<FamilyPricingExperience vm={base} retryHref="/families/pricing" />);
    for (const id of ["free", "pro", "premium"]) expect(out).toContain(`href="https://app.aivolearning.com/signup?plan=${id}"`);
    expect(out).toContain('data-testid="pro-premium-diff-banner"');
    expect(out).toContain("$30.99");
    expect(out).toContain('data-testid="support-cost-comparison"');
    expect(out).toContain("$76.30–$130.80/month");
    expect(out).toContain("$152.60–$261.60/month");
    expect(out).toContain('href="/testimonials"');
    expect(out).not.toMatch(/trial|-day/i);
    expect(out).toContain("Start on Aivo Free");
    expect(out).toContain("List price — household savings apply automatically");
    expect(out).not.toContain('aria-label="Billing interval"');
    expect(out).toContain("Annual pricing appears when annual checkout is available");
    expect(out).toContain('data-testid="household-savings"');
    expect(out).toContain('data-testid="household-estimator"');
    expect(out).toContain('data-testid="mixed-plan-examples"');
    expect(out).toContain("Two learners on Aivo Pro");
    expect(out).toContain("Aivo Pro + Aivo Premium");
    // mixed example: 11900 + round(14999 * 0.85) = 11900 + 12749 = 24649 → $246.49, saves $22.50
    expect(out).toContain("$246.49");
    expect(out).toContain("saves $22.50");
    expect(out).toContain("2026-11-21.1");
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

  it("flat policy → cards + cost comparison; no ladder, estimator or examples; list-price tag hidden", async () => {
    const out = await html(<FamilyPricingExperience vm={flat} retryHref="/families/pricing" />);
    expect(out).toContain('data-testid="family-plan-cards"');
    expect(out).toContain('data-testid="support-cost-comparison"');
    expect(out).not.toContain('data-testid="household-savings"');
    expect(out).not.toContain('data-testid="mixed-plan-examples"');
    expect(out).not.toContain("household savings apply automatically");
    expect(out).not.toMatch(/save \d+%/);
  });

  it("Focus add-on renders below the cards from the view model, never as a plan card", async () => {
    const withFocus = { ...base, focus: { id: "focus" as const, name: "Aivo Focus", amountCents: 999, displayPrice: "$9.99", catalogVersion: "2026-08-01.1", learnMoreHref: "/focus", ctaHref: "https://app.aivolearning.com/signup" } };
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

describe("FamilyPlanCards — VM-derived inclusion rows", () => {
  const rowsOf = (out: string, id: string) => {
    const start = out.indexOf(`data-testid="plan-feature-rows-${id}"`);
    expect(start, `no inclusion rows for ${id}`).toBeGreaterThan(-1);
    return out.slice(start, out.indexOf("</ul>", start));
  };
  const firstPoint = (id: string) =>
    (lookup(`marketing.familyPricing.plans.${id}.points`) as string[])[0].replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[c] as string);

  it("renders homework, IEP reports, subjects, weekly time and care-team rows from the fixture's figures, above the qualitative points", async () => {
    const out = await html(<FamilyPricingExperience vm={base} retryHref="/families/pricing" />);
    expect(out).toContain("What&#x27;s included");
    const free = rowsOf(out, "free");
    expect(free).toContain("Homework Helper is currently unavailable");
    expect(free).toContain("Parent IEP progress reports included on paid plans");
    expect(free).toContain("3 core subjects");
    expect(free).toContain("60 minutes of instruction a week");
    expect(free).toContain("2 parent accounts — no additional care-team seats");
    const pro = rowsOf(out, "pro");
    expect(pro).toContain("Homework Helper is limited to eligible accounts");
    expect(pro).toContain("Monthly parent IEP progress report &amp; recommendations");
    expect(pro).toContain("3 core subjects + 2 more you choose");
    expect(pro).toContain("Unlimited instruction time");
    expect(pro).toContain("2 parent accounts + 1 additional caregiver");
    const premium = rowsOf(out, "premium");
    expect(premium).toContain("Homework Helper is limited to eligible accounts");
    expect(premium).toContain("Weekly parent IEP progress report &amp; recommendations");
    expect(premium).toContain("Every subject, all 14 tutors");
    expect(premium).toContain("Unlimited instruction time");
    expect(premium).toContain("2 parent accounts + 3 caregivers + 1 therapist + 1 optional teacher");
    expect(premium).not.toContain("more you choose");
    for (const id of ["free", "pro", "premium"]) {
      const card = out.slice(out.indexOf(`data-plan="${id}"`));
      expect(card.indexOf(`plan-feature-rows-${id}`)).toBeLessThan(card.indexOf(firstPoint(id)));
      expect(card.indexOf(`plan-feature-rows-${id}`)).toBeLessThan(card.indexOf(`data-testid="plan-cta-${id}"`));
    }
    expect((out.match(/data-feature-row="/g) ?? []).length).toBe(30);
    expect((out.match(/<details/g) ?? []).length).toBe(3);
  });

  it("figures are bound from the view model, never typed: changing the fixture changes the rows", async () => {
    const vm: FamilyPricingViewModel = {
      ...base,
      plans: PLANS.map((p) =>
        p.id === "free"
          ? {
              ...p,
              decision: {
                ...p.decision,
                subjects: { ...p.decision.subjects, included: 3 },
                instruction: { kind: "weekly_cap" as const, minutesPerWeek: 45, pooledAcrossSubjects: true },
                collaboration: { parent: 1, caregiver: 0, therapist: 0, teacher: 0 },
              },
            }
          : p.id === "pro"
            ? { ...p, decision: { ...p.decision, subjects: { ...p.decision.subjects, chooseUpTo: 5 } } }
            : { ...p, decision: { ...p.decision, tutors: { ...p.decision.tutors, catalogTotal: 16 } } },
      ),
      facts: { ...base.facts, totalTutors: 16 },
    };
    const out = await html(<FamilyPricingExperience vm={vm} retryHref="/families/pricing" />);
    const free = rowsOf(out, "free");
    expect(free).toContain("3 core subjects");
    expect(free).toContain("45 minutes of instruction a week");
    expect(free).toContain("Primary parent account only — no additional care-team seats");
    expect(free).not.toMatch(/60|seat each|Care-team seats:/);
    expect(rowsOf(out, "pro")).toContain("3 core subjects + 5 more you choose");
    expect(rowsOf(out, "premium")).toContain("Every subject, all 16 tutors");
    expect(out).not.toContain("all 14 tutors");
    // The copy itself carries no figure in any row label.
    expect(JSON.stringify(lookup("marketing.familyPricing.featureRows"))).not.toMatch(/\d/);
  });

  it("uses each plan's decision rather than conflicting cross-plan facts", async () => {
    const out = await html(<FamilyPlanCards plans={PLANS} annualAvailable={false} discountLive={false} facts={{ ...base.facts, totalTutors: 15 }} />);
    expect(rowsOf(out, "premium")).toContain("Every subject, all 14 tutors");
  });

  it("an unset invitable seat count is shown as unspecified instead of guessed", async () => {
    const plans = PLANS.map((p) =>
      p.id === "pro"
        ? { ...p, decision: { ...p.decision, collaboration: { parent: 1, caregiver: null, therapist: 1, teacher: 1 } } }
        : p,
    );
    const out = await html(<FamilyPlanCards plans={plans} annualAvailable={false} discountLive={false} />);
    const pro = rowsOf(out, "pro");
    expect(pro).toContain('data-feature-row="homework"');
    expect(pro).toContain('data-feature-row="iepReports"');
    expect(pro).toContain('data-feature-row="subjects"');
    expect(pro).toContain('data-feature-row="weeklyTime"');
    expect(pro).toContain('data-feature-row="careTeam"');
    expect(pro).toContain("Not specified by the plan");
    expect(rowsOf(out, "premium")).toContain('data-feature-row="careTeam"');
    expect((out.match(/data-feature-row="/g) ?? []).length).toBe(30);
  });

  it("keeps every card element around the rows: CTAs, list-price tag and the interval control", async () => {
    const annual = { ...base, annualAvailable: true, plans: PLANS.map((p) => (p.amountCents > 0 ? { ...p, annualAmountCents: p.amountCents * 10, annualDisplayPrice: `$${((p.amountCents * 10) / 100).toFixed(2)}` } : p)) };
    const out = await html(<FamilyPricingExperience vm={annual} retryHref="/families/pricing" />);
    expect(out).toContain('data-testid="family-plan-cards"');
    expect(out).toContain('aria-label="Billing interval"');
    for (const id of ["free", "pro", "premium"]) {
      expect(out).toContain(`data-testid="plan-cta-${id}"`);
      expect(out).toContain(`href="https://app.aivolearning.com/signup?plan=${id}"`);
    }
    expect(out).not.toMatch(/trial|-day/i);
    expect(out).toContain("List price — household savings apply automatically");
    expect((out.match(/data-feature-row="/g) ?? []).length).toBe(30);
  });

  it("degraded → no inclusion rows and no figures", async () => {
    const out = await html(<FamilyPricingExperience vm={degraded} retryHref="/pricing" />);
    expect(out).not.toContain("plan-feature-rows-");
    expect(out).not.toContain("data-feature-row");
    expect(out).not.toMatch(/\d+ (core subjects|minutes|care-team seats|tutors)/);
  });
});
