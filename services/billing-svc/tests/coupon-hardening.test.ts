/**
 * Coupon-engine hardening tests (DB-backed) — drizzle/0146.
 *
 * Proves the guarantees the hardened engine makes:
 *   - concurrent redemptions can never exceed max_redemptions (atomic claim)
 *   - per-user caps are enforced against the durable ledger
 *   - SUBSCRIPTION/PROVISIONING re-redeems by the same user+tenant are
 *     idempotent (single subscription, alreadyRedeemed response)
 *   - email-bound codes reject other accounts and never leak the assignment
 *   - starts_at windows reject with not_active_yet
 *   - the public validate endpoint is per-IP rate-limited
 *   - bulk generation mints unique, high-entropy, redeemable codes
 *   - the redemption ledger records succeeded AND failed attempts
 *   - the analytics endpoint aggregates the ledger
 *
 * Skips when DATABASE_URL is unset (mirrors the other billing-svc tests).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { sql } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;

let identityStub: http.Server | null = null;
const prevIdentityUrl = process.env.IDENTITY_SVC_URL;

before(async () => {
  if (SKIP) return;
  identityStub = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const valid = body.token === "valid-step-up" && body.scope === "config:update";
      res.writeHead(valid ? 200 : 401, { "content-type": "application/json" });
      res.end(JSON.stringify(valid ? { valid: true, jti: randomUUID(), scope: body.scope } : { valid: false, reason: "missing_or_invalid" }));
    });
  });
  await new Promise<void>((resolve) => identityStub!.listen(0, "127.0.0.1", resolve));
  const addr = identityStub.address() as AddressInfo;
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (identityStub) await new Promise<void>((resolve) => identityStub!.close(() => resolve()));
  if (prevIdentityUrl === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = prevIdentityUrl;
});

function adminWriteHeaders(adminAuth: string, idemKey?: string, stepUpToken: string | null = "valid-step-up") {
  const h: Record<string, string> = {
    authorization: adminAuth,
    "content-type": "application/json",
  };
  if (idemKey !== "") h["idempotency-key"] = idemKey ?? `coupon-hard-${randomUUID()}`;
  if (stepUpToken) h["x-step-up-token"] = stepUpToken;
  return h;
}

function uniq(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`.toUpperCase();
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerCouponRoutes } = await import("../src/routes/coupons.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerCouponRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedAdminToken(db: any): Promise<string> {
  const { users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const [admin] = await db
    .insert(users)
    .values({
      email: `coupon-hard-admin-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@aivo.dev`,
      name: "Coupon Hardening Admin",
      role: "PLATFORM_ADMIN",
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  return signJWT({
    sub: admin.id,
    role: "PLATFORM_ADMIN",
    email: admin.email,
    tenantId: null,
    name: admin.name,
  } as any);
}

/** A parent user inside their own tenant, with a matching JWT. */
async function seedParent(db: any, email?: string) {
  const { users, tenants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Coupon Family ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      type: "B2C_FAMILY",
    } as any)
    .returning();
  const finalEmail =
    email ?? `coupon-parent-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@aivo.dev`;
  const [user] = await db
    .insert(users)
    .values({
      email: finalEmail,
      name: "Coupon Parent",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: user.id,
    role: "PARENT",
    email: finalEmail,
    tenantId: tenant.id,
    name: user.name,
  } as any);
  return { userId: user.id as string, tenantId: tenant.id as string, email: finalEmail, token };
}

async function createCoupon(app: any, adminAuth: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/admin/coupons",
    headers: adminWriteHeaders(adminAuth),
    payload: JSON.stringify(payload),
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json();
}

function redeem(app: any, token: string, code: string, tenantId: string) {
  return app.inject({
    method: "POST",
    url: "/api/billing/coupons/redeem",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: JSON.stringify({ code, tenantId }),
  });
}

// ── race safety ───────────────────────────────────────────────────────────────

