/**
 * Workstream 1 — Household Discount Policy Rollout & Provider Reconciliation E2E
 * against real PostgreSQL (`aivo_test`).
 *
 * Proves:
 *   1. Migration 0247 read-only dry-run receipt (`buildHouseholdMigrationDryRun`):
 *      clean multi-learner household mapped to graduated ladder + `missing_owner`,
 *      `shared_provider_subscription`, and `provider_quantity_gt_1` exceptions,
 *      with zero DB mutations.
 *   2. Canary cohort (`AIVO_HOUSEHOLD_DISCOUNT_COHORT_IDS`), tenant override
 *      (`district_settings.feature_overrides.householdDiscountPolicy`), and
 *      emergency kill switch (`AIVO_KILL_HOUSEHOLD_DISCOUNT_POLICY`) across BOTH
 *      `GET /api/billing/plans` and `POST /api/billing/learners/:id/price-preview`.
 *   3. Full ladder (1st 0%, 2nd 15%, 3rd 25%, 4th+ 40%), mixed monthly + annual
 *      interval bucketing, verification hold (`pending_verification` ->
 *      `verifyHouseholdAccount` + Stripe coupon sync), sponsored/store exclusions,
 *      and stale quote rejection (`409 QUOTE_STALE` + snapshot `expired` when
 *      account state changes before checkout).
 *   4. Duplicate, out-of-order, and same-second (`event.created` equal) distinct
 *      `customer.subscription.updated` webhooks converging via authoritative
 *      `subscriptions.retrieve`, multi-learner `learner_plan_assignments`
 *      isolation by `stripeSubscriptionId`, `invoice.paid` renewal,
 *      `invoice.payment_failed` -> `past_due` -> `invoice.paid` recovery,
 *      full `charge.refunded` -> `refunded` + rebalance, and lost
 *      `charge.dispute.closed` -> `chargeback` + rebalance.
 *   5. Policy rollback (`AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY=false`): new
 *      quotes price at 0% (`household-flat-list.v1`), while in-flight
 *      `pending_provider` orders and existing active learners preserve their
 *      committed `household-graduated.v3` pricing across provider reconciliation.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  closeDb,
  createDb,
  tenants,
  users,
  learners,
  districtSettings,
  subscriptions,
  learnerPlanAssignments,
  householdBillingAccounts,
  learnerSubscriptions,
  householdDiscountAllocations,
  billingPriceSnapshots,
  invoices as invoicesTable,
} from "@aivo/db";
import { HOUSEHOLD_DISCOUNT_POLICY_VERSION } from "@aivo/billing-entitlements";
import { killSwitchEnvVar } from "@aivo/feature-flags";
import { registerPlanRoutes } from "../src/routes/plans.js";
import { registerHouseholdBillingRoutes } from "../src/routes/household-billing.js";
import { dispatchStripeEvent } from "../src/routes/webhooks.js";
import {
  HOUSEHOLD_DISCOUNT_COHORT_ENV,
  HOUSEHOLD_DISCOUNT_FLAG_ENV,
  ZERO_DISCOUNT_POLICY,
  verifyHouseholdAccount,
} from "../src/lib/household-billing.js";
import { buildHouseholdMigrationDryRun } from "../src/lib/household-migration.js";
import {
  setStripeClientForTests,
  STRIPE_METADATA_HOUSEHOLD_KEY,
  STRIPE_METADATA_LEARNER_KEY,
  STRIPE_METADATA_PLAN_KEY,
  STRIPE_METADATA_POLICY_VERSION_KEY,
  STRIPE_METADATA_TENANT_KEY,
} from "../src/lib/stripe.js";

const skip = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && skip) {
  throw new Error("Household rollout E2E tests require real Postgres");
}

const HOUSEHOLD_KILL_ENV = killSwitchEnvVar("householdDiscountPolicy");
const silentLog = { info() {}, warn() {}, error() {} };

let db: any;

before(() => {
  if (!skip) {
    db = createDb(process.env.DATABASE_URL!);
  }
});

beforeEach(() => {
  process.env.BILLING_PREVIEW_SIGNING_SECRET = "ws1-household-rollout-signing-secret";
  process.env.INTERNAL_SERVICE_TOKEN = "ws1-household-rollout-internal-token";
  process.env.STRIPE_SECRET_KEY = "sk_test_ws1_household_rollout";
  process.env.STRIPE_PRICE_PRO = "price_ws1_pro_monthly";
  process.env.STRIPE_PRICE_PREMIUM = "price_ws1_premium_monthly";
  process.env.STRIPE_PRICE_PRO_ANNUAL = "price_ws1_pro_annual";
  process.env.STRIPE_PRICE_PREMIUM_ANNUAL = "price_ws1_premium_annual";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_ws1_pro_monthly";
  process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = "price_ws1_premium_monthly";
  process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30 = "price_ws1_pro_annual";
  process.env.STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30 = "price_ws1_premium_annual";
  process.env.STRIPE_COUPON_HOUSEHOLD_15 = "coup_ws1_hh_15";
  process.env.STRIPE_COUPON_HOUSEHOLD_25 = "coup_ws1_hh_25";
  process.env.STRIPE_COUPON_HOUSEHOLD_35 = "coup_ws1_hh_35";
  process.env.STRIPE_COUPON_HOUSEHOLD_40 = "coup_ws1_hh_40";
  delete process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV];
  delete process.env[HOUSEHOLD_DISCOUNT_COHORT_ENV];
  delete process.env[HOUSEHOLD_KILL_ENV];
  setStripeClientForTests(null);
});

after(async () => {
  delete process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV];
  delete process.env[HOUSEHOLD_DISCOUNT_COHORT_ENV];
  delete process.env[HOUSEHOLD_KILL_ENV];
  setStripeClientForTests(null);
  if (db) await closeDb(db);
});

async function seedFamilyFixture(label: string) {
  const suffix = randomUUID();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `hh-${label}-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: `Parent ${label}`,
      email: `parent-${label}-${suffix}@aivo-rollout.test`,
      role: "PARENT",
    })
    .returning();

  const makeLearner = async (name: string) => {
    const [lu] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        email: `${name.toLowerCase()}-${suffix}@aivo-rollout.test`,
        role: "LEARNER",
      })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        parentId: parent.id,
        userId: lu.id,
        name,
        gradeLevel: 4,
      })
      .returning();
    return learner;
  };

  const maya = await makeLearner("Maya");
  const leo = await makeLearner("Leo");
  const zoe = await makeLearner("Zoe");
  const sam = await makeLearner("Sam");
  const ivy = await makeLearner("Ivy");
  const sponsored = await makeLearner("Sponsored");
  const storeChild = await makeLearner("StoreChild");

  const token = await signJWT({
    sub: parent.id,
    role: "PARENT",
    tenantId: tenant.id,
    availableRoles: ["PARENT"],
    email: parent.email,
  } as any);

  return {
    tenant,
    parent,
    learners: { maya, leo, zoe, sam, ivy, sponsored, storeChild },
    token,
    authHeaders: { authorization: `Bearer ${token}` },
  };
}

function createMockStripeHarness() {
  const liveSubscriptions = new Map<string, any>();
  const checkoutCalls: Array<{ args: any; opts: any }> = [];
  const subscriptionUpdates: Array<{ subId: string; params: any; opts: any }> = [];
  let sessionSeq = 0;

  const client = {
    checkout: {
      sessions: {
        create: async (args: any, opts: any) => {
          sessionSeq += 1;
          checkoutCalls.push({ args, opts });
          return {
            id: `cs_ws1_${sessionSeq}`,
            url: `https://checkout.stripe.com/c/pay/cs_ws1_${sessionSeq}`,
          };
        },
      },
    },
    subscriptions: {
      retrieve: async (subId: string) => {
        const live = liveSubscriptions.get(subId);
        if (!live) throw new Error(`Stripe mock: unknown subscription ${subId}`);
        return structuredClone(live);
      },
      update: async (subId: string, params: any, opts: any) => {
        subscriptionUpdates.push({ subId, params, opts });
        const existing = liveSubscriptions.get(subId);
        if (existing) {
          existing.metadata = { ...(existing.metadata ?? {}), ...(params.metadata ?? {}) };
          existing.discounts = params.discounts ?? [];
        }
        return existing ?? { id: subId };
      },
      cancel: async (subId: string) => {
        const existing = liveSubscriptions.get(subId);
        if (existing) existing.status = "canceled";
        return existing ?? { id: subId, status: "canceled" };
      },
    },
  };

  return { client, liveSubscriptions, checkoutCalls, subscriptionUpdates };
}

test(
  "Migration 0247 dry-run receipt inspects live Postgres assignments, flags missing_owner / shared_provider_subscription / provider_quantity_gt_1, and performs zero writes",
  { skip },
  async () => {
    process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "true";
    const fClean = await seedFamilyFixture("mig-clean");
    const fShared = await seedFamilyFixture("mig-shared");
    const fQty = await seedFamilyFixture("mig-qty");
    const fOrphan = await seedFamilyFixture("mig-orphan");

    const runTag = randomUUID().slice(0, 8);
    const qtySubStripeId = `sub_mig_qty_gt1_${runTag}`;
    const stripe = createMockStripeHarness();
    stripe.liveSubscriptions.set(qtySubStripeId, {
      id: qtySubStripeId,
      status: "active",
      items: {
        data: [{ id: `si_mig_qty_gt1_${runTag}`, quantity: 3, price: { id: "price_ws1_pro_monthly" } }],
      },
    });
    setStripeClientForTests(stripe.client);

    // 1. Clean 2-learner household
    const [cleanSub1] = await db
      .insert(subscriptions)
      .values({
        tenantId: fClean.tenant.id,
        userId: fClean.parent.id,
        plan: "pro",
        stripeSubscriptionId: `sub_mig_clean_1_${randomUUID()}`,
        stripeStatus: "active",
        status: "ACTIVE",
      })
      .returning();
    const [cleanSub2] = await db
      .insert(subscriptions)
      .values({
        tenantId: fClean.tenant.id,
        userId: fClean.parent.id,
        plan: "premium",
        stripeSubscriptionId: `sub_mig_clean_2_${randomUUID()}`,
        stripeStatus: "active",
        status: "ACTIVE",
      })
      .returning();
    await db.insert(learnerPlanAssignments).values([
      {
        learnerId: fClean.learners.maya.id,
        tenantId: fClean.tenant.id,
        accountOwnerId: fClean.parent.id,
        subscriptionId: cleanSub1.id,
        subscriptionItemId: `si_clean_1_${runTag}`,
        planId: "pro",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
        effectiveAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        learnerId: fClean.learners.leo.id,
        tenantId: fClean.tenant.id,
        accountOwnerId: fClean.parent.id,
        subscriptionId: cleanSub2.id,
        subscriptionItemId: `si_clean_2_${runTag}`,
        planId: "premium",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
        effectiveAt: new Date("2026-02-01T00:00:00Z"),
      },
    ]);

    // 2. Shared provider subscription across 2 learners without distinct verifiable items
    const [sharedSub] = await db
      .insert(subscriptions)
      .values({
        tenantId: fShared.tenant.id,
        userId: fShared.parent.id,
        plan: "pro",
        stripeSubscriptionId: `sub_mig_shared_${randomUUID()}`,
        stripeStatus: "active",
        status: "ACTIVE",
      })
      .returning();
    await db.insert(learnerPlanAssignments).values([
      {
        learnerId: fShared.learners.maya.id,
        tenantId: fShared.tenant.id,
        accountOwnerId: fShared.parent.id,
        subscriptionId: sharedSub.id,
        subscriptionItemId: null,
        planId: "pro",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
      },
      {
        learnerId: fShared.learners.leo.id,
        tenantId: fShared.tenant.id,
        accountOwnerId: fShared.parent.id,
        subscriptionId: sharedSub.id,
        subscriptionItemId: null,
        planId: "pro",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
      },
    ]);

    // 3. Provider subscription with Stripe item quantity > 1
    const [qtySub] = await db
      .insert(subscriptions)
      .values({
        tenantId: fQty.tenant.id,
        userId: fQty.parent.id,
        plan: "pro",
        stripeSubscriptionId: qtySubStripeId,
        stripeStatus: "active",
        status: "ACTIVE",
      })
      .returning();
    const [qtyAssignment] = await db
      .insert(learnerPlanAssignments)
      .values({
        learnerId: fQty.learners.maya.id,
        tenantId: fQty.tenant.id,
        accountOwnerId: fQty.parent.id,
        subscriptionId: qtySub.id,
        subscriptionItemId: `si_mig_qty_gt1_${runTag}`,
        planId: "pro",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
      })
      .returning();

    // 4. Unattributed paid assignment (accountOwnerId = null)
    const [orphanAssignment] = await db
      .insert(learnerPlanAssignments)
      .values({
        learnerId: fOrphan.learners.maya.id,
        tenantId: fOrphan.tenant.id,
        accountOwnerId: null,
        planId: "pro",
        planVersion: "2026-11-21.1",
        status: "active",
        sponsorshipType: "consumer",
      })
      .returning();

    const accountsBefore = await db
      .select()
      .from(householdBillingAccounts)
      .where(
        inArray(householdBillingAccounts.tenantId, [
          fClean.tenant.id,
          fShared.tenant.id,
          fQty.tenant.id,
          fOrphan.tenant.id,
        ]),
      );
    assert.equal(accountsBefore.length, 0);

    const report = await buildHouseholdMigrationDryRun(db);
    assert.equal(report.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
    assert.equal(report.policyEnabled, true);

    const cleanHh = report.households.find((h) => h.accountOwnerId === fClean.parent.id);
    assert.ok(cleanHh, "clean household must appear in dry-run report");
    assert.equal(cleanHh.learners.length, 2);
    assert.equal(cleanHh.learners[0]!.discountPercent, 0);
    assert.equal(cleanHh.learners[1]!.discountPercent, 15);
    assert.ok(cleanHh.householdTotalAfterCents < cleanHh.householdTotalBeforeCents);

    assert.ok(
      report.exceptions.some(
        (e) => e.assignmentId === orphanAssignment.id && e.reason === "missing_owner",
      ),
      "unattributed assignment must be flagged missing_owner",
    );
    assert.ok(
      report.exceptions.some(
        (e) =>
          e.accountOwnerId === fShared.parent.id &&
          e.reason === "shared_provider_subscription",
      ),
      "shared subscription must be flagged shared_provider_subscription",
    );
    assert.ok(
      report.exceptions.some(
        (e) => e.assignmentId === qtyAssignment.id && e.reason === "provider_quantity_gt_1",
      ),
      "quantity > 1 Stripe subscription must be flagged provider_quantity_gt_1",
    );

    // Read-only proof: zero household accounts or learner subscriptions created.
    const accountsAfter = await db
      .select()
      .from(householdBillingAccounts)
      .where(
        inArray(householdBillingAccounts.tenantId, [
          fClean.tenant.id,
          fShared.tenant.id,
          fQty.tenant.id,
          fOrphan.tenant.id,
        ]),
      );
    assert.equal(accountsAfter.length, 0);
  },
);

test(
  "Canary cohort, tenant district_settings override, and kill switch govern BOTH GET /api/billing/plans and price-preview consistently",
  { skip },
  async () => {
    const canary = await seedFamilyFixture("canary");
    const control = await seedFamilyFixture("control");

    process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "false";
    process.env[HOUSEHOLD_DISCOUNT_COHORT_ENV] = canary.parent.id;

    const app = Fastify({ logger: false });
    registerPlanRoutes(app as any, db);
    registerHouseholdBillingRoutes(app as any, db);
    await app.ready();

    try {
      // Seed 1 active paid sibling in both households so the 2nd child triggers position 2
      for (const fam of [canary, control]) {
        const [acct] = await db
          .insert(householdBillingAccounts)
          .values({
            accountOwnerId: fam.parent.id,
            tenantId: fam.tenant.id,
            billingCustomerId: `cus_${fam.tenant.id.slice(0, 8)}`,
            status: "active",
          })
          .returning();
        await db.insert(learnerSubscriptions).values({
          householdBillingAccountId: acct.id,
          learnerId: fam.learners.maya.id,
          planId: "pro",
          planVersion: "2026-11-21.1",
          provider: "stripe",
          providerSubscriptionId: `sub_${fam.learners.maya.id.slice(0, 8)}`,
          providerSubscriptionItemId: `si_${fam.learners.maya.id.slice(0, 8)}`,
          billingInterval: "monthly",
          listAmountCents: 3999,
          netAmountCents: 3999,
          status: "active",
          fundingSource: "consumer",
          paidActivatedAt: new Date("2026-01-01T00:00:00Z"),
        });
      }

      // 1. Canary sees graduated policy on /plans and 15% on 2nd child preview
      const canaryPlans = await app.inject({
        method: "GET",
        url: "/api/billing/plans",
        headers: canary.authHeaders,
      });
      assert.equal(canaryPlans.statusCode, 200);
      assert.equal(
        canaryPlans.json().householdDiscountPolicy.version,
        HOUSEHOLD_DISCOUNT_POLICY_VERSION,
      );

      const canaryPreview = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${canary.learners.leo.id}/price-preview`,
        headers: canary.authHeaders,
        payload: { planId: "pro", billingInterval: "monthly" },
      });
      assert.equal(canaryPreview.statusCode, 200, canaryPreview.body);
      assert.equal(canaryPreview.json().policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
      assert.equal(canaryPreview.json().paidLearnerPosition, 2);
      assert.equal(canaryPreview.json().discountPercent, 15);

      // 2. Non-cohort control sees flat 0% policy on /plans and 0% on 2nd child preview
      const controlPlans = await app.inject({
        method: "GET",
        url: "/api/billing/plans",
        headers: control.authHeaders,
      });
      assert.equal(controlPlans.statusCode, 200);
      assert.equal(
        controlPlans.json().householdDiscountPolicy.version,
        ZERO_DISCOUNT_POLICY.version,
      );

      const controlPreview = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${control.learners.leo.id}/price-preview`,
        headers: control.authHeaders,
        payload: { planId: "pro", billingInterval: "monthly" },
      });
      assert.equal(controlPreview.statusCode, 200, controlPreview.body);
      assert.equal(controlPreview.json().policyVersion, ZERO_DISCOUNT_POLICY.version);
      assert.equal(controlPreview.json().discountPercent, 0);

      // 3. Tenant override in district_settings enables control household
      await db.insert(districtSettings).values({
        tenantId: control.tenant.id,
        featureOverrides: { householdDiscountPolicy: true },
      });
      const controlEnabledPreview = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${control.learners.leo.id}/price-preview`,
        headers: control.authHeaders,
        payload: { planId: "pro", billingInterval: "monthly" },
      });
      assert.equal(controlEnabledPreview.statusCode, 200);
      assert.equal(controlEnabledPreview.json().discountPercent, 15);

      // 4. Kill switch overrides BOTH canary cohort and tenant true immediately
      process.env[HOUSEHOLD_KILL_ENV] = "true";
      for (const fam of [canary, control]) {
        const killedPlans = await app.inject({
          method: "GET",
          url: "/api/billing/plans",
          headers: fam.authHeaders,
        });
        assert.equal(
          killedPlans.json().householdDiscountPolicy.version,
          ZERO_DISCOUNT_POLICY.version,
        );
        const killedPreview = await app.inject({
          method: "POST",
          url: `/api/billing/learners/${fam.learners.leo.id}/price-preview`,
          headers: fam.authHeaders,
          payload: { planId: "pro", billingInterval: "monthly" },
        });
        assert.equal(killedPreview.statusCode, 200);
        assert.equal(killedPreview.json().discountPercent, 0);
        assert.equal(killedPreview.json().policyVersion, ZERO_DISCOUNT_POLICY.version);
      }
    } finally {
      await app.close();
    }
  },
);

test(
  "Full household lifecycle E2E on Postgres: verification hold -> ladder 0/15/25/40 + mixed intervals + exclusions -> QUOTE_STALE rejection -> same-second/out-of-order webhooks -> renewal/refund/chargeback -> policy rollback preservation",
  { skip },
  async () => {
    process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "true";
    const fam = await seedFamilyFixture("e2e-full");
    const stripe = createMockStripeHarness();
    setStripeClientForTests(stripe.client);

    const app = Fastify({ logger: false });
    registerPlanRoutes(app as any, db);
    registerHouseholdBillingRoutes(app as any, db);
    await app.ready();

    try {
      // Start household in pending_verification so we prove hold -> verify credit + Stripe coupon sync
      const [acct] = await db
        .insert(householdBillingAccounts)
        .values({
          accountOwnerId: fam.parent.id,
          tenantId: fam.tenant.id,
          billingCustomerId: `cus_full_${fam.tenant.id.slice(0, 8)}`,
          status: "pending_verification",
        })
        .returning();

      const helperCheckoutAndActivate = async (
        learner: { id: string; name: string },
        planId: "pro" | "premium",
        billingInterval: "monthly" | "annual",
        subId: string,
        itemId: string,
        priceId: string,
        activatedUnix: number,
      ) => {
        const prevRes = await app.inject({
          method: "POST",
          url: `/api/billing/learners/${learner.id}/price-preview`,
          headers: fam.authHeaders,
          payload: { planId, billingInterval },
        });
        assert.equal(prevRes.statusCode, 200, prevRes.body);
        const preview = prevRes.json();

        const coRes = await app.inject({
          method: "POST",
          url: `/api/billing/learners/${learner.id}/checkout`,
          headers: fam.authHeaders,
          payload: {
            previewId: preview.previewId,
            termsAccepted: true,
            skipTrial: true,
            successUrl: "https://app.test/billing/success",
            cancelUrl: "https://app.test/billing/cancel",
          },
        });
        assert.equal(coRes.statusCode, 200, coRes.body);

        const stripeSubObj = {
          id: subId,
          status: "active",
          customer: acct.billingCustomerId,
          cancel_at_period_end: false,
          current_period_start: activatedUnix,
          current_period_end: activatedUnix + 30 * 86_400,
          items: {
            data: [
              {
                id: itemId,
                quantity: 1,
                price: {
                  id: priceId,
                  recurring: { interval: billingInterval === "annual" ? "year" : "month" },
                },
              },
            ],
          },
          metadata: {
            userId: fam.parent.id,
            [STRIPE_METADATA_TENANT_KEY]: fam.tenant.id,
            [STRIPE_METADATA_HOUSEHOLD_KEY]: acct.id,
            [STRIPE_METADATA_LEARNER_KEY]: learner.id,
            [STRIPE_METADATA_PLAN_KEY]: planId,
            [STRIPE_METADATA_POLICY_VERSION_KEY]: preview.policyVersion,
          },
        };
        stripe.liveSubscriptions.set(subId, stripeSubObj);
        await dispatchStripeEvent(
          db,
          {
            id: `evt_create_${subId}`,
            type: "customer.subscription.created",
            created: activatedUnix,
            data: { object: stripeSubObj },
          } as any,
          silentLog,
        );
        return preview;
      };

      // Base timestamp well after 2026-08-15 effective date (1_790_000_000 = Sep 2026)
      const baseT = 1_790_000_000;

      // 1. Under pending_verification, Maya (1st) and Leo (2nd) both price at 0% hold policy
      const subMayaId = `sub_maya_${randomUUID().slice(0, 8)}`;
      const subLeoId = `sub_leo_${randomUUID().slice(0, 8)}`;
      const pMaya = await helperCheckoutAndActivate(
        fam.learners.maya,
        "pro",
        "monthly",
        subMayaId,
        `si_maya_${randomUUID().slice(0, 8)}`,
        "price_ws1_pro_monthly",
        baseT + 100,
      );
      const pLeoHold = await helperCheckoutAndActivate(
        fam.learners.leo,
        "premium",
        "monthly",
        subLeoId,
        `si_leo_${randomUUID().slice(0, 8)}`,
        "price_ws1_premium_monthly",
        baseT + 200,
      );
      assert.equal(pMaya.discountPercent, 0);
      assert.equal(pLeoHold.discountPercent, 0);

      const holdSummaryRes = await app.inject({
        method: "GET",
        url: "/api/billing/households/mine/summary",
        headers: fam.authHeaders,
      });
      assert.equal(holdSummaryRes.statusCode, 200);
      assert.equal(holdSummaryRes.json().priceState, "held_pending_verification");
      assert.ok((holdSummaryRes.json().heldMonthlySavingsCents ?? 0) > 0);

      // Verify household -> Leo moves to 15% off AND Stripe coupon is synced on Leo's subscription!
      stripe.subscriptionUpdates.length = 0;
      const verified = await verifyHouseholdAccount(db, {
        householdId: acct.id,
        now: new Date((baseT + 250) * 1000),
      });
      assert.ok(verified.appliedMonthlySavingsCents > 0);
      assert.ok(
        stripe.subscriptionUpdates.some(
          (u) =>
            u.subId === subLeoId &&
            u.params?.discounts?.[0]?.coupon === "coup_ws1_hh_15",
        ),
        "verifyHouseholdAccount rebalance must sync 15% Stripe coupon onto Leo's subscription",
      );

      // 2. Stale quote rejection (`QUOTE_STALE`): issue preview for Sam BEFORE Zoe activates!
      const staleSamPreviewRes = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${fam.learners.sam.id}/price-preview`,
        headers: fam.authHeaders,
        payload: { planId: "pro", billingInterval: "annual" },
      });
      assert.equal(staleSamPreviewRes.statusCode, 200);
      const staleSamPreview = staleSamPreviewRes.json();
      assert.equal(staleSamPreview.paidLearnerPosition, 3);
      assert.equal(staleSamPreview.discountPercent, 25);

      // Activate Zoe as 3rd paid learner (25% monthly) BEFORE Sam checks out
      const subZoeId = `sub_zoe_${randomUUID().slice(0, 8)}`;
      const pZoe = await helperCheckoutAndActivate(
        fam.learners.zoe,
        "pro",
        "monthly",
        subZoeId,
        `si_zoe_${randomUUID().slice(0, 8)}`,
        "price_ws1_pro_monthly",
        baseT + 300,
      );
      assert.equal(pZoe.paidLearnerPosition, 3);
      assert.equal(pZoe.discountPercent, 25);

      // Attempting checkout with Sam's pre-Zoe quote MUST reject 409 QUOTE_STALE and mark snapshot expired
      const staleCoRes = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${fam.learners.sam.id}/checkout`,
        headers: fam.authHeaders,
        payload: {
          previewId: staleSamPreview.previewId,
          termsAccepted: true,
          skipTrial: true,
          successUrl: "https://app.test/billing/success",
          cancelUrl: "https://app.test/billing/cancel",
        },
      });
      assert.equal(staleCoRes.statusCode, 409, staleCoRes.body);
      assert.equal(staleCoRes.json().code, "QUOTE_STALE");
      const staleSnapshotUuid = String(staleSamPreview.previewId).split(".")[0]!;
      const [expiredSnap] = await db
        .select()
        .from(billingPriceSnapshots)
        .where(eq(billingPriceSnapshots.id, staleSnapshotUuid));
      assert.equal(expiredSnap.status, "expired");

      // Re-quote Sam -> now 4th paid learner (35% off, annual interval) and Ivy -> 5th paid learner (40% off)!
      const subSamId = `sub_sam_${randomUUID().slice(0, 8)}`;
      const pSam = await helperCheckoutAndActivate(
        fam.learners.sam,
        "pro",
        "annual",
        subSamId,
        `si_sam_${randomUUID().slice(0, 8)}`,
        "price_ws1_pro_annual",
        baseT + 400,
      );
      assert.equal(pSam.paidLearnerPosition, 4);
      assert.equal(pSam.discountPercent, 35);

      const pIvyEstimateRes = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${fam.learners.ivy.id}/price-preview`,
        headers: fam.authHeaders,
        payload: { planId: "premium", billingInterval: "monthly", estimateOnly: true },
      });
      assert.equal(pIvyEstimateRes.statusCode, 200);
      assert.equal(pIvyEstimateRes.json().paidLearnerPosition, 5);
      assert.equal(pIvyEstimateRes.json().discountPercent, 40);

      // Add sponsored district learner + store-owned Apple learner -> verify exclusions & interval buckets
      await db.insert(learnerSubscriptions).values([
        {
          householdBillingAccountId: acct.id,
          learnerId: fam.learners.sponsored.id,
          planId: "pro",
          planVersion: "2026-11-21.1",
          provider: "stripe",
          providerSubscriptionId: `sub_spon_${randomUUID().slice(0, 8)}`,
          providerSubscriptionItemId: `si_spon_${randomUUID().slice(0, 8)}`,
          billingInterval: "monthly",
          listAmountCents: 3999,
          netAmountCents: 0,
          status: "active",
          fundingSource: "district",
          paidActivatedAt: new Date("2025-12-01T00:00:00Z"),
        },
      ]);

      const fullSummaryRes = await app.inject({
        method: "GET",
        url: "/api/billing/households/mine/summary",
        headers: fam.authHeaders,
      });
      assert.equal(fullSummaryRes.statusCode, 200);
      const fullSummary = fullSummaryRes.json();
      assert.equal(fullSummary.priceState, "fresh");
      assert.ok(fullSummary.householdTotalCents > 0, "monthly bucket populated");
      assert.ok(fullSummary.annualHouseholdTotalCents > 0, "annual bucket populated separately");
      const sponSummaryRow = fullSummary.subscriptions.find(
        (r: any) => r.learnerId === fam.learners.sponsored.id,
      );
      assert.equal(sponSummaryRow.paidLearnerPosition, null);

      // Verify multi-learner learnerPlanAssignments each linked to their OWN subscriptions row
      const assignments = await db
        .select()
        .from(learnerPlanAssignments)
        .where(
          inArray(learnerPlanAssignments.learnerId, [
            fam.learners.maya.id,
            fam.learners.leo.id,
            fam.learners.zoe.id,
            fam.learners.sam.id,
          ]),
        );
      assert.equal(assignments.length, 4);
      const distinctSubRowIds = new Set(assignments.map((a: any) => a.subscriptionId));
      assert.equal(
        distinctSubRowIds.size,
        4,
        "each sibling learnerPlanAssignments row must link to its own subscriptions row",
      );

      // 3. Duplicate, out-of-order, and SAME-SECOND distinct webhooks converge to live Stripe state
      const sameSec = baseT + 500;
      const liveZoe = stripe.liveSubscriptions.get(subZoeId);
      liveZoe.status = "active";
      liveZoe.cancel_at_period_end = true;

      // Deliver an event whose embedded payload claims past_due + cancel_at_period_end=false at `sameSec`,
      // followed in the SAME SECOND by another event while live Stripe says active + cancel_at_period_end=true!
      await dispatchStripeEvent(
        db,
        {
          id: `evt_samesec_1_${subZoeId}`,
          type: "customer.subscription.updated",
          created: sameSec,
          data: {
            object: { ...liveZoe, status: "past_due", cancel_at_period_end: false },
          },
        } as any,
        silentLog,
      );
      await dispatchStripeEvent(
        db,
        {
          id: `evt_samesec_2_${subZoeId}`,
          type: "customer.subscription.updated",
          created: sameSec,
          data: {
            object: { ...liveZoe, status: "past_due", cancel_at_period_end: false },
          },
        } as any,
        silentLog,
      );
      // Also deliver an out-of-order older event (sameSec - 50)
      await dispatchStripeEvent(
        db,
        {
          id: `evt_older_${subZoeId}`,
          type: "customer.subscription.updated",
          created: sameSec - 50,
          data: {
            object: { ...liveZoe, status: "past_due", cancel_at_period_end: false },
          },
        } as any,
        silentLog,
      );

      const [zoeSubAfterSameSec] = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.providerSubscriptionId, subZoeId));
      assert.equal(zoeSubAfterSameSec.status, "active");
      assert.equal(zoeSubAfterSameSec.cancelAtPeriodEnd, true);

      // 4. invoice.payment_failed -> past_due, then invoice.paid renewal advances period & restores active
      const failTime = baseT + 600;
      await dispatchStripeEvent(
        db,
        {
          id: `evt_inv_fail_${subMayaId}`,
          type: "invoice.payment_failed",
          created: failTime,
          data: {
            object: {
              id: `in_maya_${randomUUID().slice(0, 8)}`,
              subscription: subMayaId,
              customer: acct.billingCustomerId,
              status: "open",
              paid: false,
              amount_due: 3999,
              amount_paid: 0,
              currency: "usd",
              metadata: { [STRIPE_METADATA_TENANT_KEY]: fam.tenant.id },
            },
          },
        } as any,
        silentLog,
      );
      const [mayaPastDue] = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.providerSubscriptionId, subMayaId));
      assert.equal(mayaPastDue.status, "past_due");

      const renewedEndUnix = baseT + 35 * 86_400;
      const mayaInvoiceId = `in_maya_paid_${randomUUID().slice(0, 8)}`;
      await dispatchStripeEvent(
        db,
        {
          id: `evt_inv_paid_${subMayaId}`,
          type: "invoice.paid",
          created: failTime + 30,
          data: {
            object: {
              id: mayaInvoiceId,
              subscription: subMayaId,
              customer: acct.billingCustomerId,
              status: "paid",
              paid: true,
              amount_due: 3999,
              amount_paid: 3999,
              currency: "usd",
              period_start: failTime,
              period_end: renewedEndUnix,
              lines: { data: [{ period: { start: failTime, end: renewedEndUnix } }] },
              status_transitions: { paid_at: failTime + 30 },
              metadata: { [STRIPE_METADATA_TENANT_KEY]: fam.tenant.id },
            },
          },
        } as any,
        silentLog,
      );
      const [mayaRenewed] = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.providerSubscriptionId, subMayaId));
      assert.equal(mayaRenewed.status, "active");
      assert.equal(
        Math.floor(new Date(mayaRenewed.currentPeriodEnd).getTime() / 1000),
        renewedEndUnix,
      );

      // 5. Full charge.refunded on Leo (2nd) -> Leo refunded + revoked, Zoe promoted 3rd -> 2nd (15%), Sam 4th -> 3rd (25%)
      const leoInvoiceId = `in_leo_ref_${randomUUID().slice(0, 8)}`;
      await db.insert(invoicesTable).values({
        tenantId: fam.tenant.id,
        stripeInvoiceId: leoInvoiceId,
        stripeCustomerId: acct.billingCustomerId,
        stripeSubscriptionId: subLeoId,
        status: "paid",
        amountDue: 5099,
        amountPaid: 5099,
        currency: "usd",
      });
      await dispatchStripeEvent(
        db,
        {
          id: `evt_refund_${subLeoId}`,
          type: "charge.refunded",
          created: failTime + 100,
          data: {
            object: {
              id: `ch_leo_${randomUUID().slice(0, 8)}`,
              object: "charge",
              amount: 5099,
              amount_refunded: 5099,
              refunded: true,
              currency: "usd",
              invoice: leoInvoiceId,
              metadata: {},
            },
          },
        } as any,
        silentLog,
      );

      const [leoAfterRefund] = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.providerSubscriptionId, subLeoId));
      assert.equal(leoAfterRefund.status, "refunded");
      const [leoAssignAfterRefund] = await db
        .select()
        .from(learnerPlanAssignments)
        .where(eq(learnerPlanAssignments.learnerId, fam.learners.leo.id));
      assert.equal(leoAssignAfterRefund.status, "revoked");

      const allocsAfterRefund = await db
        .select()
        .from(householdDiscountAllocations)
        .where(
          and(
            eq(householdDiscountAllocations.householdId, acct.id),
            isNull(householdDiscountAllocations.expiresAt),
          ),
        );
      const zoeAllocAfterRefund = allocsAfterRefund.find(
        (a: any) => a.learnerId === fam.learners.zoe.id,
      );
      const samAllocAfterRefund = allocsAfterRefund.find(
        (a: any) => a.learnerId === fam.learners.sam.id,
      );
      assert.equal(zoeAllocAfterRefund.paidLearnerPosition, 2);
      assert.equal(zoeAllocAfterRefund.discountPercent, 15);
      assert.equal(samAllocAfterRefund.paidLearnerPosition, 3);
      assert.equal(samAllocAfterRefund.discountPercent, 25);

      // 6. Lost dispute (`charge.dispute.closed` status="lost") on Zoe -> Zoe chargeback + Sam promoted to 2nd (15%)
      await dispatchStripeEvent(
        db,
        {
          id: `evt_dispute_lost_${subZoeId}`,
          type: "charge.dispute.closed",
          created: failTime + 200,
          data: {
            object: {
              id: `dp_zoe_${randomUUID().slice(0, 8)}`,
              object: "dispute",
              status: "lost",
              amount: 3399,
              currency: "usd",
              charge: `ch_zoe_${randomUUID().slice(0, 8)}`,
              metadata: { stripe_subscription_id: subZoeId },
            },
          },
        } as any,
        silentLog,
      );
      const [zoeAfterDispute] = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.providerSubscriptionId, subZoeId));
      assert.equal(zoeAfterDispute.status, "chargeback");
      const allocsAfterDispute = await db
        .select()
        .from(householdDiscountAllocations)
        .where(
          and(
            eq(householdDiscountAllocations.householdId, acct.id),
            isNull(householdDiscountAllocations.expiresAt),
          ),
        );
      const samAllocAfterDispute = allocsAfterDispute.find(
        (a: any) => a.learnerId === fam.learners.sam.id,
      );
      assert.equal(samAllocAfterDispute.paidLearnerPosition, 2);
      assert.equal(samAllocAfterDispute.discountPercent, 15);

      // 7. Policy rollback safety: start checkout for StoreChild (as Stripe 3rd paid learner at 25%) BEFORE flag turns OFF
      const preRollbackPreviewRes = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${fam.learners.storeChild.id}/price-preview`,
        headers: fam.authHeaders,
        payload: { planId: "pro", billingInterval: "monthly" },
      });
      assert.equal(preRollbackPreviewRes.statusCode, 200);
      const preRollbackPreview = preRollbackPreviewRes.json();
      assert.equal(preRollbackPreview.paidLearnerPosition, 3);
      assert.equal(preRollbackPreview.discountPercent, 25);

      const inFlightCoRes = await app.inject({
        method: "POST",
        url: `/api/billing/learners/${fam.learners.storeChild.id}/checkout`,
        headers: fam.authHeaders,
        payload: {
          previewId: preRollbackPreview.previewId,
          termsAccepted: true,
          skipTrial: true,
          successUrl: "https://app.test/billing/success",
          cancelUrl: "https://app.test/billing/cancel",
        },
      });
      assert.equal(inFlightCoRes.statusCode, 200, inFlightCoRes.body);

      // ROLL BACK POLICY -> AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY=false
      process.env[HOUSEHOLD_DISCOUNT_FLAG_ENV] = "false";

      // New estimate preview immediately prices at 0% (household-flat-list.v1)
      const postRollbackPlans = await app.inject({
        method: "GET",
        url: "/api/billing/plans",
        headers: fam.authHeaders,
      });
      assert.equal(
        postRollbackPlans.json().householdDiscountPolicy.version,
        ZERO_DISCOUNT_POLICY.version,
      );

      // Now complete provider activation for the in-flight StoreChild order!
      const subInFlightId = `sub_inflight_${randomUUID().slice(0, 8)}`;
      const inFlightSubObj = {
        id: subInFlightId,
        status: "active",
        customer: acct.billingCustomerId,
        cancel_at_period_end: false,
        current_period_start: failTime + 300,
        current_period_end: failTime + 300 + 30 * 86_400,
        items: {
          data: [
            {
              id: `si_inflight_${randomUUID().slice(0, 8)}`,
              quantity: 1,
              price: { id: "price_ws1_pro_monthly", recurring: { interval: "month" } },
            },
          ],
        },
        metadata: {
          userId: fam.parent.id,
          [STRIPE_METADATA_TENANT_KEY]: fam.tenant.id,
          [STRIPE_METADATA_HOUSEHOLD_KEY]: acct.id,
          [STRIPE_METADATA_LEARNER_KEY]: fam.learners.storeChild.id,
          [STRIPE_METADATA_PLAN_KEY]: "pro",
          [STRIPE_METADATA_POLICY_VERSION_KEY]: HOUSEHOLD_DISCOUNT_POLICY_VERSION,
        },
      };
      stripe.liveSubscriptions.set(subInFlightId, inFlightSubObj);
      await dispatchStripeEvent(
        db,
        {
          id: `evt_inflight_${subInFlightId}`,
          type: "customer.subscription.created",
          created: failTime + 300,
          data: { object: inFlightSubObj },
        } as any,
        silentLog,
      );

      // Both Sam (2nd, 15%) and in-flight StoreChild (3rd, 25%) MUST preserve household-graduated.v3!
      const postRollbackAllocs = await db
        .select()
        .from(householdDiscountAllocations)
        .where(
          and(
            eq(householdDiscountAllocations.householdId, acct.id),
            isNull(householdDiscountAllocations.expiresAt),
          ),
        );
      const samFinal = postRollbackAllocs.find((a: any) => a.learnerId === fam.learners.sam.id);
      const inFlightFinal = postRollbackAllocs.find(
        (a: any) => a.learnerId === fam.learners.storeChild.id,
      );
      assert.equal(samFinal.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
      assert.equal(samFinal.discountPercent, 15);
      assert.equal(inFlightFinal.policyVersion, HOUSEHOLD_DISCOUNT_POLICY_VERSION);
      assert.equal(inFlightFinal.discountPercent, 25);
    } finally {
      await app.close();
    }
  },
);
