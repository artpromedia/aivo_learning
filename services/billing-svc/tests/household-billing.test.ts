/**
 * Household multi-learner billing — the merge-blocking invariants, exercised
 * through the REAL routes and libs against the table-aware fake drizzle db
 * (no DATABASE_URL, Stripe stubbed via setStripeClientForTests):
 *
 *   - graduated ladder by paid position, ranked by original paid activation
 *     (free/sponsored learners never shift positions);
 *   - transactional, idempotent rebalancing with an append-only ledger
 *     (historic allocations keep their policy version and amounts);
 *   - signed, expiring price previews: stale/tampered/reused previews cannot
 *     be checked out and the client can never supply an amount, discount,
 *     position, or household total;
 *   - one checkout ↔ one learner: learnerCount/quantity > 1 rejected, one
 *     provider item can never grant two learners, duplicate and out-of-order
 *     webhooks converge without duplicating subscriptions;
 *   - refund/chargeback and sponsored-access transitions remove position
 *     eligibility; entitlements and learner progress are untouched by
 *     rebalances; the household summary is the one canonical state.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { signJWT, internalServiceHeaders } from "@aivo/security";
import {
  learners,
  learnerPlanAssignments,
  learnerSubjectSelections,
  subscriptions,
  householdBillingAccounts,
  learnerSubscriptions,
  householdDiscountAllocations,
  billingPriceSnapshots,
} from "@aivo/db";
import { HOUSEHOLD_DISCOUNT_POLICY_VERSION } from "@aivo/billing-entitlements";
import { registerHouseholdBillingRoutes } from "../src/routes/household-billing.js";
import { registerPlanRoutes } from "../src/routes/plans.js";
import {
  applyLearnerSubscriptionTransition,
  buildCancellationPreview,
  buildHouseholdSummary,
  createPricePreview,
  rebalanceHousehold,
  reconcileHouseholdSubscriptionFromProvider,
  verifyPricePreviewForCheckout,
  HOUSEHOLD_DISCOUNT_FLAG_ENV,
  HouseholdBillingError,
} from "../src/lib/household-billing.js";
import { buildHouseholdMigrationDryRun } from "../src/lib/household-migration.js";
import { loadLearnerEffectivePlan } from "../src/lib/learner-assignments.js";
import { setStripeClientForTests } from "../src/lib/stripe.js";
import { makeHouseholdDb, type FakeDb } from "./helpers/household-fake-db.js";

const HOUSEHOLD = "aaaaaaaa-1111-4111-8111-111111111111";
const OWNER = "bbbbbbbb-2222-4222-8222-222222222222";
const TENANT = "cccccccc-3333-4333-8333-333333333333";
const L = {
  maya: "dddddddd-4444-4444-8444-444444444401",
  leo: "dddddddd-4444-4444-8444-444444444402",
  zoe: "dddddddd-4444-4444-8444-444444444403",
  sam: "dddddddd-4444-4444-8444-444444444404",
  ivy: "dddddddd-4444-4444-8444-444444444405",
  newbie: "dddddddd-4444-4444-8444-444444444406",
};

process.env.BILLING_PREVIEW_SIGNING_SECRET = "household-test-signing-secret";
process.env.INTERNAL_SERVICE_TOKEN = "household-test-internal-service-token";
process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "true";

const T = (iso: string) => new Date(iso);

function household(over: Record<string, unknown> = {}) {
  return {
    id: HOUSEHOLD,
    accountOwnerId: OWNER,
    tenantId: TENANT,
    billingCustomerId: "cus_test_1",
    currency: "USD",
    status: "active",
    createdAt: T("2026-01-01T00:00:00Z"),
    updatedAt: T("2026-01-01T00:00:00Z"),
    ...over,
  };
}

let subSeq = 0;
function sub(learnerId: string, over: Record<string, unknown> = {}) {
  subSeq += 1;
  return {
    id: `ls-${learnerId.slice(-2)}-${subSeq}`,
    householdBillingAccountId: HOUSEHOLD,
    learnerId,
    planId: "pro",
    planVersion: "2026-11-21.1",
    provider: "stripe",
    providerSubscriptionId: `sub_${learnerId.slice(-2)}`,
    providerSubscriptionItemId: `si_${learnerId.slice(-2)}`,
    billingInterval: "monthly",
    listAmountCents: 3999,
    netAmountCents: 3999,
    status: "active",
    fundingSource: "consumer",
    paidActivatedAt: T(`2026-0${Math.min(subSeq, 9)}-01T00:00:00Z`),
    currentPeriodStart: T("2026-08-01T00:00:00Z"),
    currentPeriodEnd: T("2026-09-01T00:00:00Z"),
    cancelAtPeriodEnd: false,
    createdAt: T("2026-01-01T00:00:00Z"),
    updatedAt: T("2026-01-02T00:00:00Z"),
    ...over,
  };
}

/** The Rivera fixture: Maya Pro 1st, Leo Premium 2nd, Zoe Pro 3rd, Sam Premium 4th, Ivy Pro 5th. */
function seedRivera(db: FakeDb) {
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(learnerSubscriptions, [
    sub(L.maya, { paidActivatedAt: T("2026-01-01T00:00:00Z") }),
    sub(L.leo, { planId: "premium", listAmountCents: 5999, paidActivatedAt: T("2026-02-01T00:00:00Z") }),
    sub(L.zoe, { paidActivatedAt: T("2026-03-01T00:00:00Z") }),
    sub(L.sam, { planId: "premium", listAmountCents: 5999, paidActivatedAt: T("2026-04-01T00:00:00Z") }),
    sub(L.ivy, { paidActivatedAt: T("2026-05-01T00:00:00Z") }),
  ]);
  db.seed(householdDiscountAllocations, []);
  db.seed(billingPriceSnapshots, []);
  return db;
}

function currentAllocations(db: FakeDb) {
  return db
    .rows(householdDiscountAllocations)
    .filter((r: any) => r.expiresAt == null)
    .sort((a: any, b: any) => a.paidLearnerPosition - b.paidLearnerPosition);
}

function positions(db: FakeDb) {
  return currentAllocations(db).map((r: any) => ({
    learnerId: r.learnerId,
    position: r.paidLearnerPosition,
    pct: r.discountPercent,
    net: r.netAmountCents,
  }));
}

beforeEach(() => {
  process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "true";
  setStripeClientForTests(null);
});

/* ───────────────────── ladder + eligibility (rebalance) ─────────────────── */

test("rebalance ranks by original paid activation: 0/15/25/35/40 with each discount on the learner's OWN list", async () => {
  const db = seedRivera(makeHouseholdDb());
  const result = await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  assert.equal(result.changed, true);
  assert.equal(result.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.deepEqual(positions(db), [
    { learnerId: L.maya, position: 1, pct: 0, net: 3999 },
    { learnerId: L.leo, position: 2, pct: 15, net: 5099 },
    { learnerId: L.zoe, position: 3, pct: 25, net: 2999 },
    { learnerId: L.sam, position: 4, pct: 35, net: 3899 },
    { learnerId: L.ivy, position: 5, pct: 40, net: 2399 },
  ]);
  // Invoice-total invariant: household total = Σ learner nets.
  assert.equal(result.householdTotalCents, 3999 + 5099 + 2999 + 3899 + 2399);

  // Idempotent: an identical recalculation writes nothing.
  const before = db.rows(householdDiscountAllocations).length;
  const again = await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  assert.equal(again.changed, false);
  assert.equal(db.rows(householdDiscountAllocations).length, before);
});

test("a sixth paid learner lands at position 6 with the open-ended 40% tier", async () => {
  const db = seedRivera(makeHouseholdDb());
  db.rows(learnerSubscriptions).push(
    sub(L.newbie, { paidActivatedAt: T("2026-06-01T00:00:00Z") }),
  );
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const sixth = positions(db).find((p) => p.learnerId === L.newbie);
  assert.deepEqual(sixth, { learnerId: L.newbie, position: 6, pct: 40, net: 2399 });
});

test("free learners do not affect positions", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(learnerSubscriptions, [
    sub(L.maya, { paidActivatedAt: T("2026-01-01T00:00:00Z") }),
    // A free learner "between" the two paid activations.
    sub(L.leo, {
      planId: "free",
      listAmountCents: 0,
      netAmountCents: 0,
      fundingSource: "free",
      paidActivatedAt: T("2026-02-01T00:00:00Z"),
    }),
    sub(L.zoe, { paidActivatedAt: T("2026-03-01T00:00:00Z") }),
  ]);
  db.seed(householdDiscountAllocations, []);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  assert.deepEqual(positions(db), [
    { learnerId: L.maya, position: 1, pct: 0, net: 3999 },
    { learnerId: L.zoe, position: 2, pct: 15, net: 3399 },
  ]);
});

test("sponsored learners (district/enterprise/pilot/scholarship/ngo) do not affect positions", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(learnerSubscriptions, [
    sub(L.maya, { paidActivatedAt: T("2026-01-01T00:00:00Z") }),
    sub(L.leo, { fundingSource: "district", paidActivatedAt: T("2026-02-01T00:00:00Z") }),
    sub(L.sam, { fundingSource: "scholarship", paidActivatedAt: T("2026-02-15T00:00:00Z") }),
    sub(L.zoe, { paidActivatedAt: T("2026-03-01T00:00:00Z") }),
  ]);
  db.seed(householdDiscountAllocations, []);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  assert.deepEqual(positions(db), [
    { learnerId: L.maya, position: 1, pct: 0, net: 3999 },
    { learnerId: L.zoe, position: 2, pct: 15, net: 3399 },
  ]);
});

