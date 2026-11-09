import { describe, it, expect } from "vitest";
import {
  computeHouseholdEstimate,
  discountCentsHalfUp,
  formatCents,
  ordinal,
  ordinalFor,
  percentForPosition,
  type EstimatorPlanOption,
  type HouseholdDiscountTier,
} from "./householdEstimator";

/**
 * Household estimator math — driven entirely by SERVED configuration shapes
 * (the tiers/plans below mirror what GET /api/billing/plans returns; the
 * component embeds none of these numbers). Pinned to the design-handoff
 * fixtures, including the Rivera household ($183.95 total, $56.00 savings).
 */

const TIERS: HouseholdDiscountTier[] = [
  { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
  { paidLearnerPositionFrom: 2, paidLearnerPositionTo: 2, percentageOff: 15 },
  { paidLearnerPositionFrom: 3, paidLearnerPositionTo: 3, percentageOff: 25 },
  { paidLearnerPositionFrom: 4, paidLearnerPositionTo: 4, percentageOff: 35 },
  { paidLearnerPositionFrom: 5, paidLearnerPositionTo: null, percentageOff: 40 },
];

const PLANS: EstimatorPlanOption[] = [
  { id: "pro", name: "Pro", amountCents: 3999, annualAmountCents: 39990 },
  { id: "premium", name: "Premium", amountCents: 5999, annualAmountCents: 59990 },
];

describe("percentForPosition", () => {
  it("maps positions through the served ladder, open-ended at the last tier", () => {
    expect([1, 2, 3, 4, 5, 6, 12].map((p) => percentForPosition(p, TIERS))).toEqual([
      0, 15, 25, 35, 40, 40, 40,
    ]);
  });
  it("returns 0 when no tier covers the position (never an invented discount)", () => {
    expect(percentForPosition(3, TIERS.slice(0, 2))).toBe(0);
  });
});

describe("discountCentsHalfUp", () => {
  it("rounds half-up on cents exactly like the server", () => {
    expect(discountCentsHalfUp(5999, 15)).toBe(900); // 899.85 → 900
    expect(discountCentsHalfUp(3999, 35)).toBe(1400); // 1399.65 → 1400
    expect(discountCentsHalfUp(39990, 15)).toBe(5999); // 5998.5 → 5999 (half-up)
    expect(discountCentsHalfUp(59990, 40)).toBe(23996);
    expect(discountCentsHalfUp(110, 15)).toBe(17); // 16.5 → 17
  });
});

describe("computeHouseholdEstimate", () => {
  it("prices the Rivera household: mixed plans, each discount on that learner's own list", () => {
    const est = computeHouseholdEstimate(
      [
        { planId: "pro" }, // Maya 1st
        { planId: "premium" }, // Leo 2nd
        { planId: "pro" }, // Zoe 3rd
        { planId: "premium" }, // Sam 4th
        { planId: "pro" }, // Ivy 5th
      ],
      "monthly",
      PLANS,
      TIERS,
    );
    expect(est.rows.map((r) => [r.paidLearnerPosition, r.percentOff, r.netAmountCents])).toEqual([
      [1, 0, 3999],
      [2, 15, 5099],
      [3, 25, 2999],
      [4, 35, 3899],
      [5, 40, 2399],
    ]);
    expect(est.totalCents).toBe(18395);
    expect(est.savingsCents).toBe(5600);
    // Invoice invariant: total = Σ nets.
    expect(est.totalCents).toBe(est.rows.reduce((s, r) => s + r.netAmountCents, 0));
  });

  it("annual uses the served annual list with the same percentages", () => {
    const est = computeHouseholdEstimate(
      [{ planId: "pro" }, { planId: "pro" }],
      "annual",
      PLANS,
      TIERS,
    );
    expect(est.rows[1]).toMatchObject({
      paidLearnerPosition: 2,
      percentOff: 15,
      listAmountCents: 39990,
      discountAmountCents: 5999,
      netAmountCents: 33991,
    });
  });

  it("skips unknown plan ids without shifting positions of known rows", () => {
    const est = computeHouseholdEstimate(
      [{ planId: "pro" }, { planId: "mystery" }, { planId: "pro" }],
      "monthly",
      PLANS,
      TIERS,
    );
    expect(est.rows.map((r) => r.paidLearnerPosition)).toEqual([1, 2]);
    expect(est.rows[1].percentOff).toBe(15);
  });
});

describe("formatting", () => {
  it("money always renders with two decimals", () => {
    expect(formatCents(2399)).toBe("$23.99");
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(18395)).toBe("$183.95");
  });
  it("ordinals handle teens and the 21st+ endings", () => {
    expect([1, 2, 3, 4, 5, 11, 12, 13, 21, 22, 23].map((n) => ordinal(n))).toEqual([
      "1st", "2nd", "3rd", "4th", "5th", "11th", "12th", "13th", "21st", "22nd", "23rd",
    ]);
  });
  it("a non-string in the locale slot collapses to the numeral instead of crashing", () => {
    // Untyped callers must never throw on a malformed locale.
    expect((ordinalFor as unknown as (l: unknown, n: number) => string)(1, 2)).toBe("2");
  });
  it("position badges render in the interface language, composing with the ladder '+'", () => {
    // The templates place {position} as a badge; every form must also read
    // with a trailing "+" for the open-ended tier ("5th+", "5.º+", "5人目+").
    expect(ordinalFor("es", 2)).toBe("2.º");
    expect(ordinalFor("pt", 2)).toBe("2º");
    expect(ordinalFor("de", 2)).toBe("2.");
    expect(ordinalFor("fr", 1)).toBe("1er");
    expect(ordinalFor("fr", 2)).toBe("2e");
    expect(ordinalFor("zh", 2)).toBe("第2位");
    expect(ordinalFor("ja", 2)).toBe("2人目");
    expect(ordinalFor("ko", 2)).toBe("2번째");
    expect(ordinalFor("ar", 2)).toBe("الثاني");
    expect(ordinalFor("hi", 2)).toBe("दूसरा");
    // Regional variants resolve by language ("pt-BR" → pt); positions past
    // the written-out tables fall back to an ordinal-reading numeral form.
    expect(ordinalFor("pt-BR", 5)).toBe("5º");
    expect(ordinalFor("ar", 11)).toBe("رقم 11");
    expect(ordinalFor("hi", 7)).toBe("7वाँ");
    // An unknown locale renders the bare numeral rather than crashing or
    // forcing English morphology onto an unsupported language.
    expect(ordinalFor("xx", 3)).toBe("3");
  });
});