test("concurrent redemptions cannot exceed max_redemptions", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { sql } = await import("drizzle-orm");
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const code = uniq("RACE");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "SUBSCRIPTION",
      grantsDurationDays: 30,
      maxRedemptions: 3,
    });

    // 8 distinct parents (each in their own tenant) race for 3 slots.
    const parents = await Promise.all(Array.from({ length: 8 }, () => seedParent(db)));
    const results = await Promise.all(
      parents.map((p) => redeem(app, p.token, code, p.tenantId)),
    );
    const succeeded = results.filter((r: any) => r.statusCode === 200);
    const exhausted = results.filter(
      (r: any) => r.statusCode === 422 && r.json().reason === "exhausted",
    );
    assert.equal(succeeded.length, 3, "exactly max_redemptions redemptions succeed");
    assert.equal(exhausted.length, 5, "the rest are rejected as exhausted");

    // The counter never exceeds the cap, and exactly 3 subscriptions exist.
    const counter = (await db.execute(sql`
      SELECT redemptions FROM billing_coupons WHERE code = ${code}
    `)) as any;
    const counterRows = Array.isArray(counter) ? counter : (counter.rows ?? []);
    assert.equal(Number(counterRows[0].redemptions), 3);

    const subs = (await db.execute(sql`
      SELECT COUNT(*)::int AS n FROM subscriptions WHERE metadata ->> 'couponCode' = ${code}
    `)) as any;
    const subRows = Array.isArray(subs) ? subs : (subs.rows ?? []);
    assert.equal(Number(subRows[0].n), 3, "exactly 3 subscriptions provisioned");
  } finally {
    await teardown(app, db);
  }
});

// ── idempotent re-redeem ──────────────────────────────────────────────────────

test("same user+tenant re-redeem is idempotent (single subscription)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { sql } = await import("drizzle-orm");
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const code = uniq("IDEM");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "SUBSCRIPTION",
      grantsDurationDays: 60,
      maxRedemptions: 10,
    });

    const parent = await seedParent(db);
    const first = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().alreadyRedeemed, undefined);

    const second = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().alreadyRedeemed, true);
    assert.equal(second.json().grantsDurationDays, 60);

    const subs = (await db.execute(sql`
      SELECT COUNT(*)::int AS n FROM subscriptions
      WHERE metadata ->> 'couponCode' = ${code} AND tenant_id = ${parent.tenantId}
    `)) as any;
    const subRows = Array.isArray(subs) ? subs : (subs.rows ?? []);
    assert.equal(Number(subRows[0].n), 1, "no double provisioning");

    // The slot was only claimed once.
    const counter = (await db.execute(sql`
      SELECT redemptions FROM billing_coupons WHERE code = ${code}
    `)) as any;
    const counterRows = Array.isArray(counter) ? counter : (counter.rows ?? []);
    assert.equal(Number(counterRows[0].redemptions), 1);
  } finally {
    await teardown(app, db);
  }
});

// ── per-user cap ──────────────────────────────────────────────────────────────

test("max_redemptions_per_user caps repeat DISCOUNT redemptions", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const code = uniq("PERUSER");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "DISCOUNT",
      discountPct: 20,
      maxRedemptions: 100,
      maxRedemptionsPerUser: 1,
    });

    const parent = await seedParent(db);
    const first = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(first.statusCode, 200, first.body);
    // RT-01: a DISCOUNT redemption RESERVES the slot (nothing is "applied"
    // until the provider confirms the discounted payment).
    assert.equal(first.json().status, "reserved");
    const reservationId = first.json().reservationId as string;
    assert.ok(reservationId);

    // Re-redeeming while the reservation is live is double-click safe: the
    // SAME reservation comes back, no second slot is burned.
    const second = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().reservationId, reservationId);
    assert.equal(second.json().alreadyReserved, true);

    // Once the reservation is CONSUMED (provider-confirmed payment), the
    // per-user cap refuses another redemption.
    const { consumeReservationForSession, attachReservationToCheckout } = await import(
      "../src/lib/discount-reservations.js"
    );
    const sessionId = `cs_test_peruser_${Date.now()}`;
    await attachReservationToCheckout(db, reservationId, {
      checkoutSessionId: sessionId,
      stripeCouponId: "AIVO-DISC-TEST-20",
    });
    const consumed = await consumeReservationForSession(db, {
      id: sessionId,
      amountDiscountCents: 800,
      currency: "usd",
    });
    assert.equal(consumed?.status, "consumed");
    const third = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(third.statusCode, 422, third.body);
    assert.equal(third.json().reason, "per_user_limit_reached");

    // A different user still redeems fine.
    const other = await seedParent(db);
    const fourth = await redeem(app, other.token, code, other.tenantId);
    assert.equal(fourth.statusCode, 200, fourth.body);
  } finally {
    await teardown(app, db);
  }
});

// ── email binding ─────────────────────────────────────────────────────────────