/* ─────────────── lifecycle transitions rebalance the household ──────────── */

test("canceling the PRIMARY learner shifts everyone up; history keeps the old economics", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const mayaSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.maya)!;

  const result = await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: mayaSub.id,
    status: "canceled",
    reason: "cancel",
  });
  assert.equal(result.changed, true);
  assert.deepEqual(positions(db), [
    { learnerId: L.leo, position: 1, pct: 0, net: 5999 },
    { learnerId: L.zoe, position: 2, pct: 15, net: 3399 },
    { learnerId: L.sam, position: 3, pct: 25, net: 4499 },
    { learnerId: L.ivy, position: 4, pct: 35, net: 2599 },
  ]);
  // Append-only ledger: the superseded rows survive, expired, with the
  // amounts and policy version they were computed under (historic invoice
  // economics are never overwritten).
  const expired = db.rows(householdDiscountAllocations).filter((r: any) => r.expiresAt != null);
  assert.ok(expired.length >= 5);
  const leoOld = expired.find((r: any) => r.learnerId === L.leo);
  assert.equal(leoOld.paidLearnerPosition, 2);
  assert.equal(leoOld.netAmountCents, 5099);
  assert.equal(leoOld.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
});

test("moving a learner to school-sponsored access rebalances the household", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const samSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.sam)!;

  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: samSub.id,
    fundingSource: "school",
    status: "sponsored_transition",
    reason: "sponsorship_start",
  });
  // Sam leaves the paid ladder; Ivy shifts 5th → 4th.
  assert.deepEqual(positions(db), [
    { learnerId: L.maya, position: 1, pct: 0, net: 3999 },
    { learnerId: L.leo, position: 2, pct: 15, net: 5099 },
    { learnerId: L.zoe, position: 3, pct: 25, net: 2999 },
    { learnerId: L.ivy, position: 4, pct: 35, net: 2599 },
  ]);

  // Sponsorship ends → household resumes payment → Sam re-enters. His
  // ORIGINAL paid activation ranks him (positions are not reorderable).
  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: samSub.id,
    fundingSource: "consumer",
    status: "active",
    reason: "sponsorship_end",
  });
  assert.deepEqual(positions(db).map((p) => [p.learnerId, p.position]), [
    [L.maya, 1],
    [L.leo, 2],
    [L.zoe, 3],
    [L.sam, 4],
    [L.ivy, 5],
  ]);
});

test("refund and chargeback remove discount eligibility and rebalance", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const leoSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.leo)!;
  const zoeSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.zoe)!;

  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: leoSub.id,
    status: "refunded",
    reason: "refund",
  });
  assert.deepEqual(positions(db).map((p) => [p.learnerId, p.position]), [
    [L.maya, 1],
    [L.zoe, 2],
    [L.sam, 3],
    [L.ivy, 4],
  ]);

  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: zoeSub.id,
    status: "chargeback",
    reason: "chargeback",
  });
  assert.deepEqual(positions(db).map((p) => [p.learnerId, p.position]), [
    [L.maya, 1],
    [L.sam, 2],
    [L.ivy, 3],
  ]);
  // Refunded/charged-back rows carry no current allocation.
  assert.ok(!currentAllocations(db).some((r: any) => [L.leo, L.zoe].includes(r.learnerId)));
});

test("plan and interval changes recompute the learner's list and rebalance without moving positions", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const zoeSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.zoe)!;

  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: zoeSub.id,
    planId: "premium",
    reason: "plan_change",
  });
  const zoe = positions(db).find((p) => p.learnerId === L.zoe)!;
  // Still 3rd (25%), now on Premium's OWN list: 14999 − 3750 = 11249.
  assert.deepEqual(zoe, { learnerId: L.zoe, position: 3, pct: 25, net: 11249 });

  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: zoeSub.id,
    billingInterval: "annual",
    reason: "interval_change",
  });
  const zoeAnnual = positions(db).find((p) => p.learnerId === L.zoe)!;
  // Annual Premium list 149990, 25% off: discount 37497.5 rounds HALF-UP to
  // 37498 → net 112492.
  assert.equal(zoeAnnual.net, 112492);
  assert.equal(zoeAnnual.position, 3);
});

/* ───────────── historic policy version survives future policies ─────────── */

test("historic allocations retain the policy version used at purchase after a policy change", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });

  // Policy rollout flips (flag off = the flat-list fallback policy).
  process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "false";
  const result = await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "manual" });
  assert.equal(result.changed, true);
  assert.equal(result.policyVersion, "household-flat-list.v1");

  const expired = db.rows(householdDiscountAllocations).filter((r: any) => r.expiresAt != null);
  // Every superseded row still carries household-graduated.v3 economics.
  assert.ok(expired.length >= 5);
  for (const row of expired) {
    assert.equal(row.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  }
  const leoExpired = expired.find((r: any) => r.learnerId === L.leo);
  assert.equal(leoExpired.netAmountCents, 5099);
});

/* ──────────────── previews: signed, expiring, single-use ────────────────── */

test("price preview computes the next position server-side and pins it for 24h", async () => {
  const db = seedRivera(makeHouseholdDb());
  const now = T("2026-08-15T12:00:00Z");
  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
    now,
  });
  assert.equal(preview.paidLearnerPosition, 6);
  assert.equal(preview.discountPercent, 40);
  assert.equal(preview.listAmountCents, 11900);
  assert.equal(preview.netAmountCents, 7140);
  assert.equal(preview.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.equal(preview.projectedHouseholdTotalCents, preview.currentHouseholdTotalCents + 7140);
  assert.equal(preview.expiresAt, T("2026-08-16T12:00:00Z").toISOString());
  assert.match(preview.previewId, /^[0-9a-f-]{36}\.[0-9a-f]{64}$/);
});

test("a stale preview cannot be checked out (QUOTE_STALE)", async () => {
  const db = seedRivera(makeHouseholdDb());
  const now = T("2026-08-15T12:00:00Z");
  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
    now,
  });
  await assert.rejects(
    verifyPricePreviewForCheckout(db, {
      previewId: preview.previewId,
      learnerId: L.newbie,
      householdId: HOUSEHOLD,
      now: T("2026-08-16T12:00:01Z"), // 24h + 1s later
    }),
    (err: any) => err instanceof HouseholdBillingError && err.code === "QUOTE_STALE",
  );
});

test("a tampered previewId or a tampered stored row fails signature verification", async () => {
  const db = seedRivera(makeHouseholdDb());
  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
  });
  const [id] = preview.previewId.split(".");
  // Forged signature.
  await assert.rejects(
    verifyPricePreviewForCheckout(db, {
      previewId: `${id}.${"0".repeat(64)}`,
      learnerId: L.newbie,
      householdId: HOUSEHOLD,
    }),
    (err: any) => err instanceof HouseholdBillingError && err.code === "PREVIEW_INVALID",
  );
  // Tampered row (someone edits net downward through another path).
  const row = db.rows(billingPriceSnapshots).find((r: any) => r.id === id)!;
  row.netAmountCents = 1;
  await assert.rejects(
    verifyPricePreviewForCheckout(db, {
      previewId: preview.previewId,
      learnerId: L.newbie,
      householdId: HOUSEHOLD,
    }),
    (err: any) => err instanceof HouseholdBillingError && err.code === "PREVIEW_INVALID",
  );
});

test("a preview is bound to its learner and household", async () => {
  const db = seedRivera(makeHouseholdDb());
  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
  });
  await assert.rejects(
    verifyPricePreviewForCheckout(db, {
      previewId: preview.previewId,
      learnerId: L.maya, // different learner
      householdId: HOUSEHOLD,
    }),
    (err: any) => err.code === "PREVIEW_LEARNER_MISMATCH",
  );
});

test("a duplicate live subscription blocks a new preview", async () => {
  const db = seedRivera(makeHouseholdDb());
  await assert.rejects(
    createPricePreview(db, {
      householdId: HOUSEHOLD,
      learnerId: L.maya, // already active
      planId: "pro",
      billingInterval: "monthly",
    }),
    (err: any) => err.code === "DUPLICATE_SUBSCRIPTION",
  );
});

/* ─────────── provider events: one item ↔ one learner, idempotency ───────── */

test("one provider subscription item can never grant two learners", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  // An event claims Maya's live item now belongs to the new learner.
  await assert.rejects(
    reconcileHouseholdSubscriptionFromProvider(db, {
      householdId: HOUSEHOLD,
      learnerId: L.newbie,
      provider: "stripe",
      providerSubscriptionId: `sub_${L.maya.slice(-2)}`,
      providerSubscriptionItemId: `si_${L.maya.slice(-2)}`,
      status: "active",
      currentPeriodStart: T("2026-08-01T00:00:00Z"),
      currentPeriodEnd: T("2026-09-01T00:00:00Z"),
      cancelAtPeriodEnd: false,
      eventTime: new Date(),
    }),
    /exactly one learner/,
  );
  // The partial-unique index backstops the same invariant on insert: a
  // second LIVE row claiming Maya's provider item conflicts.
  assert.throws(
    () =>
      db
        .insert(learnerSubscriptions)
        .values(sub(L.newbie, { providerSubscriptionItemId: `si_${L.maya.slice(-2)}` })),
    /unique/,
  );
});

