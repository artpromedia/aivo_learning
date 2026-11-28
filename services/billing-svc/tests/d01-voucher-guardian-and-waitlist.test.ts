/**
 * D-01 (docs/qa/acceptance-ledger.md): sponsor voucher redemption.
 *   - A parent who is not the learner's parent or co-parent is refused
 *     (403 not_learner_guardian) before anything is written.
 *   - A guardian whose sponsor pool is full is waitlisted, and the claim
 *     rolls back whole: the learner stays in their district tenant, no
 *     "Family Account" tenant is created, and the voucher's use is not
 *     consumed, however many times the guardian retries.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function fixture() {
  const { createDb, tenants, seatPools, users, learners } = await import("@aivo/db");
  const { issueSponsorVouchers } = await import("../src/lib/sponsor-vouchers");
  const db = createDb(process.env.DATABASE_URL!);
  const sponsor = randomUUID();
  const district = randomUUID();
  const parentId = randomUUID();
  const strangerId = randomUUID();
  const learnerId = randomUUID();
  await db.insert(tenants).values({ id: sponsor, name: "D01 Foundation", type: "B2B_FOUNDATION", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 1, settings: {} } as any);
  // A pool with no seats left: every claim is waitlisted.
  await db.insert(seatPools).values({ tenantId: sponsor, planId: "pro", total: 0, allocated: 0, used: 0, metadata: {} } as any);
  await db.insert(tenants).values({ id: district, name: "D01 District", type: "B2B_DISTRICT", settings: {} } as any);
  await db.insert(users).values({ id: parentId, email: `d01-parent-${parentId}@aivo.test`, name: "Parent", role: "PARENT", tenantId: district } as any);
  await db.insert(users).values({ id: strangerId, email: `d01-stranger-${strangerId}@aivo.test`, name: "Stranger", role: "PARENT", tenantId: district } as any);
  await db.insert(learners).values({ id: learnerId, tenantId: district, userId: parentId, parentId, name: "D01 Learner" } as any);
  const issued: any = await issueSponsorVouchers(db, { sponsorTenantId: sponsor, issuedBy: parentId, count: 1, tier: "pro" });
  return { db, sponsor, district, parentId, strangerId, learnerId, code: issued.vouchers[0].code as string };
}

async function state(db: any, f: { learnerId: string; sponsor: string; code: string }) {
  const { learners, tenants, billingCoupons } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const [learner] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, f.learnerId));
  const [coupon] = await db.select({ redemptions: billingCoupons.redemptions }).from(billingCoupons).where(eq(billingCoupons.code, f.code));
  const created = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(sql`${tenants.settings}->>'sponsorTenantId' = ${f.sponsor}`);
  return { learnerTenantId: learner.tenantId as string, redemptions: Number(coupon.redemptions ?? 0), familyTenantsCreated: created.length };
}

test("D-01: a parent who is not the learner's guardian is refused before any write", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb } = await import("@aivo/db");
  const { redeemSponsorVoucher } = await import("../src/lib/sponsor-vouchers");
  try {
    const res: any = await redeemSponsorVoucher(f.db, {
      code: f.code,
      parentUserId: f.strangerId,
      parentEmail: null,
      familyTenantId: f.district,
      learnerId: f.learnerId,
      eligibilityAttested: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 403);
    assert.equal(res.code, "not_learner_guardian");
    assert.deepEqual(await state(f.db, f), { learnerTenantId: f.district, redemptions: 0, familyTenantsCreated: 0 });
  } finally {
    await closeDb(f.db);
  }
});

test("D-01: a waitlisted claim rolls back whole, on every retry", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb } = await import("@aivo/db");
  const { redeemSponsorVoucher } = await import("../src/lib/sponsor-vouchers");
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res: any = await redeemSponsorVoucher(f.db, {
        code: f.code,
        parentUserId: f.parentId,
        parentEmail: null,
        familyTenantId: f.district,
        learnerId: f.learnerId,
        eligibilityAttested: true,
      });
      assert.equal(res.status, "waitlisted", `attempt ${attempt}: ${JSON.stringify(res)}`);
      assert.deepEqual(
        await state(f.db, f),
        { learnerTenantId: f.district, redemptions: 0, familyTenantsCreated: 0 },
        `attempt ${attempt}: learner moved, tenant created or voucher consumed`,
      );
    }
  } finally {
    await closeDb(f.db);
  }
});