test("email-bound coupon rejects other accounts, never leaks the assignment", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const assignee = await seedParent(db);
    const stranger = await seedParent(db);
    const code = uniq("BOUND");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "SUBSCRIPTION",
      grantsDurationDays: 30,
      // Uppercased on purpose: matching must be case-insensitive.
      assignedEmail: assignee.email.toUpperCase(),
    });

    // Public validation reveals THAT the code is bound, never to whom.
    const validated = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/validate",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${Date.now() % 250}.1` },
      payload: JSON.stringify({ code }),
    });
    assert.equal(validated.statusCode, 200);
    assert.equal(validated.json().emailBound, true);
    assert.ok(!validated.body.includes(assignee.email.split("@")[0]), "no email leak");

    const denied = await redeem(app, stranger.token, code, stranger.tenantId);
    assert.equal(denied.statusCode, 403, denied.body);
    assert.equal(denied.json().error, "coupon_not_assigned_to_user");

    const granted = await redeem(app, assignee.token, code, assignee.tenantId);
    assert.equal(granted.statusCode, 200, granted.body);
  } finally {
    await teardown(app, db);
  }
});

// ── starts_at window ──────────────────────────────────────────────────────────

test("starts_at in the future rejects with not_active_yet", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const code = uniq("NOTYET");
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    await createCoupon(app, adminAuth, {
      code,
      couponType: "DISCOUNT",
      discountPct: 15,
      startsAt: tomorrow,
    });

    const validated = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/validate",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${Date.now() % 250}.2` },
      payload: JSON.stringify({ code }),
    });
    assert.equal(validated.statusCode, 200);
    assert.equal(validated.json().valid, false);
    assert.equal(validated.json().reason, "not_active_yet");

    const parent = await seedParent(db);
    const denied = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(denied.statusCode, 422, denied.body);
    assert.equal(denied.json().reason, "not_active_yet");
  } finally {
    await teardown(app, db);
  }
});

// ── validate rate limit ───────────────────────────────────────────────────────

test("public validate endpoint is per-IP rate-limited", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    // Unique IP per run so repeated test executions never share a bucket.
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    let limited = 0;
    for (let i = 0; i < 31; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/billing/coupons/validate",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        payload: JSON.stringify({ code: `PROBE_${i}` }),
      });
      if (res.statusCode === 429) limited++;
    }
    assert.equal(limited, 1, "the 31st request in the window is limited");

    // A different IP is unaffected (per-subject buckets).
    const other = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/validate",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7" },
      payload: JSON.stringify({ code: "PROBE_OTHER" }),
    });
    assert.notEqual(other.statusCode, 429);
  } finally {
    await teardown(app, db);
  }
});

// ── bulk generation ───────────────────────────────────────────────────────────

test("bulk generation mints unique redeemable codes; CSV email binding works", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const campaign = uniq("CAMP");

    const res = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth),
      payload: JSON.stringify({
        count: 25,
        prefix: "PILOT",
        campaign,
        couponType: "SUBSCRIPTION",
        grantsDurationDays: 90,
      }),
    });
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json();
    assert.equal(body.count, 25);
    assert.equal(body.codes.length, 25);
    assert.equal(new Set(body.codes).size, 25, "codes are unique");
    for (const code of body.codes) {
      assert.match(code, /^PILOT-[A-HJ-NP-Z2-9]{10}$/, `unambiguous alphabet: ${code}`);
    }

    // Bulk codes default to single-use and are really redeemable.
    const parent = await seedParent(db);
    const redeemed = await redeem(app, parent.token, body.codes[0], parent.tenantId);
    assert.equal(redeemed.statusCode, 200, redeemed.body);
    const again = await seedParent(db);
    const exhausted = await redeem(app, again.token, body.codes[0], again.tenantId);
    assert.equal(exhausted.statusCode, 422);
    assert.equal(exhausted.json().reason, "exhausted");

    // Email-assigned batch: count mismatch is rejected, binding is honored.
    const mismatch = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth),
      payload: JSON.stringify({
        count: 2,
        prefix: "PILOT",
        couponType: "SUBSCRIPTION",
        grantsDurationDays: 30,
        assignedEmails: ["only-one@aivo.dev"],
      }),
    });
    assert.equal(mismatch.statusCode, 400);
    assert.equal(mismatch.json().error, "assigned_emails_count_mismatch");

    const boundParent = await seedParent(db);
    const bound = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth),
      payload: JSON.stringify({
        count: 1,
        prefix: "PILOT",
        couponType: "SUBSCRIPTION",
        grantsDurationDays: 30,
        assignedEmails: [boundParent.email],
      }),
    });
    assert.equal(bound.statusCode, 201, bound.body);
    const boundCode = bound.json().codes[0];
    const strangerParent = await seedParent(db);
    const strangerDenied = await redeem(app, strangerParent.token, boundCode, strangerParent.tenantId);
    assert.equal(strangerDenied.statusCode, 403);
    const assigneeOk = await redeem(app, boundParent.token, boundCode, boundParent.tenantId);
    assert.equal(assigneeOk.statusCode, 200, assigneeOk.body);
  } finally {
    await teardown(app, db);
  }
});