test("duplicate and out-of-order webhooks do not duplicate subscriptions or regress state", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(householdDiscountAllocations, []);
  db.seed(learnerSubscriptions, [
    sub(L.maya, {
      status: "pending_provider",
      providerSubscriptionId: null,
      providerSubscriptionItemId: null,
      paidActivatedAt: null,
      updatedAt: T("2026-08-01T00:00:00Z"),
    }),
  ]);

  const event = {
    householdId: HOUSEHOLD,
    learnerId: L.maya,
    provider: "stripe" as const,
    providerSubscriptionId: "sub_evt_1",
    providerSubscriptionItemId: "si_evt_1",
    status: "active" as const,
    currentPeriodStart: T("2026-08-10T00:00:00Z"),
    currentPeriodEnd: T("2026-09-10T00:00:00Z"),
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-10T00:00:00Z"),
  };
  const first = await reconcileHouseholdSubscriptionFromProvider(db, event);
  assert.ok(first);
  assert.equal(db.rows(learnerSubscriptions).length, 1, "no duplicate row");
  const activated = db.rows(learnerSubscriptions)[0];
  assert.equal(activated.status, "active");
  assert.equal(
    activated.paidActivatedAt.toISOString(),
    T("2026-08-10T00:00:00Z").toISOString(),
    "original paid activation stamped once",
  );

  // Exact duplicate delivery: converges, still one row, ladder unchanged.
  const dup = await reconcileHouseholdSubscriptionFromProvider(db, event);
  assert.ok(dup);
  assert.equal(dup.rebalance.changed, false);
  assert.equal(db.rows(learnerSubscriptions).length, 1);

  // A newer cancel lands…
  await reconcileHouseholdSubscriptionFromProvider(db, {
    ...event,
    status: "canceled",
    eventTime: T("2026-08-20T00:00:00Z"),
  });
  assert.equal(db.rows(learnerSubscriptions)[0].status, "canceled");

  // …then an OLD activation event is redelivered late: it must not
  // resurrect the canceled subscription.
  await reconcileHouseholdSubscriptionFromProvider(db, event);
  assert.equal(db.rows(learnerSubscriptions)[0].status, "canceled");
  assert.equal(db.rows(learnerSubscriptions).length, 1);
  // paidActivatedAt never moved.
  assert.equal(
    db.rows(learnerSubscriptions)[0].paidActivatedAt.toISOString(),
    T("2026-08-10T00:00:00Z").toISOString(),
  );
});

/* ───────── entitlements and learner progress survive rebalancing ────────── */

test("price rebalancing touches no entitlement state: effective plan resolves identically before and after", async () => {
  const db = seedRivera(makeHouseholdDb());
  db.seed(learners, [
    { id: L.zoe, tenantId: TENANT, parentId: OWNER, userId: null, name: "Zoe" },
  ]);
  db.seed(subscriptions, []);
  db.seed(learnerPlanAssignments, [
    {
      id: "lpa-zoe",
      learnerId: L.zoe,
      tenantId: TENANT,
      accountOwnerId: OWNER,
      planId: "pro",
      planVersion: "2026-11-21.1",
      status: "active",
      sponsorshipType: "consumer",
      cancelAtPeriodEnd: false,
      currentPeriodEnd: T("2026-09-01T00:00:00Z"),
      createdAt: T("2026-03-01T00:00:00Z"),
    },
  ]);
  db.seed(learnerSubjectSelections, [
    { id: "sel-1", learnerId: L.zoe, subjectId: "science", status: "active" },
    { id: "sel-2", learnerId: L.zoe, subjectId: "coding", status: "active" },
  ]);

  const before = await loadLearnerEffectivePlan(db, L.zoe, TENANT);
  const assignmentsBefore = JSON.stringify(db.rows(learnerPlanAssignments));
  const selectionsBefore = JSON.stringify(db.rows(learnerSubjectSelections));

  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const zoeSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.zoe)!;
  await applyLearnerSubscriptionTransition(db, {
    learnerSubscriptionId: zoeSub.id,
    planId: "premium",
    reason: "plan_change",
  });

  const after = await loadLearnerEffectivePlan(db, L.zoe, TENANT);
  assert.deepEqual(after, before, "entitlement resolution must not change on rebalance");
  assert.equal(JSON.stringify(db.rows(learnerPlanAssignments)), assignmentsBefore);
  assert.equal(JSON.stringify(db.rows(learnerSubjectSelections)), selectionsBefore);
});

test("the entitlement resolver source never reads household discount state", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const rel of ["../src/lib/learner-access.ts", "../src/lib/learner-assignments.ts"]) {
    const src = readFileSync(path.resolve(here, rel), "utf8");
    for (const forbidden of [
      "householdDiscountAllocations",
      "householdBillingAccounts",
      "billingPriceSnapshots",
      "discountPercent",
      "paidLearnerPosition",
      "householdTotal",
      "household-discount",
      "household-billing",
    ]) {
      assert.ok(
        !src.includes(forbidden),
        `${rel} must not reference ${forbidden} — entitlements never depend on discount economics`,
      );
    }
  }
});

/* ───────────────────────── canonical read models ────────────────────────── */

test("household summary is the one canonical state (identical for every client) and totals Σ nets", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const asWeb = await buildHouseholdSummary(db, HOUSEHOLD);
  const asMobile = await buildHouseholdSummary(db, HOUSEHOLD);
  assert.ok(asWeb && asMobile);
  const strip = (s: any) => ({ ...s, calculatedAt: null });
  assert.deepEqual(strip(asMobile), strip(asWeb), "no client-specific canonical state");

  assert.equal(asWeb.discountPolicyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.equal(asWeb.subscriptions.length, 5);
  assert.equal(
    asWeb.householdTotalCents,
    asWeb.subscriptions.reduce((s, r) => s + r.netAmountCents, 0),
  );
  const leoRow = asWeb.subscriptions.find((r) => r.learnerId === L.leo)!;
  assert.equal(leoRow.planId, "premium");
  assert.equal(leoRow.paidLearnerPosition, 2);
  assert.equal(leoRow.discountPercent, 15);
  assert.equal(leoRow.netAmountCents, 5099);
  assert.equal(leoRow.provider, "stripe");
  assert.ok(leoRow.renewalDate);
});

test("cancellation preview: projected remaining positions/prices and both totals", async () => {
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const leoSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.leo)!;
  const preview = await buildCancellationPreview(db, {
    householdId: HOUSEHOLD,
    learnerSubscriptionId: leoSub.id,
  });
  assert.equal(preview.currentNetAmountCents, 5099);
  assert.equal(preview.currentHouseholdTotalCents, 18395);
  // Without Leo: Maya 1st 3999 + Zoe 2nd 3399 + Sam 3rd 4499 + Ivy 4th 2599.
  assert.equal(preview.projectedHouseholdTotalCents, 14496);
  // Zoe 3rd → 2nd: her price RISES (25% → 15% on her own Pro list).
  const zoe = preview.remaining.find((r) => r.learnerId === L.zoe)!;
  assert.deepEqual(
    { from: zoe.fromPosition, to: zoe.toPosition, fromNet: zoe.fromNetAmountCents, toNet: zoe.toNetAmountCents },
    { from: 3, to: 2, fromNet: 2999, toNet: 3399 },
  );
  assert.equal(zoe.deltaCents, 400);
  assert.equal(preview.effectiveAt, T("2026-09-01T00:00:00Z").toISOString());
});

/* ──────────────────────────── HTTP contracts ────────────────────────────── */

async function householdApp(db: FakeDb) {
  const app = Fastify({ logger: false });
  registerHouseholdBillingRoutes(app as any, db);
  await app.ready();
  return app;
}

function seedLearnerRows(db: FakeDb) {
  db.seed(learners, [
    { id: L.newbie, tenantId: TENANT, parentId: OWNER, userId: null, name: "Nia" },
    { id: L.maya, tenantId: TENANT, parentId: OWNER, userId: null, name: "Maya" },
  ]);
  db.seed(subscriptions, []);
}

let parentToken: string;
beforeEach(async () => {
  parentToken = await signJWT({
    sub: OWNER,
    role: "PARENT",
    tenantId: TENANT,
    availableRoles: ["PARENT"],
    email: "parent@household.test.local",
  } as any);
});
const auth = () => ({ authorization: `Bearer ${parentToken}` });

test("checkout rejects every client-priced field outright (forged amount/discount/position/household)", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);
  for (const forged of [
    { amount: 1 },
    { price: 100 },
    { discount: 90 },
    { discountPercent: 90 },
    { learnerCount: 3 },
    { position: 5 },
    { paidLearnerPosition: 5 },
    { householdTotal: 1 },
    { householdDiscount: 40 },
  ]) {
    const res = await app.inject({
      method: "POST",
      url: `/api/billing/learners/${L.newbie}/checkout`,
      headers: auth(),
      payload: { previewId: "x.y", termsAccepted: true, ...forged },
    });
    assert.equal(res.statusCode, 400, `forged ${Object.keys(forged)[0]} must be rejected`);
    assert.equal(res.json().code, "CLIENT_PRICED_FIELD_REJECTED");
  }
  await app.close();
});

test("price-preview endpoint returns the signed server calculation; checkout requires explicit consent", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);

  const preview = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/price-preview`,
    headers: auth(),
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  assert.equal(preview.statusCode, 200);
  const p = preview.json();
  assert.equal(p.paidLearnerPosition, 6);
  assert.equal(p.discountPercent, 40);
  assert.equal(p.netAmountCents, 7140);
  assert.equal(p.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.ok(p.previewId.includes("."));
  assert.ok(p.expiresAt);

  // No consent → no checkout.
  const noConsent = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/checkout`,
    headers: auth(),
    payload: { previewId: p.previewId },
  });
  assert.equal(noConsent.statusCode, 400);
  assert.match(noConsent.json().error, /termsAccepted/);
  await app.close();
});

