/**
 * D18 T8 (MK-7) & T14 (MK-4) — DB-free hermetic verification tests.
 *
 * Runs without `DATABASE_URL` (never skipped) so CI and local environments
 * without Postgres still lock down:
 *   - T8: PROVISIONING coupon role gate (PARENT / TEACHER refused with 403
 *     `provisioning_requires_tenant_admin`) and catalogue validation of
 *     `grants_tier` / `grants_plan` before any DB write executes;
 *   - T14: universal `priceCampaignGate` (refuses DISCOUNT codes without a
 *     published campaign row as `"inactive"`) and mandatory `Idempotency-Key`
 *     (428) + `x-step-up-token` (`config:update`, 401) on coupon create & bulk.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import {
  InvalidProvisioningGrantError,
  isValidProvisioningPlan,
  isValidProvisioningTier,
  provisionTenantEntitlement,
} from "../src/lib/provision-tenant.js";
import { priceCampaignGate } from "../src/lib/price-campaigns.js";
import { registerCouponRoutes } from "../src/routes/coupons.js";

const TENANT_ID = "d1800000-0008-4000-8000-000000000001";
const USER_ID = "d1800000-0008-4000-8000-000000000002";

function stubDb(rowsByCall: Array<unknown[]> = []) {
  let idx = 0;
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
    execute: async () => {
      const rows = rowsByCall[idx] ?? [];
      idx++;
      return { rows };
    },
    transaction: async () => {
      throw new Error("unexpected transaction in hermetic refusal test");
    },
  };
}

test("D18 T8: catalogue helpers reject uncatalogued tiers/plans before any DB write", async () => {
  assert.equal(isValidProvisioningTier("B2B_SEAT_LICENSED"), true);
  assert.equal(isValidProvisioningTier("PILOT"), true);
  assert.equal(isValidProvisioningTier("NOT_A_TIER"), false);
  assert.equal(isValidProvisioningTier(""), false);

  assert.equal(isValidProvisioningPlan("district"), true);
  assert.equal(isValidProvisioningPlan("pro"), true);
  assert.equal(isValidProvisioningPlan("unlimited_forever_fake"), false);
  assert.equal(isValidProvisioningPlan(""), false);

  let executed = 0;
  const tx = {
    execute: async () => {
      executed++;
      return { rows: [] };
    },
  };

  await assert.rejects(
    () =>
      provisionTenantEntitlement(tx, {
        tenantId: TENANT_ID,
        userId: USER_ID,
        tier: "NOT_A_TIER",
        plan: "district",
        seatLimit: 10,
        durationDays: 30,
        couponCode: "PILOT-BAD",
        provisionedBy: "coupon",
      }),
    (err: unknown) =>
      err instanceof InvalidProvisioningGrantError && err.field === "tier",
  );
  await assert.rejects(
    () =>
      provisionTenantEntitlement(tx, {
        tenantId: TENANT_ID,
        userId: USER_ID,
        tier: "B2B_SEAT_LICENSED",
        plan: "unlimited_forever_fake",
        seatLimit: 10,
        durationDays: 30,
        couponCode: "PILOT-BAD",
        provisionedBy: "coupon",
      }),
    (err: unknown) =>
      err instanceof InvalidProvisioningGrantError && err.field === "plan",
  );
  assert.equal(executed, 0, "catalogue rejection must happen before any SQL executes");
});

test("D18 T8: PROVISIONING coupon redeem refuses PARENT and TEACHER tokens with 403", async () => {
  const provisioningRow = {
    code: "PILOT-HERMETIC",
    coupon_type: "PROVISIONING",
    discount_pct: 0,
    active: true,
    max_redemptions: 10,
    max_redemptions_per_user: 1,
    times_redeemed: 0,
    starts_at: null,
    expires_at: null,
    assigned_email: null,
    grants_tier: "B2B_SEAT_LICENSED",
    grants_plan: "district",
    grants_seat_limit: 25,
    grants_duration_days: 90,
  };

  for (const role of ["PARENT", "TEACHER"] as const) {
    const app = Fastify({ logger: false });
    // Execute 0: consumeRateLimit; Execute 1: lookupCoupon; Execute 2: recordFailure ledger.
    registerCouponRoutes(app, stubDb([[{ count: 1, reset_at: new Date(Date.now() + 60_000).toISOString() }], [provisioningRow], []]));
    await app.ready();
    try {
      const token = await signJWT({
        sub: USER_ID,
        tenantId: TENANT_ID,
        role,
        email: `${role.toLowerCase()}@example.test`,
      } as never);
      const res = await app.inject({
        method: "POST",
        url: "/api/billing/coupons/redeem",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        payload: JSON.stringify({ code: "PILOT-HERMETIC", tenantId: TENANT_ID }),
      });
      assert.equal(res.statusCode, 403, `${role} must receive 403 on PROVISIONING redeem`);
      assert.equal(res.json().error, "provisioning_requires_tenant_admin");
    } finally {
      await app.close();
    }
  }
});

test("D18 T14: priceCampaignGate fails closed when no published campaign row exists", async () => {
  // Missing campaign row must refuse with "inactive" (failed open as null before ad7bc609).
  const noRow = await priceCampaignGate(stubDb([[]]), "ORPHAN20", {
    planId: "pro",
    channel: "web_checkout",
  });
  assert.equal(noRow, "inactive");

  // Draft campaign row must refuse with "inactive".
  const draft = await priceCampaignGate(
    stubDb([[{ lifecycle: "draft", plan_ids: ["pro"], channels: ["web_checkout"] }]]),
    "DRAFT20",
    { planId: "pro", channel: "web_checkout" },
  );
  assert.equal(draft, "inactive");

  // Published campaign enforces plan and channel eligibility.
  const wrongPlan = await priceCampaignGate(
    stubDb([[{ lifecycle: "published", plan_ids: ["premium"], channels: ["web_checkout"] }]]),
    "PUB20",
    { planId: "pro", channel: "web_checkout" },
  );
  assert.equal(wrongPlan, "plan_not_eligible");

  const wrongChannel = await priceCampaignGate(
    stubDb([[{ lifecycle: "published", plan_ids: ["pro"], channels: ["household_checkout"] }]]),
    "PUB20",
    { planId: "pro", channel: "web_checkout" },
  );
  assert.equal(wrongChannel, "channel_not_eligible");

  const allowed = await priceCampaignGate(
    stubDb([[{ lifecycle: "published", plan_ids: ["pro"], channels: ["web_checkout"] }]]),
    "PUB20",
    { planId: "pro", channel: "web_checkout" },
  );
  assert.equal(allowed, null);
});

test("D18 T14: coupon create and bulk require Idempotency-Key (428) and step-up (401)", async () => {
  const adminToken = await signJWT({
    sub: USER_ID,
    role: "PLATFORM_ADMIN",
    email: "finance@aivo.internal",
  } as never);

  for (const [url, payload] of [
    ["/api/billing/admin/coupons", { code: "T14HERM", discountPct: 15 }],
    ["/api/billing/admin/coupons/bulk", { count: 2, prefix: "T14", discountPct: 15 }],
  ] as const) {
    // 1. Missing Idempotency-Key → 428 before touching step-up or DB insert.
    const appNoIdem = Fastify({ logger: false });
    registerCouponRoutes(appNoIdem, stubDb([]));
    await appNoIdem.ready();
    try {
      const res = await appNoIdem.inject({
        method: "POST",
        url,
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
        },
        payload: JSON.stringify(payload),
      });
      assert.equal(res.statusCode, 428, `${url} without Idempotency-Key must return 428`);
    } finally {
      await appNoIdem.close();
    }

    // 2. Valid Idempotency-Key (no prior row) but missing x-step-up-token → 401 step_up_required.
    const appNoStepUp = Fastify({ logger: false });
    registerCouponRoutes(appNoStepUp, stubDb([[]]));
    await appNoStepUp.ready();
    try {
      const res = await appNoStepUp.inject({
        method: "POST",
        url,
        headers: {
          authorization: `Bearer ${adminToken}`,
          "content-type": "application/json",
          "idempotency-key": "d18-t14-hermetic-key-0001",
        },
        payload: JSON.stringify(payload),
      });
      assert.equal(res.statusCode, 401, `${url} without x-step-up-token must return 401`);
      const body = res.json();
      assert.equal(body.code, "step_up_required");
      assert.equal(body.scope, "config:update");
    } finally {
      await appNoStepUp.close();
    }
  }
});