test("bulk generation requires platform admin", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const parent = await seedParent(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: { authorization: `Bearer ${parent.token}`, "content-type": "application/json" },
      payload: JSON.stringify({ count: 5, couponType: "DISCOUNT", discountPct: 10 }),
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await teardown(app, db);
  }
});

// ── redemption ledger + analytics ─────────────────────────────────────────────

test("ledger records succeeded and failed attempts; analytics aggregates them", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const campaign = uniq("LEDGER");
    const code = uniq("LEDG");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "SUBSCRIPTION",
      grantsDurationDays: 30,
      maxRedemptions: 1,
      campaign,
    });

    const winner = await seedParent(db);
    const loser = await seedParent(db);
    assert.equal((await redeem(app, winner.token, code, winner.tenantId)).statusCode, 200);
    assert.equal((await redeem(app, loser.token, code, loser.tenantId)).statusCode, 422);

    const ledger = await app.inject({
      method: "GET",
      url: `/api/billing/admin/coupons/${code}/redemptions`,
      headers: { authorization: adminAuth },
    });
    assert.equal(ledger.statusCode, 200, ledger.body);
    const rows = ledger.json().redemptions;
    assert.equal(rows.length, 2);
    const succeeded = rows.filter((r: any) => r.status === "succeeded");
    const failed = rows.filter((r: any) => r.status === "failed");
    assert.equal(succeeded.length, 1);
    assert.equal(failed.length, 1);
    assert.equal(failed[0].failure_reason, "exhausted");
    assert.equal(succeeded[0].campaign, campaign);
    assert.equal(succeeded[0].email, winner.email);

    // The ledger is admin-only.
    const denied = await app.inject({
      method: "GET",
      url: `/api/billing/admin/coupons/${code}/redemptions`,
      headers: { authorization: `Bearer ${winner.token}` },
    });
    assert.equal(denied.statusCode, 403);

    const analytics = await app.inject({
      method: "GET",
      url: "/api/billing/admin/coupons/analytics",
      headers: { authorization: adminAuth },
    });
    assert.equal(analytics.statusCode, 200, analytics.body);
    const stats = analytics.json();
    assert.ok(stats.totals.succeeded >= 1);
    assert.ok(stats.totals.failed >= 1);
    assert.ok(stats.totals.codes >= 1);
    const campaignRow = stats.byCampaign.find((c: any) => c.campaign === campaign);
    assert.ok(campaignRow, "campaign appears in analytics");
    assert.equal(campaignRow.succeeded, 1);
    assert.equal(campaignRow.failed, 1);
    assert.ok(Array.isArray(stats.last30Days));
    assert.ok(
      stats.failureReasons.some((f: any) => f.reason === "exhausted"),
      "failure reasons aggregated",
    );
  } finally {
    await teardown(app, db);
  }
});

// ── D18 T8 (MK-7): PROVISIONING coupon role & catalogue validation ───────────