test("checkout consumes the preview once, creates ONE attributable pending subscription (quantity is structural 1)", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_t30_test";
  process.env.STRIPE_COUPON_HOUSEHOLD_40 = "coupon_household_40";
  process.env.APP_BILLING_SUCCESS_URL = "https://app.test/billing/success";
  process.env.APP_BILLING_CANCEL_URL = "https://app.test/billing/cancel";
  const created: any[] = [];
  setStripeClientForTests({
    checkout: {
      sessions: {
        create: async (params: any, opts: any) => {
          created.push({ params, opts });
          return { id: "cs_house_1", url: "https://checkout.stripe.test/cs_house_1" };
        },
      },
    },
  });

  const preview = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/price-preview`,
    headers: auth(),
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  const p = preview.json();

  const checkout = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/checkout`,
    headers: auth(),
    payload: { previewId: p.previewId, termsAccepted: true },
  });
  assert.equal(checkout.statusCode, 200, checkout.body);
  assert.equal(checkout.json().checkoutUrl, "https://checkout.stripe.test/cs_house_1");

  // Provider request: exactly one line item, quantity exactly 1, verified
  // coupon (server-resolved), learner + household + snapshot attribution.
  assert.equal(created.length, 1);
  const params = created[0].params;
  assert.equal(params.line_items.length, 1);
  assert.equal(params.line_items[0].quantity, 1);
  assert.deepEqual(params.discounts, [{ coupon: "coupon_household_40" }]);
  assert.equal(params.metadata.aivo_learner_id, L.newbie);
  assert.equal(params.metadata.aivo_household_id, HOUSEHOLD);
  assert.equal(params.metadata.aivo_discount_policy_version, HOUSEHOLD_DISCOUNT_POLICY_VERSION);

  // Internal record: one pending, provider-attributable learner subscription.
  const rows = db.rows(learnerSubscriptions).filter((r: any) => r.learnerId === L.newbie);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "pending_provider");
  assert.equal(rows[0].netAmountCents, 7140);

  // The preview is single-use: replaying the same checkout 409s.
  const replay = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/checkout`,
    headers: auth(),
    payload: { previewId: p.previewId, termsAccepted: true },
  });
  assert.equal(replay.statusCode, 409);
  await app.close();
});

test("checkout FAILS CLOSED when the provider cannot represent the discount (no incorrect charge)", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  delete process.env.STRIPE_COUPON_HOUSEHOLD_40; // 40% unrepresentable here
  const created: any[] = [];
  setStripeClientForTests({
    checkout: { sessions: { create: async (p: any) => (created.push(p), { id: "cs", url: "u" }) } },
  });

  const preview = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/price-preview`,
    headers: auth(),
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  const checkout = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/checkout`,
    headers: auth(),
    payload: { previewId: preview.json().previewId, termsAccepted: true },
  });
  assert.equal(checkout.statusCode, 409);
  assert.equal(checkout.json().code, "PROVIDER_CANNOT_REPRESENT_DISCOUNT");
  assert.ok(checkout.json().managementPath, "routes to a policy-compliant management path");
  assert.equal(created.length, 0, "no provider charge was attempted");
  // The slot was released so a corrected retry can proceed.
  const live = db
    .rows(learnerSubscriptions)
    .filter((r: any) => r.learnerId === L.newbie && r.status === "pending_provider");
  assert.equal(live.length, 0);
  await app.close();
});

test("unknown learner → 404; a parent outside the household → 403; learners never see billing", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);

  const unknown = await app.inject({
    method: "POST",
    url: `/api/billing/learners/eeeeeeee-0000-4000-8000-000000000000/price-preview`,
    headers: auth(),
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  assert.equal(unknown.statusCode, 404);

  const strangerToken = await signJWT({
    sub: "ffffffff-9999-4999-8999-999999999999",
    role: "PARENT",
    tenantId: TENANT,
    availableRoles: ["PARENT"],
  } as any);
  const outside = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/price-preview`,
    headers: { authorization: `Bearer ${strangerToken}` },
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  assert.equal(outside.statusCode, 403);
  assert.equal(outside.json().code, "LEARNER_OUTSIDE_HOUSEHOLD");
  await app.close();
});

test("household summary endpoint is owner-only and serves the canonical rows", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const app = await householdApp(db);

  const res = await app.inject({
    method: "GET",
    url: `/api/billing/households/${HOUSEHOLD}/summary`,
    headers: auth(),
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.householdTotalCents, 18395);
  assert.equal(body.discountPolicyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.equal(body.subscriptions.length, 5);

  const strangerToken = await signJWT({
    sub: "ffffffff-9999-4999-8999-999999999999",
    role: "PARENT",
    tenantId: TENANT,
    availableRoles: ["PARENT"],
  } as any);
  const forbidden = await app.inject({
    method: "GET",
    url: `/api/billing/households/${HOUSEHOLD}/summary`,
    headers: { authorization: `Bearer ${strangerToken}` },
  });
  assert.equal(forbidden.statusCode, 403);
  await app.close();
});

test("households/mine is billing-manager only: learner and care-team tokens are refused (no lazy account minting)", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db);
  const accountsBefore = db.rows(householdBillingAccounts).length;
  for (const role of ["LEARNER", "TEACHER", "CAREGIVER", "THERAPIST"]) {
    const token = await signJWT({
      sub: `eeeeeeee-5555-4555-8555-55555555555${role.length % 10}`,
      role,
      tenantId: TENANT,
      availableRoles: [role],
    } as any);
    const res = await app.inject({
      method: "GET",
      url: "/api/billing/households/mine/summary",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403, `${role} must never see household billing`);
  }
  assert.equal(db.rows(householdBillingAccounts).length, accountsBefore, "no account was minted");
  await app.close();
});

