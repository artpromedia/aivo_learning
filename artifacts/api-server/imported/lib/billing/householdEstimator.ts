/**
 * Household estimator math — PREVIEW ONLY.
 *
 * Every number here derives from SERVED billing configuration
 * (`GET /api/billing/plans` → plan `amountCents`/`annualAmountCents` and
 * `householdDiscountPolicy.tiers`); no plan price, annual rule, or discount
 * percentage is ever embedded in the frontend. The math mirrors the server's
 * round-half-up-on-cents rule so the marketing estimator matches the signed
 * price previews checkout uses — but real billing positions and prices are
 * ALWAYS server-computed (price-preview + household summary). Never use this
 * module to price an actual charge.
 */

export interface HouseholdDiscountTier {
  paidLearnerPositionFrom: number;
  /** null = open-ended (position N and above). */
  paidLearnerPositionTo: number | null;
  percentageOff: number;
}

export interface HouseholdDiscountPolicyConfig {
  version: string;
  tiers: HouseholdDiscountTier[];
}

export interface EstimatorPlanOption {
  id: string;
  name: string;
  /** Monthly per-learner list, from the served catalog. */
  amountCents: number;
  /** Annual per-learner list, from the served catalog. */
  annualAmountCents: number | null;
}

export type EstimatorInterval = "monthly" | "annual";

export interface EstimatorRowInput {
  planId: string;
}

export interface EstimatorRowResult {
  planId: string;
  paidLearnerPosition: number;
  percentOff: number;
  listAmountCents: number;
  discountAmountCents: number;
  netAmountCents: number;
}

export interface EstimatorResult {
  rows: EstimatorRowResult[];
  totalCents: number;
  savingsCents: number;
}

/** Percentage off for a 1-based position under the served tiers. */
export function percentForPosition(position: number, tiers: readonly HouseholdDiscountTier[]): number {
  for (const tier of tiers) {
    if (
      position >= tier.paidLearnerPositionFrom &&
      (tier.paidLearnerPositionTo == null || position <= tier.paidLearnerPositionTo)
    ) {
      return tier.percentageOff;
    }
  }
  return 0;
}

/** Integer round-half-up on cents — the same rule the server prices with. */
export function discountCentsHalfUp(listAmountCents: number, percentOff: number): number {
  return Math.floor((listAmountCents * percentOff + 50) / 100);
}

export function listCentsForInterval(plan: EstimatorPlanOption, interval: EstimatorInterval): number {
  if (interval === "annual" && plan.annualAmountCents != null) return plan.annualAmountCents;
  return plan.amountCents;
}

/**
 * Price a whole hypothetical household: row order IS position order (the
 * estimator adds learners one at a time, mirroring paid-activation order).
 * Each learner's discount applies to their OWN plan's list price.
 */
export function computeHouseholdEstimate(
  rows: readonly EstimatorRowInput[],
  interval: EstimatorInterval,
  plans: readonly EstimatorPlanOption[],
  tiers: readonly HouseholdDiscountTier[],
): EstimatorResult {
  const byId = new Map(plans.map((p) => [p.id, p]));
  const out: EstimatorRowResult[] = [];
  let totalCents = 0;
  let savingsCents = 0;
  rows.forEach((row, i) => {
    const plan = byId.get(row.planId);
    if (!plan) return;
    const paidLearnerPosition = out.length + 1;
    const listAmountCents = listCentsForInterval(plan, interval);
    const percentOff = percentForPosition(paidLearnerPosition, tiers);
    const discountAmountCents = discountCentsHalfUp(listAmountCents, percentOff);
    const netAmountCents = listAmountCents - discountAmountCents;
    totalCents += netAmountCents;
    savingsCents += discountAmountCents;
    out.push({
      planId: plan.id,
      paidLearnerPosition,
      percentOff,
      listAmountCents,
      discountAmountCents,
      netAmountCents,
    });
    void i;
  });
  return { rows: out, totalCents, savingsCents };
}

/** Money renders with 2 decimals always (e.g. 2399 → "$23.99"). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

// Written-out ordinals where the numeral+suffix pattern doesn't exist.
// Positions past the table fall back to a numeral form that still reads as
// an ordinal badge; household positions are single digits in practice.
const AR_ORDINALS: Record<number, string> = {
  1: "الأول", 2: "الثاني", 3: "الثالث", 4: "الرابع", 5: "الخامس",
  6: "السادس", 7: "السابع", 8: "الثامن", 9: "التاسع", 10: "العاشر",
};
const HI_ORDINALS: Record<number, string> = {
  1: "पहला", 2: "दूसरा", 3: "तीसरा", 4: "चौथा", 5: "पाँचवाँ", 6: "छठा",
};

/**
 * Locale-aware ordinal for paid-learner positions: en 2 → "2nd", es → "2.º",
 * fr → "2e", de → "2.", pt → "2º", zh → "第2位", ja → "2人目", ko → "2번째",
 * ar/hi → written-out forms. The open-ended ladder tier appends "+" at the
 * call site, so every form must read with a trailing "+" ("5th+", "5.º+").
 * Unknown locales fall back to the bare number.
 */
export function ordinalFor(locale: string, n: number): string {
  const lang = String(locale).toLowerCase().split(/[-_]/)[0];
  switch (lang) {
    case "en":
      return ordinal(n);
    case "es":
      return `${n}.\u00BA`;
    case "pt":
      return `${n}\u00BA`;
    case "fr":
      return n === 1 ? `${n}er` : `${n}e`;
    case "de":
      return `${n}.`;
    case "zh":
      return `\u7B2C${n}\u4F4D`;
    case "ja":
      return `${n}\u4EBA\u76EE`;
    case "ko":
      return `${n}\uBC88\uC9F8`;
    case "ar":
      return AR_ORDINALS[n] ?? `\u0631\u0642\u0645 ${n}`;
    case "hi":
      return HI_ORDINALS[n] ?? `${n}\u0935\u093E\u0901`;
    default:
      return String(n);
  }
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