test("D18 T8 (MK-7): PROVISIONING coupon refuses parent/teacher and invalid tier/plan, accepts tenant admin", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { signJWT } = await import("@aivo/security");
    const { sql } = await import("drizzle-orm");
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const parent = await seedParent(db);

    // 1. Creation rejects bogus tier or plan not in catalogue.
    const badTier = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth),
      payload: JSON.stringify({
        code: uniq("T8BADTIER"),
        couponType: "PROVISIONING",
        grantsTier: "BOGUS_TIER",
        grantsPlan: "enterprise",
        grantsDurationDays: 30,
      }),
    });
    assert.equal(badTier.statusCode, 400);
    assert.equal(badTier.json().error, "invalid_provisioning_tier");

    const badPlan = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth),
      payload: JSON.stringify({
        code: uniq("T8BADPLAN"),
        couponType: "PROVISIONING",
        grantsTier: "B2B_SEAT_LICENSED",
        grantsPlan: "unlimited_forever_fake",
        grantsDurationDays: 30,
      }),
    });
    assert.equal(badPlan.statusCode, 400);
    assert.equal(badPlan.json().error, "invalid_provisioning_plan");

    // 2. Valid PROVISIONING coupon refuses PARENT and TEACHER tokens (403).
    const code = uniq("T8PILOT");
    await createCoupon(app, adminAuth, {
      code,
      couponType: "PROVISIONING",
      grantsTier: "B2B_SEAT_LICENSED",
      grantsPlan: "district",
      grantsSeatLimit: 25,
      grantsDurationDays: 90,
      maxRedemptions: 5,
    });

    const parentRes = await redeem(app, parent.token, code, parent.tenantId);
    assert.equal(parentRes.statusCode, 403, parentRes.body);
    assert.equal(parentRes.json().error, "provisioning_requires_tenant_admin");

    const teacherToken = await signJWT({
      sub: parent.userId,
      tenantId: parent.tenantId,
      role: "TEACHER",
      email: parent.email,
    } as any);
    const teacherRes = await redeem(app, teacherToken, code, parent.tenantId);
    assert.equal(teacherRes.statusCode, 403, teacherRes.body);
    assert.equal(teacherRes.json().error, "provisioning_requires_tenant_admin");

    // 3. DISTRICT_ADMIN for the same tenant succeeds and provisions the entitlement.
    const districtAdminToken = await signJWT({
      sub: parent.userId,
      tenantId: parent.tenantId,
      role: "DISTRICT_ADMIN",
      email: parent.email,
    } as any);
    const adminRes = await redeem(app, districtAdminToken, code, parent.tenantId);
    assert.equal(adminRes.statusCode, 200, adminRes.body);
    assert.equal(adminRes.json().ok, true);
    assert.equal(adminRes.json().couponType, "PROVISIONING");

    // 4. Even a pre-existing DB coupon with an uncatalogued tier/plan is refused at redeem time.
    const corruptCode = uniq("T8CORRUPT");
    await db.execute(sql`
      INSERT INTO billing_coupons (
        code, discount_pct, coupon_type, grants_tier, grants_plan, grants_duration_days, active
      ) VALUES (${corruptCode}, 0, 'PROVISIONING', 'NOT_A_TIER', 'not_a_plan', 30, true)
    `);
    const corruptRes = await redeem(app, districtAdminToken, corruptCode, parent.tenantId);
    assert.equal(corruptRes.statusCode, 422, corruptRes.body);
    assert.equal(corruptRes.json().reason, "invalid_provisioning_catalogue");
  } finally {
    await teardown(app, db);
  }
});

// ── D18 T14 (MK-4): coupon create/bulk step-up, idempotency, campaign gate, audit ──