test("restore refuses store-owned subscriptions (PROVIDER_MANAGED) instead of flipping a local flag", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const leoRow = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.leo)!;
  leoRow.provider = "apple";
  leoRow.cancelAtPeriodEnd = true;
  db.seed(learners, [
    ...db.rows(learners),
    { id: L.leo, tenantId: TENANT, parentId: OWNER, userId: null, name: "Leo" },
  ]);
  const app = await householdApp(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.leo}/restore`,
    headers: auth(),
    payload: {},
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "PROVIDER_MANAGED");
  assert.equal(leoRow.cancelAtPeriodEnd, true, "the local flag never lies about a store restore");
  await app.close();
});

test("GET /households/mine/summary resolves (and lazily creates) the caller's own household", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const app = await householdApp(db);
  const res = await app.inject({
    method: "GET",
    url: "/api/billing/households/mine/summary",
    headers: auth(),
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.householdId, HOUSEHOLD, "resolves the owner's existing household");
  assert.equal(body.householdTotalCents, 18395);

  // A parent with no household yet gets an empty one, not an error.
  const freshToken = await signJWT({
    sub: "ffffffff-1111-4111-8111-ffffffffffff",
    role: "PARENT",
    tenantId: TENANT,
    availableRoles: ["PARENT"],
  } as any);
  const fresh = await app.inject({
    method: "GET",
    url: "/api/billing/households/mine/summary",
    headers: { authorization: `Bearer ${freshToken}` },
  });
  assert.equal(fresh.statusCode, 200);
  assert.equal(fresh.json().subscriptions.length, 0);
  assert.equal(fresh.json().householdTotalCents, 0);
  await app.close();
});

test("cancel schedules at period end via the provider and restore undoes it; pending rows end immediately", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const app = await householdApp(db);
  const stripeCalls: Array<{ id: string; flag: boolean }> = [];
  setStripeClientForTests({
    subscriptions: {
      update: async (id: string, params: any) => {
        stripeCalls.push({ id, flag: params.cancel_at_period_end });
        return {
          id,
          status: "active",
          cancel_at_period_end: params.cancel_at_period_end,
          current_period_end: Math.floor(T("2026-09-01T00:00:00Z").getTime() / 1000),
          trial_end: null,
        };
      },
    },
  });

  const cancel = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.maya}/cancel`,
    headers: auth(),
    payload: {},
  });
  assert.equal(cancel.statusCode, 200, cancel.body);
  assert.equal(cancel.json().status, "cancel_scheduled");
  assert.equal(cancel.json().cancelAtPeriodEnd, true);
  assert.equal(cancel.json().effectiveAt, T("2026-09-01T00:00:00Z").toISOString());
  assert.deepEqual(stripeCalls, [{ id: `sub_${L.maya.slice(-2)}`, flag: true }]);
  // Access + position are untouched until the provider confirms the end.
  const mayaRow = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.maya)!;
  assert.equal(mayaRow.status, "active");
  assert.equal(mayaRow.cancelAtPeriodEnd, true);
  assert.equal(positions(db)[0].learnerId, L.maya);

  const restore = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.maya}/restore`,
    headers: auth(),
    payload: {},
  });
  assert.equal(restore.statusCode, 200);
  assert.equal(restore.json().status, "restored");
  assert.equal(mayaRow.cancelAtPeriodEnd, false);
  assert.deepEqual(stripeCalls[1], { id: `sub_${L.maya.slice(-2)}`, flag: false });
  await app.close();
});

/* ─────────── screen 07: sponsored-access provider transitions ───────────── */

test("provider-transition accepts family-svc as a verified service caller (F2 payer change) and refuses every other service identity", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  db.seed(learners, [
    ...db.rows(learners),
    { id: L.sam, tenantId: TENANT, parentId: OWNER, userId: null, name: "Sam" },
  ]);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const app = await householdApp(db);
  setStripeClientForTests({
    subscriptions: {
      cancel: async (id: string) => ({ id, status: "canceled" }),
    },
  });
  const url = `/api/billing/learners/${L.sam}/provider-transition`;
  const familyHeaders = (tenantId: string, idempotencyKey: string) =>
    internalServiceHeaders({ serviceName: "family-svc", audience: "billing-svc", tenantId, idempotencyKey });

  // A presented-but-wrong token never falls through to the human path.
  const badToken = await app.inject({
    method: "POST",
    url,
    headers: { ...familyHeaders(TENANT, "t1:plan_assignment_transitioned"), "x-service-token": "not-the-token" },
    payload: { to: "sponsor:district" },
  });
  assert.equal(badToken.statusCode, 401, badToken.body);
  assert.equal(badToken.json().code, "SERVICE_TOKEN_INVALID");

  // Only family-svc may drive a transition.
  const otherService = await app.inject({
    method: "POST",
    url,
    headers: internalServiceHeaders({ serviceName: "learning-svc", audience: "billing-svc", tenantId: TENANT }),
    payload: { to: "sponsor:district" },
  });
  assert.equal(otherService.statusCode, 403, otherService.body);
  assert.equal(otherService.json().code, "SERVICE_NOT_ALLOWED");

  // The audience is checked: a token minted for another service is refused.
  const wrongAudience = await app.inject({
    method: "POST",
    url,
    headers: internalServiceHeaders({ serviceName: "family-svc", audience: "identity-svc", tenantId: TENANT }),
    payload: { to: "sponsor:district" },
  });
  assert.equal(wrongAudience.statusCode, 401, wrongAudience.body);

  // A service is held to the tenant it declares — never another family's learner.
  const wrongTenant = await app.inject({
    method: "POST",
    url,
    headers: familyHeaders("dddddddd-4444-4444-8444-444444444444", "t1:plan_assignment_transitioned"),
    payload: { to: "sponsor:district" },
  });
  assert.equal(wrongTenant.statusCode, 403, wrongTenant.body);
  assert.equal(wrongTenant.json().code, "ADMIN_TENANT_MISMATCH");

  // No tenant declared at all is a malformed service call.
  const noTenant = await app.inject({
    method: "POST",
    url,
    headers: internalServiceHeaders({ serviceName: "family-svc", audience: "billing-svc" }),
    payload: { to: "sponsor:district" },
  });
  assert.equal(noTenant.statusCode, 400, noTenant.body);
  assert.equal(noTenant.json().code, "TENANT_REQUIRED");

  // The authorised call applies exactly the same money write the admin path does.
  const ok = await app.inject({
    method: "POST",
    url,
    headers: familyHeaders(TENANT, "t1:plan_assignment_transitioned"),
    payload: { to: "sponsor:district" },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().fromProviderOwnership, "aivo:household");
  assert.equal(ok.json().toProviderOwnership, "sponsor:district");
  const samRow = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.sam)!;
  assert.equal(samRow.fundingSource, "district");
  assert.equal(samRow.netAmountCents, 0);

  // A retried commit (same idempotency key, same target) is answered with the
  // typed no-op conflict family-svc maps to "already applied" — never a second write.
  const retry = await app.inject({
    method: "POST",
    url,
    headers: familyHeaders(TENANT, "t1:plan_assignment_transitioned"),
    payload: { to: "sponsor:district" },
  });
  assert.equal(retry.statusCode, 409, retry.body);
  assert.equal(retry.json().code, "TRANSITION_NOOP");
  assert.equal(samRow.fundingSource, "district");
  await app.close();
});

test("provider-transition is admin-only and returns the before/after ladder (Sam → district, Ivy 5th → 4th)", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  db.seed(learners, [
    ...db.rows(learners),
    { id: L.sam, tenantId: TENANT, parentId: OWNER, userId: null, name: "Sam" },
  ]);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const app = await householdApp(db);

  // A parent cannot self-serve a sponsorship.
  const asParent = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.sam}/provider-transition`,
    headers: auth(),
    payload: { to: "sponsor:district" },
  });
  assert.equal(asParent.statusCode, 403);
  assert.equal(asParent.json().code, "ADMIN_ONLY");

  const adminToken = await signJWT({
    sub: "99999999-0000-4000-8000-000000000001",
    role: "PLATFORM_ADMIN",
    tenantId: TENANT,
    availableRoles: ["PLATFORM_ADMIN"],
  } as any);

  // The household must stop being charged the moment the sponsor takes over:
  // the transition ends the Stripe subscription NOW (fail closed without the
  // rail — asserted separately below).
  const stripeCancels: string[] = [];
  setStripeClientForTests({
    subscriptions: {
      cancel: async (id: string) => {
        stripeCancels.push(id);
        return { id, status: "canceled" };
      },
    },
  });

  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.sam}/provider-transition`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { to: "sponsor:district" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.fromProviderOwnership, "aivo:household");
  assert.equal(body.toProviderOwnership, "sponsor:district");
  assert.equal(body.resumeRequiresCheckout, false);
  assert.equal(body.householdTotalBeforeCents, 18395);
  // Without Sam: Maya 3999 + Leo 5099 + Zoe 2999 + Ivy (4th, 35%) 2599.
  assert.equal(body.householdTotalAfterCents, 14696);
  assert.deepEqual(stripeCancels, [`sub_${L.sam.slice(-2)}`], "the provider subscription ended NOW");
  const sam = body.rebalanced.find((r: any) => r.learnerId === L.sam);
  assert.deepEqual(
    { from: sam.fromPosition, to: sam.toPosition, toNet: sam.toNetAmountCents },
    { from: 4, to: null, toNet: null },
    "Sam leaves the paid ladder",
  );
  const ivy = body.rebalanced.find((r: any) => r.learnerId === L.ivy);
  assert.deepEqual({ from: ivy.fromPosition, to: ivy.toPosition }, { from: 5, to: 4 });

  // The subscription row is sponsored, $0 to the household, access intact,
  // and the (ended) provider subscription is detached.
  const samRow = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.sam)!;
  assert.equal(samRow.fundingSource, "district");
  assert.equal(samRow.netAmountCents, 0);
  assert.equal(samRow.status, "active");
  assert.equal(samRow.providerSubscriptionId, null);
  const samOriginalActivation = new Date(samRow.paidActivatedAt).toISOString();

  // The provider's own cancellation event for the ended subscription must
  // NOT end sponsored access (the sponsor funds it now).
  await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.sam,
    provider: "stripe",
    providerSubscriptionId: `sub_${L.sam.slice(-2)}`,
    providerSubscriptionItemId: null,
    status: "canceled",
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    eventTime: new Date(),
  });
  assert.equal(samRow.status, "active", "sponsored access survives the provider cancellation event");

  // E2: a sponsored learner cannot be double-purchased.
  await assert.rejects(
    createPricePreview(db, {
      householdId: HOUSEHOLD,
      learnerId: L.sam,
      planId: "premium",
      billingInterval: "monthly",
    }),
    (err: any) => err instanceof HouseholdBillingError && err.code === "LEARNER_SPONSORED",
  );

  // Sponsorship ends: billing is NEVER silently reactivated — the household
  // resumes through a fresh consented checkout.
  const back = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.sam}/provider-transition`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { to: "aivo:household" },
  });
  assert.equal(back.statusCode, 200, back.body);
  assert.equal(back.json().resumeRequiresCheckout, true);
  assert.equal(samRow.status, "canceled");
  assert.deepEqual(positions(db).map((p) => [p.learnerId, p.position]), [
    [L.maya, 1],
    [L.leo, 2],
    [L.zoe, 3],
    [L.ivy, 4],
  ]);

  // Re-checkout + verified activation: Sam's ORIGINAL paid activation
  // carries forward, restoring his original ranking (4th; Ivy back to 5th).
  db.rows(learnerSubscriptions).push(
    sub(L.sam, {
      planId: "premium",
      listAmountCents: 5999,
      netAmountCents: 5999,
      status: "pending_provider",
      providerSubscriptionId: null,
      providerSubscriptionItemId: null,
      paidActivatedAt: null,
    }),
  );
  await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.sam,
    provider: "stripe",
    providerSubscriptionId: "sub_sam_resub",
    providerSubscriptionItemId: "si_sam_resub",
    status: "active",
    currentPeriodStart: T("2026-08-20T00:00:00Z"),
    currentPeriodEnd: T("2026-09-20T00:00:00Z"),
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-20T00:00:00Z"),
  });
  const samResub = db
    .rows(learnerSubscriptions)
    .find((r: any) => r.providerSubscriptionId === "sub_sam_resub")!;
  assert.equal(
    new Date(samResub.paidActivatedAt).toISOString(),
    samOriginalActivation,
    "original paid activation carries forward across the sponsorship gap",
  );
  assert.deepEqual(positions(db).map((p) => [p.learnerId, p.position]), [
    [L.maya, 1],
    [L.leo, 2],
    [L.zoe, 3],
    [L.sam, 4],
    [L.ivy, 5],
  ]);

  // Fail closed: without the Stripe rail a sponsorship start on a
  // provider-attached row must not pretend (the household would keep
  // being charged).
  setStripeClientForTests(null);
  const railDown = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.maya}/provider-transition`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { to: "sponsor:district" },
  });
  assert.equal(railDown.statusCode, 503);
  assert.equal(railDown.json().code, "PROVIDER_UNCONFIGURED");

  // Cross-tenant guard: a DISTRICT_ADMIN of another tenant is refused.
  const foreignAdmin = await signJWT({
    sub: "99999999-0000-4000-8000-000000000009",
    role: "DISTRICT_ADMIN",
    tenantId: "99999999-9999-4999-8999-999999999999",
    availableRoles: ["DISTRICT_ADMIN"],
  } as any);
  const crossTenant = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.maya}/provider-transition`,
    headers: { authorization: `Bearer ${foreignAdmin}` },
    payload: { to: "sponsor:district" },
  });
  assert.equal(crossTenant.statusCode, 403);
  assert.equal(crossTenant.json().code, "ADMIN_TENANT_MISMATCH");
  await app.close();
});

