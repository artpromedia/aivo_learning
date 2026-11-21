/**
 * The learner's purchased offer version, against a real database.
 *
 *   - a renewal after the offer on sale changes leaves a subscriber on the
 *     offer they bought (the stamp used to be rewritten on every event);
 *   - a new purchase is stamped with the offer of its billed Price;
 *   - rolling the offer on sale back does not move a family-offer purchase;
 *   - the plan route prices each learner from their own offer, and two
 *     siblings can sit on different offers;
 *   - a second parent reads the same plan and weekly balance, and cannot
 *     manage the plan;
 *   - an unregistered stamp is listed for reconciliation and backfilled from
 *     the purchase record, never from the offer on sale.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  FAMILY_OFFER_2026_11_VERSION as NEW,
} from "@aivo/billing-entitlements";

const SKIP = !process.env.DATABASE_URL;

const ENV_NAMES = [
  "AIVO_CONSUMER_OFFER_VERSION",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO_2026_11",
  "STRIPE_PRICE_PREMIUM_2026_11",
] as const;
let saved: Record<string, string | undefined> = {};

let app: any;
let db: any;
let schema: any;
let tenantId: string;
let parentId: string;
let coParentId: string;
let outsiderParentId: string;
const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

async function token(sub: string, role: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, email: `${sub.slice(0, 8)}@offer.test.local`, tenantId, name: role } as any);
}

async function newLearner(name: string): Promise<string> {
  const [u] = await db
    .insert(schema.users)
    .values({ tenantId, name, role: "LEARNER", email: `${name}-${stamp}@offer.test.local`, emailVerified: true })
    .returning();
  const [l] = await db
    .insert(schema.learners)
    .values({ tenantId, userId: u.id, parentId, name })
    .returning();
  return l.id as string;
}

async function reconcile(learnerId: string, item: string, plan: string, priceId: string | null) {
  const { reconcileLearnerAssignment } = await import("../src/lib/learner-assignments.js");
  const { resolveStripePrice } = await import("../src/lib/stripe.js");
  return reconcileLearnerAssignment(db, {
    learnerId,
    tenantId,
    accountOwnerId: parentId,
    plan,
    stripeStatus: "active",
    subscriptionItemId: item,
    currentPeriodStart: new Date("2026-11-21T00:00:00Z"),
    currentPeriodEnd: new Date("2026-12-21T00:00:00Z"),
    cancelAtPeriodEnd: false,
    offerVersion: resolveStripePrice(priceId)?.offerVersion ?? null,
  });
}

async function storedVersion(learnerId: string): Promise<string> {
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(schema.learnerPlanAssignments)
    .where(eq(schema.learnerPlanAssignments.learnerId, learnerId));
  return row.planVersion as string;
}

async function getPlan(learnerId: string, sub: string, role = "PARENT") {
  return app.inject({
    method: "GET",
    url: `/api/billing/learners/${learnerId}/plan`,
    headers: { authorization: `Bearer ${await token(sub, role)}` },
  });
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  schema = await import("@aivo/db");
  const { registerLearnerBillingRoutes } = await import("../src/routes/learner-billing.js");
  db = schema.createDb(process.env.DATABASE_URL!);
  const [t] = await db.insert(schema.tenants).values({ name: `offer-${stamp}`, type: "B2C_FAMILY" }).returning();
  tenantId = t.id as string;
  const mk = async (label: string) => {
    const [u] = await db
      .insert(schema.users)
      .values({ tenantId, name: label, role: "PARENT", email: `${label}-${stamp}@offer.test.local`, emailVerified: true })
      .returning();
    return u.id as string;
  };
  parentId = await mk("owner");
  coParentId = await mk("coparent");
  outsiderParentId = await mk("outsider");
  app = Fastify();
  registerLearnerBillingRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  if (db) await schema.closeDb(db);
});

beforeEach(() => {
  saved = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  for (const n of ENV_NAMES) delete process.env[n];
  process.env.STRIPE_PRICE_PRO = `price_base_pro_${stamp}`;
  process.env.STRIPE_PRICE_PREMIUM = `price_base_premium_${stamp}`;
  process.env.STRIPE_PRICE_PRO_2026_11 = `price_new_pro_${stamp}`;
  process.env.STRIPE_PRICE_PREMIUM_2026_11 = `price_new_premium_${stamp}`;
});
afterEach(() => {
  for (const n of ENV_NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

test("an existing subscriber keeps the offer they bought through renewals and an offer change", { skip: SKIP }, async () => {
  const learnerId = await newLearner("existing-pro");
  await reconcile(learnerId, `si_existing_${stamp}`, "pro", process.env.STRIPE_PRICE_PRO!);
  assert.equal(await storedVersion(learnerId), BASE);

  // The family offer goes on sale. The subscriber's renewal arrives on the
  // same baseline Price…
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  await reconcile(learnerId, `si_existing_${stamp}`, "pro", process.env.STRIPE_PRICE_PRO!);
  assert.equal(await storedVersion(learnerId), BASE);
  // …and a replay whose record names no offer at all changes nothing either.
  await reconcile(learnerId, `si_existing_${stamp}`, "pro", null);
  assert.equal(await storedVersion(learnerId), BASE);

  const res = await getPlan(learnerId, parentId);
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.offerVersion, BASE);
  assert.equal(body.offerVersionBasis, "stamped");
  assert.equal(body.priceLabel, "$39.99/learner/month");
  assert.equal(body.amountCents, 3999);
  // The seats and allowances they bought, not the offer on sale's.
  assert.deepEqual(body.collaborationLimits, { parent: 1, caregiver: 1, therapist: 1, teacher: 1 });
  assert.equal(body.homeworkHelper.access, "unlimited");
  assert.equal(body.needsReconciliation, false);
});

test("a new purchase is stamped with the offer of its Price; siblings can hold different offers", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const older = await newLearner("sibling-baseline");
  const younger = await newLearner("sibling-family");
  await reconcile(older, `si_older_${stamp}`, "premium", process.env.STRIPE_PRICE_PREMIUM!);
  await reconcile(younger, `si_younger_${stamp}`, "pro", process.env.STRIPE_PRICE_PRO_2026_11!);
  assert.equal(await storedVersion(older), BASE);
  assert.equal(await storedVersion(younger), NEW);

  const a = (await getPlan(older, parentId)).json();
  const b = (await getPlan(younger, parentId)).json();
  assert.deepEqual([a.planId, a.amountCents, a.offerVersion], ["premium", 5999, BASE]);
  assert.deepEqual([b.planId, b.amountCents, b.offerVersion], ["pro", 11900, NEW]);
  assert.equal(b.priceLabel, "$119/learner/month");
  assert.deepEqual(b.collaborationLimits, { parent: 2, caregiver: 1, therapist: 0, teacher: 0 });
  assert.deepEqual(b.homeworkHelper, {
    access: "limited",
    monthlyActiveSeconds: 7200,
    drawsOnWeeklyLearningPool: false,
  });
  assert.deepEqual(b.parentIepReport, { access: "included", cadence: "monthly" });

  // The usage route states each learner's Homework Helper allowance from
  // their own offer: unmetered for the baseline sibling, 120 minutes a month
  // for the family-offer sibling.
  const usage = async (id: string) =>
    (
      await app.inject({
        method: "GET",
        url: `/api/billing/learners/${id}/usage`,
        headers: { authorization: `Bearer ${await token(parentId, "PARENT")}` },
      })
    ).json();
  const ua = await usage(older);
  const ub = await usage(younger);
  assert.deepEqual([ua.homeworkHelper.state, ua.homeworkHelper.metered], ["unlimited", false]);
  assert.deepEqual(
    [ub.homeworkHelper.state, ub.homeworkHelper.metered, ub.homeworkHelper.limitSeconds, ub.homeworkHelper.remainingSeconds],
    ["limited", true, 7200, 7200],
  );
  assert.ok(ub.homeworkHelper.resetsAt, "the reset is stated for a limited allowance");
  // Regular learning stays unlimited for a paid learner, separately.
  assert.equal(ub.usageLimited, false);
});

test("rolling the offer on sale back keeps honouring a family-offer purchase", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const learnerId = await newLearner("rollback-premium");
  await reconcile(learnerId, `si_rollback_${stamp}`, "premium", process.env.STRIPE_PRICE_PREMIUM_2026_11!);
  assert.equal(await storedVersion(learnerId), NEW);

  // Rollback: new sales return to the baseline offer.
  delete process.env.AIVO_CONSUMER_OFFER_VERSION;
  await reconcile(learnerId, `si_rollback_${stamp}`, "premium", process.env.STRIPE_PRICE_PREMIUM_2026_11!);
  assert.equal(await storedVersion(learnerId), NEW);
  const body = (await getPlan(learnerId, parentId)).json();
  assert.equal(body.amountCents, 14999);
  assert.deepEqual(body.collaborationLimits, { parent: 2, caregiver: 3, therapist: 1, teacher: 1 });
  assert.equal(body.homeworkHelper.access, "unlimited");
});

test("an explicit switch to another plan takes the offer of the new Price", { skip: SKIP }, async () => {
  const learnerId = await newLearner("switcher");
  await reconcile(learnerId, `si_switch_${stamp}`, "pro", process.env.STRIPE_PRICE_PRO!);
  assert.equal(await storedVersion(learnerId), BASE);
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  // The plan-change route moves the subscription item to the Premium Price
  // of the offer on sale; the webhook then reconciles from that Price.
  await reconcile(learnerId, `si_switch_${stamp}`, "premium", process.env.STRIPE_PRICE_PREMIUM_2026_11!);
  assert.equal(await storedVersion(learnerId), NEW);
  assert.equal((await getPlan(learnerId, parentId)).json().amountCents, 14999);
});

test("a Free learner follows the offer on sale", { skip: SKIP }, async () => {
  const learnerId = await newLearner("free-kid");
  const before = (await getPlan(learnerId, parentId)).json();
  assert.equal(before.planId, "free");
  assert.equal(before.offerVersion, BASE);
  assert.deepEqual(before.collaborationLimits, { parent: 1, caregiver: 0, therapist: 0, teacher: 0 });

  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const after = (await getPlan(learnerId, parentId)).json();
  assert.equal(after.offerVersion, NEW);
  assert.equal(after.offerVersionBasis, "acquisition");
  assert.deepEqual(after.collaborationLimits, { parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
  assert.equal(after.homeworkHelper.access, "unavailable");
  assert.equal(after.parentIepReport.access, "unavailable");
  assert.equal(after.amountCents, 0);
});

test("a second parent reads the same plan and weekly balance and cannot manage the plan", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const learnerId = await newLearner("shared-kid");
  // No seat yet: a parent in the same tenant is not a co-parent of this learner.
  assert.equal((await getPlan(learnerId, coParentId)).statusCode, 403);

  await db.insert(schema.learnerParents).values({
    tenantId,
    learnerId,
    userId: coParentId,
    parentEmail: `coparent-${stamp}@offer.test.local`,
    isPrimary: false,
    source: "family_invitation",
    status: "ACTIVE",
  });
  const owner = (await getPlan(learnerId, parentId)).json();
  const second = await getPlan(learnerId, coParentId);
  assert.equal(second.statusCode, 200);
  const co = second.json();
  assert.equal(co.viewerRole, "coparent");
  assert.equal(co.canManagePlan, false);
  assert.equal(owner.canManagePlan, true);
  for (const k of ["planId", "offerVersion", "priceLabel", "collaborationLimits"] as const) {
    assert.deepEqual(co[k], owner[k], k);
  }

  const usage = async (sub: string) =>
    (
      await app.inject({
        method: "GET",
        url: `/api/billing/learners/${learnerId}/usage`,
        headers: { authorization: `Bearer ${await token(sub, "PARENT")}` },
      })
    ).json();
  const [u1, u2] = [await usage(parentId), await usage(coParentId)];
  assert.equal(u1.weeklyLimitSeconds, 3600);
  // Homework Helper is reported separately from the weekly figures, and both
  // parents see the same statement of it (Free: not included).
  assert.equal(u1.homeworkHelper.state, "unavailable");
  assert.deepEqual(u2.homeworkHelper, u1.homeworkHelper);
  assert.deepEqual(
    [u2.weeklyLimitSeconds, u2.usedSeconds, u2.remainingSeconds, u2.resetsAt],
    [u1.weeklyLimitSeconds, u1.usedSeconds, u1.remainingSeconds, u1.resetsAt],
  );

  // Read-only: the second parent cannot change what is paid for.
  const put = await app.inject({
    method: "PUT",
    url: `/api/billing/learners/${learnerId}/subjects`,
    headers: { authorization: `Bearer ${await token(coParentId, "PARENT")}` },
    payload: { subjects: ["science"] },
  });
  assert.equal(put.statusCode, 403);
  // A parent with no seat for this learner still sees nothing.
  assert.equal((await getPlan(learnerId, outsiderParentId)).statusCode, 403);

  // A revoked seat stops granting access.
  const { and, eq } = await import("drizzle-orm");
  await db
    .update(schema.learnerParents)
    .set({ status: "REVOKED" })
    .where(and(eq(schema.learnerParents.learnerId, learnerId), eq(schema.learnerParents.userId, coParentId)));
  assert.equal((await getPlan(learnerId, coParentId)).statusCode, 403);
});

test("an unregistered stamp is flagged and backfilled from the purchase record only", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const { listUnreconciledAssignments } = await import("../src/routes/offers.js");
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;

  const mapped = await newLearner("legacy-mapped");
  const unmapped = await newLearner("legacy-unmapped");
  const [sub] = await db
    .insert(schema.subscriptions)
    .values({
      tenantId,
      userId: parentId,
      plan: "pro",
      status: "ACTIVE",
      stripePriceId: process.env.STRIPE_PRICE_PRO!,
      stripeSubscriptionId: `sub_legacy_${stamp}`,
    })
    .returning();
  await db.insert(schema.learnerPlanAssignments).values([
    {
      learnerId: mapped,
      tenantId,
      planId: "pro",
      planVersion: "2026-06-25.1",
      subscriptionId: sub.id,
      status: "active",
      sponsorshipType: "consumer",
    },
    {
      learnerId: unmapped,
      tenantId,
      planId: "premium",
      planVersion: "mystery",
      status: "active",
      sponsorshipType: "consumer",
    },
  ]);

  // Until reconciled both read as baseline, never as the offer on sale.
  const m = (await getPlan(mapped, parentId)).json();
  assert.deepEqual([m.offerVersion, m.offerVersionBasis, m.needsReconciliation, m.amountCents], [
    BASE,
    "baseline_default",
    true,
    3999,
  ]);

  const mine = (await listUnreconciledAssignments(db)).filter((r) => r.tenantId === tenantId);
  const byLearner = Object.fromEntries(mine.map((r) => [r.learnerId, r]));
  assert.equal(byLearner[mapped].resolution, "backfillable");
  assert.equal(byLearner[mapped].purchaseRecordOfferVersion, BASE);
  assert.equal(byLearner[mapped].appliedOfferVersion, BASE);
  assert.equal(byLearner[unmapped].resolution, "manual_review");
  assert.equal(byLearner[unmapped].purchaseRecordOfferVersion, null);

  // The backfill route restamps only what the purchase record supports.
  const Fastify = (await import("fastify")).default;
  const { registerOfferRoutes } = await import("../src/routes/offers.js");
  const { signJWT } = await import("@aivo/security");
  const admin = Fastify();
  registerOfferRoutes(admin, db);
  await admin.ready();
  const adminToken = await signJWT({ sub: parentId, role: "PLATFORM_ADMIN", email: "ops@offer.test.local" } as any);
  const dry = await admin.inject({
    method: "POST",
    url: "/api/billing/admin/offers/reconciliation/backfill",
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {},
  });
  assert.equal(dry.statusCode, 200);
  assert.equal(dry.json().dryRun, true);
  assert.equal(dry.json().updated, 0);
  assert.equal(await storedVersion(mapped), "2026-06-25.1");

  const applied = await admin.inject({
    method: "POST",
    url: "/api/billing/admin/offers/reconciliation/backfill",
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { apply: true },
  });
  assert.equal(applied.statusCode, 200);
  assert.ok(applied.json().updated >= 1);
  assert.equal(await storedVersion(mapped), BASE);
  assert.equal(await storedVersion(unmapped), "mystery");
  assert.equal((await getPlan(mapped, parentId)).json().needsReconciliation, false);

  // A family parent cannot reach the operator surface.
  const denied = await admin.inject({
    method: "GET",
    url: "/api/billing/admin/offers",
    headers: { authorization: `Bearer ${await token(parentId, "PARENT")}` },
  });
  assert.equal(denied.statusCode, 403);
  const offers = await admin.inject({
    method: "GET",
    url: "/api/billing/admin/offers",
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(offers.statusCode, 200);
  assert.equal(offers.json().offerOnSale, NEW);
  assert.deepEqual(offers.json().offers.map((o: any) => o.version), [BASE, NEW]);
  await admin.close();
  await db.delete(schema.learnerPlanAssignments).where(eq(schema.learnerPlanAssignments.learnerId, unmapped));
});
