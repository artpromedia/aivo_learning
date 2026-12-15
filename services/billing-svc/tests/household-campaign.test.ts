/**
 * RT-02 — campaign evaluation inside the SIGNED household quote, under the
 * explicit non-stacking policy (red-team audit 2026-10-23). Real Postgres.
 *
 *   - a first paid learner (no positional discount) gets a valid campaign
 *     selected as a FIRST-CHARGE offer, carried on the signed snapshot;
 *   - a learner with a positional household discount keeps it; the code is
 *     answered with `household_discount_selected`, never silently stacked;
 *   - tampering the stored campaign fields breaks the snapshot signature;
 *   - ineligible codes come back with stable reasons, not errors.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function setup() {
  const { provisionTestDatabase } = await import("@aivo/db");
  const { db, teardown } = await provisionTestDatabase();
  return { db, teardown };
}

function uniq(p: string) {
  return `${p}-${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
}

async function seedFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const { ensureHouseholdBillingAccount } = await import("../src/lib/household-billing.js");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("hc"), type: "B2C_FAMILY" } as any)
    .returning();
  const [owner] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "hc-owner",
      role: "PARENT",
      email: `${uniq("hc-owner")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const mkLearner = async (name: string) => {
    const [learnerUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: `${name} (user)`,
        role: "LEARNER",
        email: `${uniq("hc-l")}@test.local`,
        emailVerified: false,
      } as any)
      .returning();
    const [row] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: owner.id, name } as any)
      .returning();
    return row as { id: string };
  };
  const household = await ensureHouseholdBillingAccount(db, {
    accountOwnerId: owner.id,
    tenantId: tenant.id,
  });
  return { tenant, owner, household, mkLearner };
}

async function mkDiscountCode(db: any, pct: number): Promise<string> {
  const { sql } = await import("drizzle-orm");
  const code = uniq("HC").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  await db.execute(sql`
    INSERT INTO billing_coupons (code, discount_pct, max_redemptions, coupon_type)
    VALUES (${code}, ${pct}, 10, 'DISCOUNT')
  `);
  // D18 T14: a DISCOUNT code is only applied when it has a PUBLISHED price
  // campaign whose plans and channels allow this checkout.
  await db.execute(sql`
    INSERT INTO billing_price_campaigns (
      code, lifecycle, name, plan_ids, channels, window_timezone,
      window_starts_local, window_ends_local, created_by
    ) VALUES (
      ${code}, 'published', 'RT-02 household campaign',
      ARRAY['pro']::text[], ARRAY['household_checkout']::text[],
      'UTC', '2026-01-01T00:00', '2099-12-31T23:59', 'household-campaign.test'
    )
  `);
  return code;
}

test("first paid learner: a valid campaign is SELECTED as a first-charge offer and signed into the snapshot", { skip: SKIP }, async () => {
  const { db, teardown } = await setup();
  try {
    const { createPricePreview, verifyPricePreviewForCheckout } = await import(
      "../src/lib/household-billing.js"
    );
    const { billingPriceSnapshots } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { household, owner, mkLearner } = await seedFamily(db);
    const learner = await mkLearner("First Kid");
    const code = await mkDiscountCode(db, 25);

    const preview = await createPricePreview(db, {
      householdId: household.id,
      learnerId: learner.id,
      planId: "pro",
      billingInterval: "monthly",
      campaignCode: code,
      userEmail: owner.email,
    });
    const ev = preview.campaignEvaluation!;
    assert.equal(ev.eligible, true);
    assert.equal(ev.selectedOffer, "campaign");
    assert.equal(ev.discountPercent, 25);
    assert.equal(preview.discountPercent, 0, "the recurring positional discount stays 0 for learner 1");
    assert.equal(ev.firstChargeDiscountCents, Math.round((preview.netAmountCents * 25) / 100));
    assert.equal(ev.renewalNetAmountCents, preview.netAmountCents, "renewals bill the recurring net");

    // The snapshot carries the campaign, covered by the signature.
    const snapshotId = preview.previewId.split(".")[0];
    const [row] = await db
      .select()
      .from(billingPriceSnapshots)
      .where(eq(billingPriceSnapshots.id, snapshotId));
    assert.equal(row.campaignCode, code);
    assert.equal(row.campaignDiscountPct, 25);
    await verifyPricePreviewForCheckout(db, {
      previewId: preview.previewId,
      learnerId: learner.id,
      householdId: household.id,
    });

    // Tampering the stored campaign fields breaks the signature (fail closed).
    await db
      .update(billingPriceSnapshots)
      .set({ campaignDiscountPct: 90 })
      .where(eq(billingPriceSnapshots.id, snapshotId));
    await assert.rejects(
      () =>
        verifyPricePreviewForCheckout(db, {
          previewId: preview.previewId,
          learnerId: learner.id,
          householdId: household.id,
        }),
      (e: any) => e.code === "PREVIEW_INVALID",
    );
  } finally {
    await teardown();
  }
});

test("a learner WITH a positional household discount keeps it — the campaign is explained, never stacked", { skip: SKIP }, async () => {
  const { db, teardown } = await setup();
  try {
    const { createPricePreview } = await import("../src/lib/household-billing.js");
    const { learnerSubscriptions } = await import("@aivo/db");
    const { household, owner, mkLearner } = await seedFamily(db);
    const first = await mkLearner("Paid Kid One");
    // An existing active paid subscription gives the NEXT learner position 2
    // (a positional discount > 0).
    await db.insert(learnerSubscriptions).values({
      householdBillingAccountId: household.id,
      learnerId: first.id,
      planId: "pro",
      planVersion: "test",
      provider: "stripe",
      billingInterval: "monthly",
      listAmountCents: 3999,
      netAmountCents: 3999,
      status: "active",
      fundingSource: "consumer",
    } as any);
    const second = await mkLearner("Paid Kid Two");
    const code = await mkDiscountCode(db, 25);

    const preview = await createPricePreview(db, {
      householdId: household.id,
      learnerId: second.id,
      planId: "pro",
      billingInterval: "monthly",
      campaignCode: code,
      userEmail: owner.email,
    });
    assert.ok(preview.discountPercent > 0, "position 2 carries a household discount");
    const ev = preview.campaignEvaluation!;
    assert.equal(ev.selectedOffer, "household");
    assert.equal(ev.reason, "household_discount_selected");
    assert.match(ev.explanation, /household discount/i);
    // Nothing campaign-related lands on the snapshot.
    const { billingPriceSnapshots } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db
      .select()
      .from(billingPriceSnapshots)
      .where(eq(billingPriceSnapshots.id, preview.previewId.split(".")[0]));
    assert.equal(row.campaignCode, null);
  } finally {
    await teardown();
  }
});

test("ineligible codes come back with stable reasons", { skip: SKIP }, async () => {
  const { db, teardown } = await setup();
  try {
    const { createPricePreview } = await import("../src/lib/household-billing.js");
    const { sql } = await import("drizzle-orm");
    const { household, owner, mkLearner } = await seedFamily(db);
    const learner = await mkLearner("Reason Kid");

    const missing = await createPricePreview(db, {
      householdId: household.id,
      learnerId: learner.id,
      planId: "pro",
      billingInterval: "monthly",
      estimateOnly: true,
      campaignCode: "NO-SUCH-CODE",
      userEmail: owner.email,
    });
    assert.equal(missing.campaignEvaluation?.reason, "not_found");
    assert.equal(missing.campaignEvaluation?.selectedOffer, "none");

    const expiredCode = await mkDiscountCode(db, 10);
    await db.execute(
      sql`UPDATE billing_coupons SET expires_at = NOW() - interval '1 day' WHERE code = ${expiredCode}`,
    );
    const expired = await createPricePreview(db, {
      householdId: household.id,
      learnerId: learner.id,
      planId: "pro",
      billingInterval: "monthly",
      estimateOnly: true,
      campaignCode: expiredCode,
      userEmail: owner.email,
    });
    assert.equal(expired.campaignEvaluation?.reason, "expired");
  } finally {
    await teardown();
  }
});