test("D18 T14 (MK-4): coupon create & bulk require step-up and idempotency, report auditDelivered, and gate uncampaigned DISCOUNT codes", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { priceCampaignGate } = await import("../src/lib/price-campaigns.js");
    const adminAuth = `Bearer ${await seedAdminToken(db)}`;
    const code = uniq("T14CREATE");
    const payload = { code, couponType: "DISCOUNT", discountPct: 15 };

    // 1. Missing Idempotency-Key -> 428
    const noIdem = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, "", "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(noIdem.statusCode, 428);
    assert.equal(noIdem.json().code, "idempotency_key_required");

    // 2. Missing step-up -> 401 and does NOT consume the idempotency key
    const idemKey = `t14-create-${randomUUID()}`;
    const noStepUp = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, null),
      payload: JSON.stringify(payload),
    });
    assert.equal(noStepUp.statusCode, 401);
    assert.equal(noStepUp.json().code, "step_up_required");

    // 3. Valid step-up + idempotency key -> 201 with auditDelivered: true
    const ok = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(ok.statusCode, 201, ok.body);
    assert.equal(ok.json().auditDelivered, true);

    // 4. Replay with same Idempotency-Key + same body -> 201 replayed, no duplicate
    const replay = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, null),
      payload: JSON.stringify(payload),
    });
    assert.equal(replay.statusCode, 201, replay.body);
    assert.equal(replay.json().replayed, true);
    assert.equal(replay.json().code, code);

    // 5. Same Idempotency-Key + different body -> 409 idempotency_conflict
    const conflict = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify({ code: uniq("T14OTHER"), couponType: "DISCOUNT", discountPct: 25 }),
    });
    assert.equal(conflict.statusCode, 409);
    assert.equal(conflict.json().code, "idempotency_conflict");

    // 6. Bulk create also enforces idempotency + step-up + auditDelivered + replay
    const bulkNoIdem = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, "", "valid-step-up"),
      payload: JSON.stringify({ count: 2, prefix: "T14B", couponType: "DISCOUNT", discountPct: 10 }),
    });
    assert.equal(bulkNoIdem.statusCode, 428);

    const bulkKey = `t14-bulk-${randomUUID()}`;
    const bulkPayload = { count: 2, prefix: "T14B", couponType: "DISCOUNT", discountPct: 10 };
    const bulkNoStepUp = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, bulkKey, null),
      payload: JSON.stringify(bulkPayload),
    });
    assert.equal(bulkNoStepUp.statusCode, 401);

    const bulkOk = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, bulkKey, "valid-step-up"),
      payload: JSON.stringify(bulkPayload),
    });
    assert.equal(bulkOk.statusCode, 201, bulkOk.body);
    assert.equal(bulkOk.json().auditDelivered, true);

    const bulkReplay = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, bulkKey, null),
      payload: JSON.stringify(bulkPayload),
    });
    assert.equal(bulkReplay.statusCode, 201, bulkReplay.body);
    assert.equal(bulkReplay.json().replayed, true);
    assert.deepEqual(bulkReplay.json().codes, bulkOk.json().codes);

    // 7. Campaign gate applies to EVERY DISCOUNT code, even one with NO campaign row
    assert.equal(
      await priceCampaignGate(db, code, { planId: "pro", channel: "web_checkout" }),
      "inactive",
    );
  } finally {
    await teardown(app, db);
  }
});

// ── Close-out A4: bulk coupon creation + idempotency record must be one transaction ──

test("A4: bulk coupon creation rolls back on mid-batch failure so retry with same Idempotency-Key creates exactly count codes", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const adminAuth = `Bearer ${await seedAdminToken(db)}`;
  const prefix = `A4TX${randomUUID().slice(0, 6).toUpperCase()}`;
  const trigFn = `fail_second_${prefix.toLowerCase()}`;
  const trigName = `trg_${trigFn}`;

  try {
    // Fault-inject on the 2nd insert for this prefix inside Postgres itself so
    // the real HTTP handler stops part-way through a 3-code bulk request.
    await db.execute(sql.raw(`
      CREATE OR REPLACE FUNCTION ${trigFn}() RETURNS trigger AS $$
      DECLARE existing_cnt integer;
      BEGIN
        IF NEW.code LIKE '${prefix}-%' THEN
          SELECT COUNT(*) INTO existing_cnt FROM billing_coupons WHERE code LIKE '${prefix}-%';
          IF existing_cnt >= 1 THEN
            RAISE EXCEPTION 'a4_injected_mid_batch_failure';
          END IF;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS ${trigName} ON billing_coupons;
      CREATE TRIGGER ${trigName}
        BEFORE INSERT ON billing_coupons
        FOR EACH ROW EXECUTE FUNCTION ${trigFn}();
    `));

    const idemKey = `a4-bulk-tx-${randomUUID()}`;
    const payload = { count: 3, prefix, couponType: "DISCOUNT", discountPct: 10 };

    // Attempt 1 fails part-way (after row 1).
    const first = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(first.statusCode, 500, `expected 500 on mid-batch fault, got ${first.statusCode}: ${first.body}`);

    // Remove the fault trigger before retrying with the same Idempotency-Key.
    await db.execute(sql.raw(`
      DROP TRIGGER IF EXISTS ${trigName} ON billing_coupons;
      DROP FUNCTION IF EXISTS ${trigFn}();
    `));

    const countAfterFail = await db.execute(
      sql`SELECT COUNT(*)::int AS c FROM billing_coupons WHERE code LIKE ${`${prefix}-%`}`,
    );
    assert.equal(Number(((countAfterFail as any).rows ?? countAfterFail)[0].c), 0, "mid-batch failure must leave zero orphan codes");

    // Attempt 2 retries with the same Idempotency-Key and must create exactly 3 codes.
    const retry = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(retry.statusCode, 201, retry.body);
    assert.equal(retry.json().codes.length, 3);

    const countAfterRetry = await db.execute(
      sql`SELECT COUNT(*)::int AS c FROM billing_coupons WHERE code LIKE ${`${prefix}-%`}`,
    );
    assert.equal(Number(((countAfterRetry as any).rows ?? countAfterRetry)[0].c), 3, "retry must result in exactly count codes");

    // Attempt 3 with the same Idempotency-Key replays the exact same 3 codes and writes nothing new.
    const replay = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons/bulk",
      headers: adminWriteHeaders(adminAuth, idemKey, null),
      payload: JSON.stringify(payload),
    });
    assert.equal(replay.statusCode, 201, replay.body);
    assert.equal(replay.json().replayed, true);
    assert.deepEqual(replay.json().codes, retry.json().codes);

    const countAfterReplay = await db.execute(
      sql`SELECT COUNT(*)::int AS c FROM billing_coupons WHERE code LIKE ${`${prefix}-%`}`,
    );
    assert.equal(Number(((countAfterReplay as any).rows ?? countAfterReplay)[0].c), 3);
  } finally {
    await db.execute(sql.raw(`
      DROP TRIGGER IF EXISTS ${trigName} ON billing_coupons;
      DROP FUNCTION IF EXISTS ${trigFn}();
    `)).catch(() => {});
    await db.execute(sql`DELETE FROM billing_coupons WHERE code LIKE ${`${prefix}-%`}`).catch(() => {});
    await teardown(app, db);
  }
});