/* ───────────── E3: household verification hold + E5 price state ─────────── */

test("an unverified household charges LIST, reports the held ladder, and verification applies it", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  db.rows(householdBillingAccounts)[0].status = "pending_verification";

  // Rebalance under the hold: every position prices at list.
  const held = await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  assert.equal(held.policyVersion, "household-verification-hold.v1");
  assert.ok(positions(db).every((p) => p.pct === 0));
  assert.equal(held.householdTotalCents, 3999 + 5999 + 3999 + 5999 + 3999);

  // Preview charges list but reports exactly what verification unlocks.
  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
  });
  assert.equal(preview.discountState, "held_pending_verification");
  assert.equal(preview.discountPercent, 0);
  assert.equal(preview.netAmountCents, 11900);
  assert.equal(preview.heldDiscountPercent, 40); // 6th paid learner
  assert.equal(preview.heldDiscountAmountCents, 4760);

  // Summary: price state + the held monthly savings for the banner.
  const summary = (await buildHouseholdSummary(db, HOUSEHOLD))!;
  assert.equal(summary.priceState, "held_pending_verification");
  assert.equal(summary.heldMonthlySavingsCents, 5600);

  // Admin verification flips the account and applies the ladder.
  const app = await householdApp(db);
  const adminToken = await signJWT({
    sub: "99999999-0000-4000-8000-000000000002",
    role: "PLATFORM_ADMIN",
    tenantId: TENANT,
    availableRoles: ["PLATFORM_ADMIN"],
  } as any);
  const asParent = await app.inject({
    method: "POST",
    url: `/api/billing/households/${HOUSEHOLD}/verify`,
    headers: auth(),
    payload: {},
  });
  assert.equal(asParent.statusCode, 403);
  const verified = await app.inject({
    method: "POST",
    url: `/api/billing/households/${HOUSEHOLD}/verify`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {},
  });
  assert.equal(verified.statusCode, 200, verified.body);
  assert.equal(verified.json().appliedMonthlySavingsCents, 5600);
  assert.equal(verified.json().policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
  assert.deepEqual(
    positions(db).map((p) => [p.learnerId, p.pct]),
    [
      [L.maya, 0],
      [L.leo, 15],
      [L.zoe, 25],
      [L.sam, 35],
      [L.ivy, 40],
    ],
  );
  // The hold-period ledger rows survive, expired, under the hold version —
  // the retroactive credit is auditable.
  const heldHistory = db
    .rows(householdDiscountAllocations)
    .filter((r: any) => r.expiresAt != null && r.policyVersion === "household-verification-hold.v1");
  assert.equal(heldHistory.length, 5);
  await app.close();
});

test("summary priceState: pending provider confirmation → provider_reconciling; store rows carry ownership", async () => {
  const db = seedRivera(makeHouseholdDb());
  db.rows(learnerSubscriptions).push(
    sub(L.newbie, {
      status: "pending_provider",
      provider: "stripe",
      providerSubscriptionId: null,
      providerSubscriptionItemId: null,
      paidActivatedAt: null,
    }),
  );
  const appleRow = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.leo)!;
  appleRow.provider = "apple";
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });

  const summary = (await buildHouseholdSummary(db, HOUSEHOLD))!;
  assert.equal(summary.priceState, "provider_reconciling");
  const pending = summary.subscriptions.find((r) => r.learnerId === L.newbie)!;
  // Awaiting confirmation: no position, excluded from the household total.
  assert.equal(pending.paidLearnerPosition, null);
  assert.equal(
    summary.householdTotalCents,
    summary.subscriptions
      .filter((r) => r.paidLearnerPosition != null)
      .reduce((s, r) => s + r.netAmountCents, 0),
  );
  assert.equal(summary.subscriptions.find((r) => r.learnerId === L.maya)!.providerOwnership, "aivo:household");
  assert.equal(summary.subscriptions.find((r) => r.learnerId === L.leo)!.providerOwnership, "apple");
});

/* ───────────────────────── redteam regression fixes ─────────────────────── */

test("one trial per household: any prior provider-attached subscription disqualifies (cancel/re-add mints no new trial)", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(billingPriceSnapshots, []);
  db.seed(householdDiscountAllocations, []);
  // Prior CANCELED subscription that once reached the provider.
  db.seed(learnerSubscriptions, [
    sub(L.maya, { status: "canceled", providerSubscriptionId: "sub_old", providerSubscriptionItemId: "si_old" }),
  ]);
  seedLearnerRows(db);
  const app = await householdApp(db);
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_t30_test";
  const created: any[] = [];
  setStripeClientForTests({
    checkout: {
      sessions: {
        create: async (params: any) => (created.push(params), { id: "cs_retrial", url: "https://checkout.stripe.test/x" }),
      },
    },
  });
  const preview = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/price-preview`,
    headers: auth(),
    payload: { planId: "pro", billingInterval: "monthly" },
  });
  const checkout = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${L.newbie}/checkout`,
    headers: auth(),
    payload: { previewId: preview.json().previewId, termsAccepted: true },
  });
  assert.equal(checkout.statusCode, 200, checkout.body);
  assert.equal(created.length, 1);
  assert.equal(
    created[0].subscription_data?.trial_period_days,
    undefined,
    "no fresh trial after a prior provider subscription in the household",
  );
  assert.equal(created[0].payment_method_collection, "always");
  await app.close();
});

test("a learner paying through the LEGACY pipeline cannot be double-purchased on the household rail", async () => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  db.seed(learnerPlanAssignments, [
    {
      id: "lpa-newbie",
      learnerId: L.newbie,
      tenantId: TENANT,
      accountOwnerId: OWNER,
      planId: "pro",
      status: "active",
      sponsorshipType: "consumer",
      createdAt: T("2026-05-01T00:00:00Z"),
    },
  ]);
  await assert.rejects(
    createPricePreview(db, {
      householdId: HOUSEHOLD,
      learnerId: L.newbie,
      planId: "pro",
      billingInterval: "monthly",
    }),
    (err: any) => err.code === "DUPLICATE_SUBSCRIPTION",
  );
  // Enterprise-sponsored legacy assignment → E2, not E1.
  db.rows(learnerPlanAssignments)[0].sponsorshipType = "enterprise";
  db.rows(learnerPlanAssignments)[0].planId = "enterprise";
  await assert.rejects(
    createPricePreview(db, {
      householdId: HOUSEHOLD,
      learnerId: L.newbie,
      planId: "pro",
      billingInterval: "monthly",
    }),
    (err: any) => err.code === "LEARNER_SPONSORED",
  );
});

test("local wall-clock writes never mask newer provider events (provider clock, not updatedAt)", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(householdDiscountAllocations, []);
  db.seed(learnerSubscriptions, [
    sub(L.maya, {
      cancelAtPeriodEnd: true,
      lastProviderEventAt: T("2026-08-10T00:00:00Z"),
      updatedAt: T("2026-08-10T00:00:00Z"),
    }),
  ]);
  const row = db.rows(learnerSubscriptions)[0];
  // A LOCAL write (e.g. a rebalance net-mirror) bumps updatedAt past the
  // upcoming provider event's creation time…
  row.updatedAt = T("2026-08-20T00:00:00Z");
  // …but the provider's newer state (portal restore at T15) must still apply.
  await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.maya,
    provider: "stripe",
    providerSubscriptionId: row.providerSubscriptionId,
    providerSubscriptionItemId: row.providerSubscriptionItemId,
    status: "active",
    currentPeriodStart: T("2026-08-15T00:00:00Z"),
    currentPeriodEnd: T("2026-09-15T00:00:00Z"),
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-15T00:00:00Z"),
  });
  assert.equal(row.cancelAtPeriodEnd, false, "the portal restore applied");
  assert.equal(row.lastProviderEventAt.toISOString(), T("2026-08-15T00:00:00Z").toISOString());
  // A genuinely OLDER provider event still no-ops.
  await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.maya,
    provider: "stripe",
    providerSubscriptionId: row.providerSubscriptionId,
    providerSubscriptionItemId: row.providerSubscriptionItemId,
    status: "canceled",
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-12T00:00:00Z"),
  });
  assert.equal(row.status, "active", "older redelivery never regresses provider state");
});

test("a provider price swap (portal plan change) syncs plan/interval/list onto the canonical row", async () => {
  process.env.STRIPE_PRICE_PREMIUM = "price_premium_sync_test";
  const db = seedRivera(makeHouseholdDb());
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const zoe = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.zoe)!;
  assert.equal(zoe.planId, "pro");
  await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.zoe,
    provider: "stripe",
    providerSubscriptionId: zoe.providerSubscriptionId,
    providerSubscriptionItemId: zoe.providerSubscriptionItemId,
    status: "active",
    currentPeriodStart: T("2026-08-15T00:00:00Z"),
    currentPeriodEnd: T("2026-09-15T00:00:00Z"),
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-15T00:00:00Z"),
    providerPriceId: "price_premium_sync_test",
    providerPriceInterval: "month",
  });
  assert.equal(zoe.planId, "premium");
  assert.equal(zoe.billingInterval, "monthly");
  assert.equal(zoe.listAmountCents, 14999);
  // Rebalanced on the NEW list: still 3rd (25%) → 11249 on Premium's price.
  const zoePos = positions(db).find((p) => p.learnerId === L.zoe)!;
  assert.deepEqual({ pct: zoePos.pct, net: zoePos.net }, { pct: 25, net: 11249 });
  delete process.env.STRIPE_PRICE_PREMIUM;
});

