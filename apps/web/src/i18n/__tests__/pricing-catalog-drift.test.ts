import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ADDON_CATALOG, PLAN_CATALOG } from "@aivo/billing-entitlements";
import { locales, defaultLocale } from "../config";

/**
 * Commercial-copy drift gate for the public pricing surfaces.
 *
 * The homepage families column, /families/pricing and /pricing render every
 * price, percentage, trial length, seat count and store URL from the shared
 * FamilyPricingViewModel (canonical PLAN_CATALOG + the served household
 * policy + the verified store resolver). The message catalogs therefore must
 * carry NONE of those figures — in any locale — and must expose the same ICU
 * parameters so the figures are bound at render time. This gate fails loudly
 * on:
 *
 *   - a literal price, trial length, or ladder percentage in the scoped
 *     namespaces of any locale;
 *   - a retired key coming back (price-bearing tier/add-on cards, the
 *     presumptive "most chosen" badge, the sibling-offer card);
 *   - "Family plan" / "sibling discount" wording on customer surfaces;
 *   - ICU parameter drift between a locale and English;
 *   - a locale missing the shared family-pricing copy (English fallback on a
 *     commercial surface is not acceptable).
 */

const dir = path.join(process.cwd(), "messages");
type Messages = Record<string, unknown>;
const read = (loc: string): Messages => JSON.parse(fs.readFileSync(path.join(dir, `${loc}.json`), "utf8")) as Messages;
const get = (o: unknown, p: string): unknown =>
  p.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), o);

/** Flatten a subtree into [dotPath, string] pairs. */
function strings(o: unknown, prefix: string): [string, string][] {
  if (typeof o === "string") return [[prefix, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => strings(v, `${prefix}.${i}`));
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => strings(v, `${prefix}.${k}`));
  return [];
}

const SCOPED = [
  "marketing.pricing",
  "marketing.familyPricing",
  "marketing.home.paths.families",
  "marketing.gtm.familyPricing",
  "marketing.appDownload",
  "auth.appPrompt",
  // The campaign landing page (/start) states Free vs paid: every figure on
  // it is bound from the family-pricing view model, never typed into copy.
  "marketing.start",
  // The product tour is a labeled synthetic walkthrough: it states what the
  // product does, never a price, a trial length or a percentage.
  "marketing.gtm.tour",
];

const proCents = PLAN_CATALOG.pro.amountCents!;
const premiumCents = PLAN_CATALOG.premium.amountCents!;
const focusCents = ADDON_CATALOG.focus.amountCents;
const dollars = (c: number) => (c / 100).toFixed(2);
/** Literal prices, ladder percentages and the trial length — as digits in any script. */
const FORBIDDEN = new RegExp(
  [
    String.raw`\$\s?\d`,
    String.raw`\d\s?\$`,
    String.raw`(?<![\d{\w])(${dollars(proCents).replace(".", "[.,]")}|${dollars(premiumCents).replace(".", "[.,]")}|${dollars(focusCents).replace(".", "[.,]")})(?![\d}\w])`,
    String.raw`(?<![\d{\w])(${PLAN_CATALOG.pro.trialDays}|30)(?![\d}\w])`,
    String.raw`\d\s?%`,
  ].join("|"),
);

const ICU = /\{(\w+)\}/g;
const icuTokens = (s: string) => [...s.matchAll(ICU)].map((m) => m[1]).sort();

const en = read(defaultLocale);

