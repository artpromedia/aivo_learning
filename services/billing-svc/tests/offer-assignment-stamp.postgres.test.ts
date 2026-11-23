/**
 * The learner's purchased offer version, against a real database (canonical 2026-11-21.1 offer).
 *
 *   - a purchase is stamped with 2026-11-21.1 from its billed STRIPE_PRICE_PRO / PREMIUM;
 *   - Free learners follow the canonical 2026-11-21.1 Free terms (2 parents, 60 min/wk);
 *   - a second parent reads the same plan and weekly balance, and cannot manage the plan;
 *   - an unregistered stamp is listed for reconciliation and backfilled from
 *     the purchase record.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY_OFFER_2026_11_VERSION as LEGACY_NOV,
  FAMILY_TRIAL_OFFER_VERSION as OFFER,
} from "@aivo/billing-entitlements";

const SKIP = !process.env.DATABASE_URL;

const ENV_NAMES = [
  "AIVO_CONSUMER_OFFER_VERSION",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO_TRIAL30",
  "STRIPE_PRICE_PREMIUM_TRIAL30",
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
  process.env.STRIPE_PRICE_PRO = `price_pro_${stamp}`;
  process.env.STRIPE_PRICE_PREMIUM = `price_premium_${stamp}`;
  process.env.STRIPE_PRICE_PRO_TRIAL30 = `price_pro_t30_${stamp}`;
  process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = `price_premium_t30_${stamp}`;
});
afterEach(() => {
  for (const n of ENV_NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

test("a Pro and Premium purchase are stamped 2026-11-22.1 and expose canonical seats, Homework Helper and IEP terms", { skip: SKIP }, async () => {
  const proKid = await newLearner("sibling-pro");
  const premKid = await newLearner("sibling-premium");
  await reconcile(proKid, `si_pro_${stamp}`, "pro", process.env.STRIPE_PRICE_PRO_TRIAL30!);
  await reconcile(premKid, `si_prem_${stamp}`, "premium", process.env.STRIPE_PRICE_PREMIUM_TRIAL30!);
  assert.equal(await storedVersion(proKid), OFFER);
  assert.equal(await storedVersion(premKid), OFFER);

  const a = (await getPlan(proKid, parentId)).json();
  const b = (await getPlan(premKid, parentId)).json();
  assert.deepEqual([a.planId, a.amountCents, a.offerVersion], ["pro", 11900, OFFER]);
  assert.deepEqual([b.planId, b.amountCents, b.offerVersion], ["premium", 14999, OFFER]);
  assert.equal(a.priceLabel, "$119/learner/month");
  assert.equal(b.priceLabel, "$149.99/learner/month");
  assert.deepEqual(a.collaborationLimits, { parent: 2, caregiver: 1, therapist: 0, teacher: 0 });
  assert.deepEqual(b.collaborationLimits, { parent: 2, caregiver: 3, therapist: 1, teacher: 1 });
  assert.deepEqual(a.homeworkHelper, {
    access: "limited",
    monthlyActiveSeconds: 7200,
    drawsOnWeeklyLearningPool: false,
  });
  assert.deepEqual(a.parentIepReport, { access: "included", cadence: "monthly" });
  assert.deepEqual(b.parentIepReport, { access: "included", cadence: "weekly" });

  const usage = async (id: string) =>
    (
      await app.inject({
        method: "GET",
        url: `/api/billing/learners/${id}/usage`,
        headers: { authorization: `Bearer ${await token(parentId, "PARENT")}` },
      })
    ).json();
  const ua = await usage(proKid);
  const ub = await usage(premKid);
  assert.deepEqual(
    [ua.homeworkHelper.state, ua.homeworkHelper.metered, ua.homeworkHelper.limitSeconds, ua.homeworkHelper.remainingSeconds],
    ["limited", true, 7200, 7200],
  );
  assert.ok(ua.homeworkHelper.resetsAt, "the reset is stated for a limited allowance");
  assert.deepEqual([ub.homeworkHelper.state, ub.homeworkHelper.limitSeconds], ["unlimited", null]);
  assert.equal(ua.usageLimited, false);
});

test("a Free learner follows the canonical 2026-11-21.1 Free terms", { skip: SKIP }, async () => {
  const learnerId = await newLearner("free-kid");
  const info = (await getPlan(learnerId, parentId)).json();
  assert.equal(info.planId, "free");
  assert.equal(info.offerVersion, OFFER);
  assert.equal(info.offerVersionBasis, "acquisition");
  assert.deepEqual(info.collaborationLimits, { parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
  assert.equal(info.homeworkHelper.access, "unavailable");
  assert.equal(info.parentIepReport.access, "unavailable");
  assert.equal(info.amountCents, 0);
});

test("a second parent reads the same plan and weekly balance and cannot manage the plan", { skip: SKIP }, async () => {
  const learnerId = await newLearner("shared-kid");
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
  assert.equal(u1.homeworkHelper.state, "unavailable");
  assert.deepEqual(u2.homeworkHelper, u1.homeworkHelper);
  assert.deepEqual(
    [u2.weeklyLimitSeconds, u2.usedSeconds, u2.remainingSeconds, u2.resetsAt],
    [u1.weeklyLimitSeconds, u1.usedSeconds, u1.remainingSeconds, u1.resetsAt],
  );

  const put = await app.inject({
    method: "PUT",
    url: `/api/billing/learners/${learnerId}/subjects`,
    headers: { authorization: `Bearer ${await token(coParentId, "PARENT")}` },
    payload: { subjects: ["science"] },
  });
  assert.equal(put.statusCode, 403);
  assert.equal((await getPlan(learnerId, outsiderParentId)).statusCode, 403);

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

  const m = (await getPlan(mapped, parentId)).json();
  assert.deepEqual([m.offerVersion, m.offerVersionBasis, m.needsReconciliation, m.amountCents], [
    OFFER,
    "baseline_default",
    true,
    11900,
  ]);

  const mine = (await listUnreconciledAssignments(db)).filter((r) => r.tenantId === tenantId);
  const byLearner = Object.fromEntries(mine.map((r) => [r.learnerId, r]));
  assert.equal(byLearner[mapped].resolution, "backfillable");
  assert.equal(byLearner[mapped].purchaseRecordOfferVersion, LEGACY_NOV);
  assert.equal(byLearner[mapped].appliedOfferVersion, OFFER);
  assert.equal(byLearner[unmapped].resolution, "manual_review");
  assert.equal(byLearner[unmapped].purchaseRecordOfferVersion, null);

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
  assert.equal(await storedVersion(mapped), LEGACY_NOV);
  assert.equal(await storedVersion(unmapped), "mystery");
  assert.equal((await getPlan(mapped, parentId)).json().needsReconciliation, false);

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
  assert.equal(offers.json().offerOnSale, OFFER);
  assert.deepEqual(offers.json().offers.map((o: any) => o.version), [LEGACY_NOV, OFFER]);
  await admin.close();
  await db.delete(schema.learnerPlanAssignments).where(eq(schema.learnerPlanAssignments.learnerId, unmapped));
});