test("an orphaned charge (checkout canceled locally, payment completed anyway) is recorded, never dropped", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(householdDiscountAllocations, []);
  db.seed(learnerSubscriptions, [
    sub(L.maya, {
      status: "canceled",
      providerSubscriptionId: null,
      providerSubscriptionItemId: null,
      paidActivatedAt: null,
    }),
  ]);
  const result = await reconcileHouseholdSubscriptionFromProvider(db, {
    householdId: HOUSEHOLD,
    learnerId: L.maya,
    provider: "stripe",
    providerSubscriptionId: "sub_orphan",
    providerSubscriptionItemId: "si_orphan",
    status: "active",
    currentPeriodStart: T("2026-08-15T00:00:00Z"),
    currentPeriodEnd: T("2026-09-15T00:00:00Z"),
    cancelAtPeriodEnd: false,
    eventTime: T("2026-08-15T00:00:00Z"),
  });
  assert.ok(result, "the verified charge attaches to the abandoned row");
  const row = db.rows(learnerSubscriptions)[0];
  assert.equal(row.status, "active");
  assert.equal(row.providerSubscriptionId, "sub_orphan");
  assert.equal(db.rows(learnerSubscriptions).length, 1, "no duplicate row");
});

test("estimate-only previews persist nothing and cannot be checked out", async () => {
  const db = seedRivera(makeHouseholdDb());
  const est = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "monthly",
    estimateOnly: true,
  });
  assert.equal(est.previewId, "");
  assert.equal(est.netAmountCents, 7140);
  assert.equal(db.rows(billingPriceSnapshots).length, 0, "nothing persisted");
});

test("household totals are bucketed per billing interval — never one mislabeled number", async () => {
  const db = makeHouseholdDb();
  subSeq = 0;
  db.seed(householdBillingAccounts, [household()]);
  db.seed(householdDiscountAllocations, []);
  db.seed(learnerSubscriptions, [
    sub(L.maya, { paidActivatedAt: T("2026-01-01T00:00:00Z") }), // Pro monthly, pos 1 → 3999
    sub(L.leo, {
      billingInterval: "annual",
      listAmountCents: 39990,
      netAmountCents: 39990,
      paidActivatedAt: T("2026-02-01T00:00:00Z"),
    }), // Pro annual, pos 2 → 15% of 39990 = 5999 off → 33991
  ]);
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const summary = (await buildHouseholdSummary(db, HOUSEHOLD))!;
  assert.equal(summary.householdTotalCents, 3999, "monthly bucket only");
  assert.equal(summary.annualHouseholdTotalCents, 33991, "annual bucket apart");

  const preview = await createPricePreview(db, {
    householdId: HOUSEHOLD,
    learnerId: L.newbie,
    planId: "pro",
    billingInterval: "annual",
    estimateOnly: true,
  });
  assert.equal(preview.currentHouseholdTotalCents, 3999);
  assert.equal(preview.currentHouseholdAnnualTotalCents, 33991);
  // 3rd paid learner, annual Pro: 25% of 119000 → 29750 → 89250.
  assert.equal(preview.projectedHouseholdTotalCents, 3999, "monthly bucket untouched by an annual add");
  assert.equal(preview.projectedHouseholdAnnualTotalCents, 33991 + 89250);
});

test("cancellation preview under a verification hold prices at LIST (never a ladder the household isn't charged)", async () => {
  const db = seedRivera(makeHouseholdDb());
  db.rows(householdBillingAccounts)[0].status = "pending_verification";
  await rebalanceHousehold(db, { householdId: HOUSEHOLD, reason: "activation" });
  const leoSub = db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.leo)!;
  const preview = await buildCancellationPreview(db, {
    householdId: HOUSEHOLD,
    learnerSubscriptionId: leoSub.id,
  });
  assert.equal(preview.policyVersion, "household-verification-hold.v1");
  assert.equal(preview.currentNetAmountCents, 5999, "Leo's charged (list) amount, not a held ladder net");
  assert.equal(preview.currentHouseholdTotalCents, 3999 + 5999 + 3999 + 5999 + 3999);
});

test("GET /api/billing/plans serves the ladder through the SAME rollout flag pricing honors", async () => {
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, makeHouseholdDb());
  await app.ready();
  const on = await app.inject({ method: "GET", url: "/api/billing/plans" });
  assert.equal(on.json().householdDiscountPolicy.version, HOUSEHOLD_DISCOUNT_POLICY_VERSION);

  process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "false";
  const off = await app.inject({ method: "GET", url: "/api/billing/plans" });
  assert.equal(
    off.json().householdDiscountPolicy.version,
    "household-flat-list.v1",
    "the pricing page never advertises a ladder checkout won't grant",
  );
  process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "true";
  await app.close();
});

test("P12: GET /api/billing/plans serves annualCheckoutAvailable from the configured annual prices", async () => {
  const saved = {
    pro: process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30,
    premium: process.env.STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30,
  };
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, makeHouseholdDb());
  await app.ready();
  const flags = async () => {
    const res = await app.inject({ method: "GET", url: "/api/billing/plans" });
    return Object.fromEntries(
      (res.json().plans as Array<{ id: string; annualCheckoutAvailable: boolean }>).map((p) => [
        p.id,
        p.annualCheckoutAvailable,
      ]),
    );
  };
  try {
    delete process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30;
    delete process.env.STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30;
    assert.deepEqual(await flags(), { free: false, pro: false, premium: false, enterprise: false });

    // Setting the prices turns the option on with no code change (read per request).
    process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30 = "price_test_pro_annual_p12";
    assert.deepEqual(await flags(), { free: false, pro: true, premium: false, enterprise: false });
    process.env.STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30 = "price_test_premium_annual_p12";
    assert.deepEqual(await flags(), { free: false, pro: true, premium: true, enterprise: false });
  } finally {
    for (const [plan, v] of Object.entries(saved)) {
      const name = plan === "pro" ? "STRIPE_PRICE_PRO_ANNUAL_TRIAL30" : "STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30";
      if (v === undefined) delete process.env[name];
      else process.env[name] = v;
    }
    await app.close();
  }
});

/* ───────────────── P0: learnerCount can never be a quantity ─────────────── */

test("consumer plan checkout rejects learnerCount greater than 1 (P0)", async () => {
  const db = makeHouseholdDb();
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, db);
  await app.ready();
  for (const learnerCount of [2, 3, 10]) {
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: auth(),
      payload: { tenantId: TENANT, planId: "pro", termsAccepted: true, learnerCount },
    });
    assert.equal(res.statusCode, 400, `learnerCount ${learnerCount} must be rejected`);
  }
  // The literal 1 stays accepted for legacy clients (503 here only because
  // Stripe is unconfigured — validation passed).
  setStripeClientForTests(null);
  delete process.env.STRIPE_PRICE_PRO;
  const ok = await app.inject({
    method: "POST",
    url: "/api/billing/checkout/session",
    headers: auth(),
    payload: { tenantId: TENANT, planId: "pro", termsAccepted: true, learnerCount: 1 },
  });
  assert.notEqual(ok.statusCode, 400);
  await app.close();
});

/* ───────────────────────── migration dry-run report ─────────────────────── */