describe("public pricing copy carries no commercial figures (every locale)", () => {
  for (const loc of locales) {
    it(`${loc}: scoped namespaces are figure-free`, () => {
      const m = read(loc);
      const offenders = SCOPED.flatMap((ns) => strings(get(m, ns), ns)).filter(([, v]) => FORBIDDEN.test(v));
      expect(offenders, offenders.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
    });

    it(`${loc}: retired price-bearing / presumptive / sibling keys are absent`, () => {
      const m = read(loc);
      for (const k of [
        "marketing.pricing.tiers",
        "marketing.pricing.addon",
        "marketing.pricing.popular",
        "marketing.home.paths.families.mostChosen",
        "marketing.gtm.familyPricing.mostChosen",
        "marketing.gtm.familyPricing.sibling",
      ]) {
        expect(get(m, k), `${loc} still carries ${k}`).toBeUndefined();
      }
    });
  }

  it("en customer surfaces never say 'Family plan' or 'sibling discount'", () => {
    const all = strings(get(en, "marketing"), "marketing").concat(strings(get(en, "auth"), "auth"), strings(get(en, "learner"), "learner"));
    // "Family plan" as a product (singular) is retired; "family plans" (plural, i.e. the
    // per-learner plans a family chooses between) is legitimate copy.
    const bad = all.filter(([, v]) => /\bfamily plan\b|\bfamily subscription\b|\bsibling (discount|offer)s?\b/i.test(v));
    expect(bad, bad.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
  });
});

describe("shared family-pricing copy is complete and ICU-consistent in every locale", () => {
  const REQUIRED = [
    "marketing.home.paths.families.heading",
    "marketing.home.paths.families.headingNoDiscount",
    "marketing.home.paths.families.support",
    "marketing.home.paths.families.supportNoDiscount",
    "marketing.home.paths.families.listPriceTag",
    "marketing.home.paths.families.ladderTitle",
    "marketing.home.paths.families.ctaCompare",
    "marketing.familyPricing.perLearnerNote",
    "marketing.familyPricing.listNote",
    "marketing.familyPricing.perUnitMonth",
    "marketing.familyPricing.perUnitYear",
    "marketing.familyPricing.annualPending",
    "marketing.familyPricing.degraded",
    "marketing.familyPricing.degradedCta",
    "marketing.familyPricing.degradedRetry",
    "marketing.familyPricing.catalogNote",
    "marketing.familyPricing.tryFree",
    "marketing.familyPricing.startOn",
    "marketing.familyPricing.cardRequired",
    "marketing.familyPricing.noCardRequired",
    "marketing.familyPricing.plans.free.for",
    "marketing.familyPricing.plans.pro.for",
    "marketing.familyPricing.plans.premium.for",
    // "What is included" rows on the plan cards — figures arrive as ICU values
    // (count/selectable/tutors/minutes/seats) from the view model, never as copy.
    "marketing.familyPricing.featureRows.heading",
    "marketing.familyPricing.featureRows.subjectsCore",
    "marketing.familyPricing.featureRows.subjectsPlus",
    "marketing.familyPricing.featureRows.subjectsAll",
    "marketing.familyPricing.featureRows.weeklyMinutes",
    "marketing.familyPricing.featureRows.weeklyUnlimited",
    "marketing.familyPricing.featureRows.seatsNone",
    "marketing.familyPricing.featureRows.seatsEach",
    "marketing.familyPricing.featureRows.seatsPerRole",
    "marketing.familyPricing.focus.eyebrow",
    "marketing.familyPricing.focus.cta",
    "marketing.familyPricing.enterprise.for",
    "marketing.familyPricing.enterprise.priceLabel",
    "marketing.familyPricing.enterprise.cta",
    "marketing.pricing.household.examplesTitle",
    "marketing.pricing.household.exampleTwoPro",
    "marketing.pricing.household.exampleMixed",
    "marketing.pricing.household.familyTotal",
    "marketing.pricing.household.saves",
    "marketing.pricing.household.annualRule",
    "marketing.pricing.household.intervalAria",
    "marketing.pricing.household.positionRow",
    "marketing.pricing.household.save",
    "marketing.pricing.household.fullPrice",
    "marketing.pricing.meta.description",
    "marketing.pricing.hero.sub",
    "marketing.pricing.answer.a",
    "marketing.pricing.disclaimer",
    "marketing.pricing.finalCta.body",
    "marketing.appDownload.prompt",
    "marketing.appDownload.appStoreShort",
    "marketing.appDownload.playStoreShort",
    "marketing.appDownload.appStoreAria",
    "marketing.appDownload.playStoreAria",
    "marketing.appDownload.footerHeading",
    "marketing.appDownload.drawerHeading",
    "auth.appPrompt.title",
    "auth.appPrompt.subtitle",
  ];
  const ARRAYS = [
    ["marketing.familyPricing.plans.free.points", 4],
    ["marketing.familyPricing.plans.pro.points", 4],
    ["marketing.familyPricing.plans.premium.points", 4],
    ["marketing.familyPricing.focus.statements", 8],
    ["marketing.familyPricing.enterprise.features", 5],
    ["marketing.pricing.answer.facts", 5],
  ] as const;

  for (const loc of locales) {
    it(`${loc}: every required key exists and is a non-empty translation`, () => {
      const m = read(loc);
      for (const k of REQUIRED) {
        const v = get(m, k);
        expect(typeof v === "string" && v.trim().length > 0, `${loc}: ${k} missing or empty`).toBe(true);
        if (loc !== defaultLocale) {
          // A non-English catalog must not fall back to English on a commercial surface.
          // (Short store/brand labels like "App Store" are legitimately identical.)
          const enV = get(en, k) as string;
          const brandOnly = /^(App Store|Google Play|\{planA\} \+ \{planB\})$/.test(enV);
          if (!brandOnly) expect(v, `${loc}: ${k} is identical to English`).not.toBe(enV);
        }
      }
      for (const [k, len] of ARRAYS) {
        const v = get(m, k);
        expect(Array.isArray(v) && v.length === len, `${loc}: ${k} must be an array of ${len}`).toBe(true);
      }
    });

    if (loc !== defaultLocale) {
      it(`${loc}: ICU parameters match English on every scoped string`, () => {
        const m = read(loc);
        const enStrings = new Map(SCOPED.flatMap((ns) => strings(get(en, ns), ns)));
        for (const [k, v] of SCOPED.flatMap((ns) => strings(get(m, ns), ns))) {
          const src = enStrings.get(k);
          expect(src, `${loc}: orphan key ${k}`).toBeDefined();
          expect(icuTokens(v), `${loc}: ICU drift at ${k}`).toEqual(icuTokens(src!));
        }
      });
    }
  }
});

describe("catalog facts the copy is bound to still hold", () => {
  it("Free/Pro/Premium are the family plans; enterprise is contract-priced", () => {
    expect(PLAN_CATALOG.free.amountCents).toBe(0);
    expect(PLAN_CATALOG.pro.pricingModel).toBe("per_learner");
    expect(PLAN_CATALOG.premium.pricingModel).toBe("per_learner");
    expect(PLAN_CATALOG.enterprise.amountCents).toBeNull();
  });

  it("Free grants only the primary parent seat — the card copy must not promise care-team invitations (M02)", () => {
    const c = PLAN_CATALOG.free.collaborationLimits;
    expect(c.parent).toBe(1);
    expect((c.caregiver ?? 0) + (c.therapist ?? 0) + (c.teacher ?? 0)).toBe(0);
    // The Free plan card renders `familyPricing.plans.free.points`; with zero
    // additional care-team seats it must not claim "team invitations". Guard
    // the specific false claim the audit (S15) flagged so it cannot return.
    const freePoints = strings(get(en, "marketing.familyPricing.plans.free.points"), "p").map(([, v]) => v.toLowerCase());
    const promisesTeamSeats = freePoints.some((p) => /team invitation|invite (your )?(care ?team|caregivers|teachers|therapists)/.test(p) && !/paid plan/.test(p));
    expect(promisesTeamSeats, "Free copy promises care-team seats the catalog denies").toBe(false);
  });

  it("the trial the copy binds to is catalog-owned (days + no-card policy)", () => {
    expect(PLAN_CATALOG.pro.trialDays).toBe(PLAN_CATALOG.premium.trialDays);
    expect(PLAN_CATALOG.pro.requiresPaymentMethodForTrial).toBe(PLAN_CATALOG.premium.requiresPaymentMethodForTrial);
    expect(PLAN_CATALOG.free.trialDays).toBe(0);
  });

  it("AIVO Focus stays an add-on (never a plan), self-serve, no trial", () => {
    expect(ADDON_CATALOG.focus.pricingModel).toBe("per_learner");
    expect(ADDON_CATALOG.focus.trialDays).toBe(0);
    expect(ADDON_CATALOG.focus.doesNotModifyContentEntitlements).toBe(true);
    expect([...ADDON_CATALOG.focus.eligibleBasePlans]).toEqual(["free", "pro", "premium"]);
  });
});
