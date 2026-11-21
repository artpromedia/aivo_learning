/**
 * Household additional-learner discount policy (`household-graduated.v3`) —
 * ladder percentages by paid position, round-half-up money math against the
 * design-handoff fixtures, eligibility exclusions, activation-time ranking,
 * mixed-plan allocations, and the invoice-total invariant (household total =
 * Σ learner net prices). Pure catalog/config tests: no DB, no provider.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeHouseholdAllocations,
  computeHouseholdDiscount,
  countsTowardHouseholdPosition,
  getActiveHouseholdDiscountPolicy,
  getHouseholdDiscountPolicy,
  householdDiscountAmountCents,
  householdDiscountPercentForPosition,
  householdTotalCents,
  HOUSEHOLD_DISCOUNT_POLICY_VERSION,
  listAmountCentsForPlan,
  PLAN_CATALOG,
  rankPaidLearnerPositions,
} from "../src/index.js";

const policy = getActiveHouseholdDiscountPolicy(new Date("2026-10-01T00:00:00Z"));

// ── the versioned ladder ────────────────────────────────────────────────────

test("policy is versioned configuration: household-graduated.v3, active, resolvable by version", () => {
  assert.equal(HOUSEHOLD_DISCOUNT_POLICY_VERSION, "household-graduated.v3");
  assert.equal(policy.version, "household-graduated.v3");
  assert.equal(policy.status, "active");
  assert.equal(getHouseholdDiscountPolicy("household-graduated.v3")?.version, policy.version);
  assert.equal(getHouseholdDiscountPolicy("household-graduated.v99"), null);
});

test("positions 1..6 map to 0/15/25/35/40/40 percent (5+ open-ended tier)", () => {
  assert.equal(householdDiscountPercentForPosition(1, policy), 0);
  assert.equal(householdDiscountPercentForPosition(2, policy), 15);
  assert.equal(householdDiscountPercentForPosition(3, policy), 25);
  assert.equal(householdDiscountPercentForPosition(4, policy), 35);
  assert.equal(householdDiscountPercentForPosition(5, policy), 40);
  assert.equal(householdDiscountPercentForPosition(6, policy), 40);
  assert.equal(householdDiscountPercentForPosition(50, policy), 40);
  assert.throws(() => householdDiscountPercentForPosition(0, policy));
  assert.throws(() => householdDiscountPercentForPosition(-1, policy));
  assert.throws(() => householdDiscountPercentForPosition(1.5, policy));
});

// ── money math (design-handoff fixtures, round HALF-UP on cents) ────────────

test("Pro monthly ladder nets match the 2026-11-20.1 offer and legacy fixtures", () => {
  const pro = PLAN_CATALOG.pro.amountCents!;
  assert.equal(pro, 11900);
  const expect = [
    { pos: 1, discount: 0, net: 11900 },
    { pos: 2, discount: 1785, net: 10115 },
    { pos: 3, discount: 2975, net: 8925 },
    { pos: 4, discount: 4165, net: 7735 },
    { pos: 5, discount: 4760, net: 7140 },
  ];
  for (const e of expect) {
    const d = computeHouseholdDiscount(pro, e.pos, policy);
    assert.equal(d.discountAmountCents, e.discount, `pro position ${e.pos} discount`);
    assert.equal(d.netAmountCents, e.net, `pro position ${e.pos} net`);
    assert.equal(d.policyVersion, "household-graduated.v3");
  }
  // Legacy 2026-08-15.1 Pro ($39.99) remains computable by version.
  assert.equal(listAmountCentsForPlan("pro", "monthly", "2026-08-15.1"), 3999);
});

test("Premium monthly ladder nets match the 2026-11-20.1 offer and legacy fixtures", () => {
  const premium = PLAN_CATALOG.premium.amountCents!;
  assert.equal(premium, 14999);
  const expect = [
    { pos: 1, discount: 0, net: 14999 },
    { pos: 2, discount: 2250, net: 12749 }, // 2249.85 rounds HALF-UP to 2250
    { pos: 3, discount: 3750, net: 11249 }, // 3749.75 rounds HALF-UP to 3750
    { pos: 4, discount: 5250, net: 9749 }, // 5249.65 rounds HALF-UP to 5250
    { pos: 5, discount: 6000, net: 8999 }, // 5999.60 rounds HALF-UP to 6000
  ];
  for (const e of expect) {
    const d = computeHouseholdDiscount(premium, e.pos, policy);
    assert.equal(d.discountAmountCents, e.discount, `premium position ${e.pos} discount`);
    assert.equal(d.netAmountCents, e.net, `premium position ${e.pos} net`);
  }
  assert.equal(listAmountCentsForPlan("premium", "monthly", "2026-08-15.1"), 5999);
});

test("annual list = monthly × 10 and the same percentages apply (fixture parity)", () => {
  assert.equal(listAmountCentsForPlan("pro", "annual"), 119000);
  assert.equal(listAmountCentsForPlan("premium", "annual"), 149990);
  assert.equal(listAmountCentsForPlan("pro", "annual", "2026-08-15.1"), 39990);
  assert.equal(listAmountCentsForPlan("premium", "annual", "2026-08-15.1"), 59990);
  // 119000 × 15% = 17850 → net 101150
  const proYr = computeHouseholdDiscount(119000, 2, policy);
  assert.equal(proYr.discountAmountCents, 17850);
  assert.equal(proYr.netAmountCents, 101150);
  // 149990 × 40% = 59996 → net 89994
  const premYr = computeHouseholdDiscount(149990, 5, policy);
  assert.equal(premYr.discountAmountCents, 59996);
  assert.equal(premYr.netAmountCents, 89994);
});

test("discount rounding is integer-safe half-up and input-validated", () => {
  assert.equal(householdDiscountAmountCents(100, 15), 15);
  assert.equal(householdDiscountAmountCents(101, 15), 15); // 15.15 → 15
  assert.equal(householdDiscountAmountCents(103, 15), 15); // 15.45 → 15
  assert.equal(householdDiscountAmountCents(110, 15), 17); // 16.5 → 17 (half-up)
  assert.equal(householdDiscountAmountCents(0, 40), 0);
  assert.throws(() => householdDiscountAmountCents(10.5, 15));
  assert.throws(() => householdDiscountAmountCents(100, 15.5));
  assert.throws(() => householdDiscountAmountCents(100, 101));
  assert.throws(() => householdDiscountAmountCents(-1, 15));
});

// ── eligibility ─────────────────────────────────────────────────────────────

test("only active/trial-converting consumer-paid subscriptions count toward positions", () => {
  const base = { planId: "pro", status: "active", fundingSource: "consumer" };
  assert.equal(countsTowardHouseholdPosition(base), true);
  assert.equal(countsTowardHouseholdPosition({ ...base, status: "trialing" }), true);
  assert.equal(countsTowardHouseholdPosition({ ...base, planId: "premium" }), true);

  // Free learners never count.
  assert.equal(countsTowardHouseholdPosition({ ...base, planId: "free" }), false);
  assert.equal(countsTowardHouseholdPosition({ ...base, fundingSource: "free" }), false);
  // Sponsored learners never count, whoever sponsors them.
  for (const src of ["enterprise", "district", "school", "pilot", "scholarship", "ngo"]) {
    assert.equal(
      countsTowardHouseholdPosition({ ...base, fundingSource: src }),
      false,
      `${src}-funded learners must not count`,
    );
  }
  // Ended/ineligible lifecycle states never count.
  for (const status of [
    "canceled",
    "expired",
    "refunded",
    "chargeback",
    "past_due",
    "pending_provider",
    "revoked",
  ]) {
    assert.equal(
      countsTowardHouseholdPosition({ ...base, status }),
      false,
      `status ${status} must not hold a position`,
    );
  }
});

// ── ranking ─────────────────────────────────────────────────────────────────

test("oldest paid activation is primary; ranking is deterministic and not reorderable by input order", () => {
  const subs = [
    { id: "c", paidActivatedAt: "2026-03-01T00:00:00Z" },
    { id: "a", paidActivatedAt: "2026-01-01T00:00:00Z" },
    { id: "b", paidActivatedAt: "2026-02-01T00:00:00Z" },
  ];
  const ranked = rankPaidLearnerPositions(subs);
  assert.deepEqual(
    ranked.map((r) => [r.id, r.paidLearnerPosition]),
    [
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ],
  );
  // Shuffled input produces the identical ranking (idempotent recalcs).
  const reshuffled = rankPaidLearnerPositions([subs[2], subs[0], subs[1]]);
  assert.deepEqual(reshuffled, ranked);
  // Millisecond ties break on id, deterministically.
  const tied = rankPaidLearnerPositions([
    { id: "z", paidActivatedAt: "2026-01-01T00:00:00Z" },
    { id: "y", paidActivatedAt: "2026-01-01T00:00:00Z" },
  ]);
  assert.deepEqual(
    tied.map((r) => [r.id, r.paidLearnerPosition]),
    [
      ["y", 1],
      ["z", 2],
    ],
  );
});

// ── whole-household allocation (Rivera fixture) ─────────────────────────────

const rivera = [
  { id: "s1", learnerId: "maya", listAmountCents: 3999, paidActivatedAt: "2026-01-01T00:00:00Z" },
  { id: "s2", learnerId: "leo", listAmountCents: 5999, paidActivatedAt: "2026-02-01T00:00:00Z" },
  { id: "s3", learnerId: "zoe", listAmountCents: 3999, paidActivatedAt: "2026-03-01T00:00:00Z" },
  { id: "s4", learnerId: "sam", listAmountCents: 5999, paidActivatedAt: "2026-04-01T00:00:00Z" },
  { id: "s5", learnerId: "ivy", listAmountCents: 3999, paidActivatedAt: "2026-05-01T00:00:00Z" },
];

test("mixed Pro/Premium household: each learner's discount applies to their OWN list price", () => {
  const rows = computeHouseholdAllocations(rivera, policy);
  assert.deepEqual(
    rows.map((r) => ({
      learnerId: r.learnerId,
      position: r.paidLearnerPosition,
      pct: r.discountPercent,
      net: r.netAmountCents,
    })),
    [
      { learnerId: "maya", position: 1, pct: 0, net: 3999 },
      { learnerId: "leo", position: 2, pct: 15, net: 5099 },
      { learnerId: "zoe", position: 3, pct: 25, net: 2999 },
      { learnerId: "sam", position: 4, pct: 35, net: 3899 },
      { learnerId: "ivy", position: 5, pct: 40, net: 2399 },
    ],
  );
});

test("invoice-total invariant: household total equals the sum of learner net prices (fixture: $183.95, savings $56.00)", () => {
  const rows = computeHouseholdAllocations(rivera, policy);
  const total = householdTotalCents(rows);
  assert.equal(total, 18395);
  assert.equal(
    total,
    rows.reduce((s, r) => s + r.netAmountCents, 0),
  );
  const savings = rows.reduce((s, r) => s + r.discountAmountCents, 0);
  assert.equal(savings, 5600);
  assert.equal(
    rows.reduce((s, r) => s + r.listAmountCents, 0) - savings,
    total,
  );
});

test("canceling the primary learner rebalances every remaining position up one tier", () => {
  const withoutMaya = computeHouseholdAllocations(
    rivera.filter((r) => r.learnerId !== "maya"),
    policy,
  );
  assert.deepEqual(
    withoutMaya.map((r) => ({ learnerId: r.learnerId, position: r.paidLearnerPosition, net: r.netAmountCents })),
    [
      { learnerId: "leo", position: 1, net: 5999 },
      { learnerId: "zoe", position: 2, net: 3399 },
      { learnerId: "sam", position: 3, net: 4499 },
      { learnerId: "ivy", position: 4, net: 2599 },
    ],
  );
});