test("migration dry-run maps each paid assignment to one LearnerSubscription and reports exceptions", async () => {
  const db = makeHouseholdDb();
  db.seed(subscriptions, []);
  db.seed(learnerPlanAssignments, [
    // A two-learner household: positions 1 and 2 under the policy.
    {
      id: "a-1",
      learnerId: L.maya,
      accountOwnerId: OWNER,
      tenantId: TENANT,
      planId: "pro",
      status: "active",
      sponsorshipType: "consumer",
      subscriptionId: "dbsub-1",
      subscriptionItemId: "si_1",
      effectiveAt: T("2026-01-01T00:00:00Z"),
      createdAt: T("2026-01-01T00:00:00Z"),
    },
    {
      id: "a-2",
      learnerId: L.leo,
      accountOwnerId: OWNER,
      tenantId: TENANT,
      planId: "premium",
      status: "active",
      sponsorshipType: "consumer",
      subscriptionId: "dbsub-2",
      subscriptionItemId: "si_2",
      effectiveAt: T("2026-02-01T00:00:00Z"),
      createdAt: T("2026-02-01T00:00:00Z"),
    },
    // Missing ownership: NEVER inferred — exception.
    {
      id: "a-3",
      learnerId: L.zoe,
      accountOwnerId: null,
      tenantId: TENANT,
      planId: "pro",
      status: "active",
      sponsorshipType: "consumer",
      effectiveAt: T("2026-03-01T00:00:00Z"),
      createdAt: T("2026-03-01T00:00:00Z"),
    },
    // Two learners sharing one provider subscription without distinct
    // items (the sold-quantity defect): exception, never auto-split.
    {
      id: "a-4",
      learnerId: L.sam,
      accountOwnerId: "11111111-aaaa-4aaa-8aaa-111111111111",
      tenantId: TENANT,
      planId: "pro",
      status: "active",
      sponsorshipType: "consumer",
      subscriptionId: "dbsub-shared",
      subscriptionItemId: null,
      effectiveAt: T("2026-04-01T00:00:00Z"),
      createdAt: T("2026-04-01T00:00:00Z"),
    },
    {
      id: "a-5",
      learnerId: L.ivy,
      accountOwnerId: "11111111-aaaa-4aaa-8aaa-111111111111",
      tenantId: TENANT,
      planId: "pro",
      status: "active",
      sponsorshipType: "consumer",
      subscriptionId: "dbsub-shared",
      subscriptionItemId: null,
      effectiveAt: T("2026-04-02T00:00:00Z"),
      createdAt: T("2026-04-02T00:00:00Z"),
    },
    // Enterprise-sponsored: excluded entirely (not an exception).
    {
      id: "a-6",
      learnerId: L.newbie,
      accountOwnerId: OWNER,
      tenantId: TENANT,
      planId: "enterprise",
      status: "active",
      sponsorshipType: "enterprise",
      effectiveAt: T("2026-05-01T00:00:00Z"),
      createdAt: T("2026-05-01T00:00:00Z"),
    },
  ]);

  const report = await buildHouseholdMigrationDryRun(db);
  assert.equal(report.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);

  // Exceptions: missing owner + the two shared-subscription learners.
  assert.deepEqual(
    report.exceptions.map((e) => [e.reason, e.assignmentId]).sort(),
    [
      ["missing_owner", "a-3"],
      ["shared_provider_subscription", "a-4"],
      ["shared_provider_subscription", "a-5"],
    ],
  );

  // The clean household migrates 1:1 — never collapsed into one entitlement.
  const clean = report.households.find((h) => h.accountOwnerId === OWNER)!;
  assert.equal(clean.learners.length, 2);
  assert.deepEqual(
    clean.learners.map((l) => ({
      learnerId: l.learnerId,
      old: l.oldAmountCents,
      neu: l.newAmountCents,
      pos: l.paidLearnerPosition,
      pct: l.discountPercent,
    })),
    [
      { learnerId: L.maya, old: 11900, neu: 11900, pos: 1, pct: 0 },
      { learnerId: L.leo, old: 14999, neu: 12749, pos: 2, pct: 15 },
    ],
  );
  assert.equal(clean.householdTotalBeforeCents, 26899);
  assert.equal(clean.householdTotalAfterCents, 24649);
  assert.equal(report.totals.totalMonthlySavingsCents >= 2250, true);

  // Grandfathering keeps contractual prices.
  const gf = await buildHouseholdMigrationDryRun(db, { grandfatherOwnerIds: [OWNER] });
  const gfHouse = gf.households.find((h) => h.accountOwnerId === OWNER)!;
  assert.ok(gfHouse.learners.every((l) => l.newAmountCents === l.oldAmountCents));
  assert.ok(gfHouse.learners.every((l) => l.grandfathered));
});

test("a downgrade opens a confirmation for only this learner's subscription item", async (t) => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  db.rows(learnerSubscriptions).find((r: any) => r.learnerId === L.maya)!.planId = "premium";
  const app = await householdApp(db);
  t.after(() => app.close());
  const prior = {
    price: process.env.STRIPE_PRICE_PRO, trial: process.env.STRIPE_PRICE_PRO_TRIAL30,
    url: process.env.STRIPE_CUSTOMER_PORTAL_RETURN_URL,
  };
  process.env.STRIPE_PRICE_PRO = "price_pro_selected";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_selected_trial";
  process.env.STRIPE_CUSTOMER_PORTAL_RETURN_URL = "https://billing.example.test/parent/billing";
  t.after(() => {
    for (const [key, val] of Object.entries({ STRIPE_PRICE_PRO: prior.price, STRIPE_PRICE_PRO_TRIAL30: prior.trial, STRIPE_CUSTOMER_PORTAL_RETURN_URL: prior.url })) {
      if (val === undefined) delete process.env[key]; else process.env[key] = val;
    }
  });
  let referencedLearner = L.maya;
  const flows: any[] = [];
  setStripeClientForTests({
    subscriptions: { retrieve: async (id: string) => ({
      id, customer: "cus_owner", status: "active", items: { data: [{ id: "si_01", quantity: 1,
        price: { recurring: { interval: "month", interval_count: 1 } } }] },
      metadata: id === "sub_legacy" ? {} : { aivo_learner_id: referencedLearner, aivo_household_id: HOUSEHOLD },
    }) },
    billingPortal: { sessions: { create: async (p: any) => { flows.push(p); return { url: "https://billing.stripe.test/confirm" }; } } },
  });
  const send = () => app.inject({ method: "POST", url: `/api/billing/learners/${L.maya}/downgrade`,
    headers: { authorization: `Bearer ${parentToken}` }, payload: {} });
  assert.equal((await send()).statusCode, 200);
  assert.equal(flows[0].flow_data.subscription_update_confirm.subscription, "sub_01");
  assert.equal(flows[0].flow_data.subscription_update_confirm.items[0].id, "si_01");
  assert.equal(db.rows(learnerSubscriptions)[0].planId, "premium", "confirmation and webhook are required");
  referencedLearner = L.leo;
  assert.equal((await send()).statusCode, 409);
  assert.equal(flows.length, 1, "a stale provider binding cannot open another learner's subscription");
  db.seed(learnerSubscriptions, []);
  db.seed(subscriptions, [{ id: "legacy", tenantId: TENANT, userId: OWNER, plan: "family",
    provider: "stripe", stripeStatus: "active", stripeSubscriptionId: "sub_legacy", stripeCustomerId: "cus_owner" }]);
  assert.equal((await send()).statusCode, 409, "an unassigned tenant plan with siblings is ambiguous");
  db.seed(learners, [{ id: L.maya, tenantId: TENANT, parentId: OWNER, name: "Maya" }]);
  const grandfathered = await send();
  assert.equal(grandfathered.statusCode, 200, grandfathered.body);
  assert.equal(flows[1].flow_data.subscription_update_confirm.subscription, "sub_legacy");
});

test("erasure stops only the selected Stripe item and preserves the sibling on retry", async (t) => {
  const db = seedRivera(makeHouseholdDb());
  seedLearnerRows(db);
  const app = await householdApp(db); t.after(() => app.close());
  const active = new Set(["si_01", "si_02"]);
  const stopped: string[] = [];
  setStripeClientForTests({
    subscriptions: { retrieve: async () => ({ id: "sub_01", status: "active", metadata: {},
      items: { has_more: false, data: [...active].map((id) => ({ id, quantity: 1 })) } }) },
    subscriptionItems: {
      del: async (id: string) => { active.delete(id); stopped.push(id); return { deleted: true }; },
      retrieve: async () => { throw Object.assign(new Error("absent"), { code: "resource_missing" }); },
    },
  });
  const payload = { tenantId: TENANT, requesterId: OWNER, learnerId: L.maya, requestId: "erasure-001" };
  const call = (serviceName: string) => app.inject({ method: "POST", url: "/api/billing/internal/learner-deletion/cancel",
    headers: internalServiceHeaders({ serviceName, audience: "billing-svc", tenantId: TENANT }), payload });
  assert.equal((await call("family-svc")).statusCode, 403);
  for (let i = 0; i < 2; i++) {
    const res = await call("data-governance-svc");
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { status: "cancelled", stores: [], requestId: "erasure-001" });
  }
  assert.deepEqual(stopped, ["si_01"]);
  assert.deepEqual([...active], ["si_02"]);
});

test("account erasure combines an owned legacy Stripe plan and store notice without cancelling the store", async (t) => {
  const db = makeHouseholdDb();
  db.seed(subscriptions, [
    { id: "one", tenantId: TENANT, userId: OWNER, plan: "family", provider: "stripe", stripeStatus: "active", stripeSubscriptionId: "sub_owner" },
    { id: "two", tenantId: TENANT, userId: OWNER, plan: "pro", provider: "apple", stripeStatus: "active" },
    { id: "three", tenantId: TENANT, userId: "other", plan: "premium", provider: "stripe", stripeStatus: "active", stripeSubscriptionId: "sub_other" },
  ]);
  const stopped: string[] = [];
  setStripeClientForTests({ subscriptions: {
    retrieve: async (id: string) => ({ id, metadata: {}, status: "active" }),
    cancel: async (id: string) => { stopped.push(id); return { id, status: "canceled" }; },
  } });
  const app = await householdApp(db); t.after(() => app.close());
  const res = await app.inject({ method: "POST", url: "/api/billing/internal/learner-deletion/cancel",
    headers: internalServiceHeaders({ serviceName: "data-governance-svc", audience: "billing-svc", tenantId: TENANT }),
    payload: { tenantId: TENANT, requesterId: OWNER, learnerId: null, requestId: "erasure-002" } });
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json(), { status: "store_managed", stores: ["apple"], requestId: "erasure-002" });
  assert.deepEqual(stopped, ["sub_owner"]);
});

test("an ambiguous pre-household charge is held for review before child erasure", async (t) => {
  const db = makeHouseholdDb();
  seedLearnerRows(db);
  db.seed(subscriptions, [{ id: "legacy", tenantId: TENANT, userId: OWNER, plan: "family",
    provider: "stripe", stripeStatus: "active", stripeSubscriptionId: "sub_legacy" }]);
  const app = await householdApp(db); t.after(() => app.close());
  setStripeClientForTests({ subscriptions: { retrieve: async () => ({ metadata: {} }) } });
  const res = await app.inject({ method: "POST", url: "/api/billing/internal/learner-deletion/cancel",
    headers: internalServiceHeaders({ serviceName: "data-governance-svc", audience: "billing-svc", tenantId: TENANT }),
    payload: { tenantId: TENANT, requesterId: OWNER, learnerId: L.maya, requestId: "erasure-003" } });
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().code, "BILLING_REVIEW_REQUIRED");
});