test("A4 single-code: single coupon creation rolls back if idempotency save fails, and replays cleanly on retry", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const adminAuth = `Bearer ${await seedAdminToken(db)}`;
  const code = uniq("A4SINGLE");
  const idemKey = `a4-single-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const trigFn = `a4_fail_idem_${Date.now()}`;
  const trigName = `trg_${trigFn}`;

  try {

    // Fault-inject a Postgres BEFORE UPDATE failure on idempotency_keys for this
    // key so saveCouponIdempotency() throws inside the transaction.
    await db.execute(sql.raw(`
      CREATE OR REPLACE FUNCTION ${trigFn}() RETURNS trigger AS $$
      BEGIN
        IF NEW.idempotency_key = '${idemKey}' THEN
          RAISE EXCEPTION 'injected_idempotency_save_failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER ${trigName}
        BEFORE UPDATE ON idempotency_keys
        FOR EACH ROW EXECUTE FUNCTION ${trigFn}();
    `));

    const payload = {
      code,
      couponType: "DISCOUNT",
      discountPct: 10,
      maxRedemptions: 1,
    };

    const first = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(first.statusCode, 500, `expected 500 from injected idempotency failure, got ${first.statusCode}: ${first.body}`);

    await db.execute(sql.raw(`
      DROP TRIGGER IF EXISTS ${trigName} ON idempotency_keys;
      DROP FUNCTION IF EXISTS ${trigFn}();
    `));

    // Because insertCoupon + saveCouponIdempotency share one transaction, zero
    // orphan coupon row may remain after the failure.
    const countAfterFail = await db.execute(
      sql`SELECT COUNT(*)::int AS c FROM billing_coupons WHERE code = ${code}`,
    );
    assert.equal(Number(((countAfterFail as any).rows ?? countAfterFail)[0].c), 0, "idempotency save failure must roll back the coupon row");

    // Retry with the same Idempotency-Key succeeds with 201 and creates the code once.
    const retry = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, "valid-step-up"),
      payload: JSON.stringify(payload),
    });
    assert.equal(retry.statusCode, 201, retry.body);
    assert.equal(retry.json().code, code);

    // Attempt 3 replays the cached 201 without hitting duplicate_code.
    const replay = await app.inject({
      method: "POST",
      url: "/api/billing/admin/coupons",
      headers: adminWriteHeaders(adminAuth, idemKey, null),
      payload: JSON.stringify(payload),
    });
    assert.equal(replay.statusCode, 201, replay.body);
    assert.equal(replay.json().replayed, true);
    assert.equal(replay.json().code, code);
  } finally {
    await db.execute(sql.raw(`
      DROP TRIGGER IF EXISTS ${trigName} ON idempotency_keys;
      DROP FUNCTION IF EXISTS ${trigFn}();
    `)).catch(() => {});
    await db.execute(sql`DELETE FROM billing_coupons WHERE code = ${code}`).catch(() => {});
    await teardown(app, db);
  }
});
