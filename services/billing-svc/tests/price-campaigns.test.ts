/**
 * Round-2 S2 — price campaign console (routes/price-campaigns.ts) against
 * real Postgres, a fake payment provider (setStripeClientForTests) and a
 * stub identity-svc step-up verifier (single-use grants).
 *
 *   - lifecycle draft → published → revoked over the SAME billing_coupons
 *     row the household quote evaluates (a draft and a revoked campaign are
 *     not applied; a published one is, for its plans only);
 *   - publish/revoke need a step-up grant; a refused step-up changes nothing
 *     and does not consume the Idempotency-Key;
 *   - stale expectedVersion → 409 VERSION_CONFLICT with currentVersion;
 *   - provider failure is recorded truthfully (failed + error, campaign stays
 *     a draft), never as synced; retry sync records the acknowledgement;
 *   - usage/outcomes come from reservations and ledger "succeeded" rows only;
 *   - capability denials are typed; idempotent replay returns the original.
 *
 * Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

const SKIP = !process.env.DATABASE_URL;

// ── fakes ────────────────────────────────────────────────────────────────────

const usedGrants = new Set<string>();
const verifyCalls: Array<{ token: string; scope: string; callerSub: string }> = [];
let identity: http.Server | null = null;

const provider = {
  mode: "ok" as "ok" | "fail" | "no_id",
  coupons: new Map<string, any>(),
  creates: 0,
};
const fakeStripe = {
  coupons: {
    retrieve: async (id: string) => {
      if (provider.mode === "fail") throw Object.assign(new Error("boom"), { type: "StripeAPIError", statusCode: 500 });
      const c = provider.coupons.get(id);
      if (!c) throw Object.assign(new Error("No such coupon"), { statusCode: 404, code: "resource_missing" });
      return c;
    },
    create: async (params: any) => {
      provider.creates += 1;
      if (provider.mode === "fail") throw Object.assign(new Error("boom"), { type: "StripeAPIError", statusCode: 500 });
      if (provider.mode === "no_id") return {};
      const c = { id: params.id, percent_off: params.percent_off, duration: params.duration };
      provider.coupons.set(params.id, c);
      return c;
    },
  },
};

before(async () => {
  if (SKIP) return;
  identity = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      verifyCalls.push({ token: body.token, scope: body.scope, callerSub: body.callerSub });
      const ok =
        typeof body.token === "string" &&
        body.token.startsWith("grant-") &&
        body.scope === "pricing:publish" &&
        !usedGrants.has(body.token);
      if (ok) usedGrants.add(body.token);
      res.writeHead(ok ? 200 : 403, { "content-type": "application/json" });
      res.end(JSON.stringify(ok ? { valid: true, jti: body.token, scope: body.scope } : { valid: false, reason: "invalid-or-expired" }));
    });
  });
  await new Promise<void>((r) => identity!.listen(0, "127.0.0.1", () => r()));
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${(identity!.address() as AddressInfo).port}`;
  const { setStripeClientForTests } = await import("../src/lib/stripe.js");
  setStripeClientForTests(fakeStripe);
});

after(async () => {
  if (SKIP) return;
  const { setStripeClientForTests } = await import("../src/lib/stripe.js");
  setStripeClientForTests(null);
  await new Promise<void>((r) => (identity ? identity.close(() => r()) : r()));
});

// ── harness ──────────────────────────────────────────────────────────────────

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerPriceCampaignRoutes } = await import("../src/routes/price-campaigns.js");
  const { registerCouponRoutes } = await import("../src/routes/coupons.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerPriceCampaignRoutes(app, db);
  registerCouponRoutes(app, db);
  await app.ready();
  const close = async () => {
    await app.close();
    try {
      await (db as any).$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  };
  return { app, db, close };
}

const FINANCE_ID = randomUUID();
async function bearer(role: string, extra: Record<string, unknown> = {}, sub: string = randomUUID()) {
  const { signJWT } = await import("@aivo/security");
  return `Bearer ${await signJWT({ sub, role, email: `${role.toLowerCase()}@aivo.test`, name: "Fran Finance", sid: "sid-1", ...extra } as any)}`;
}
const finance = () => bearer("FINANCE", {}, FINANCE_ID);

const uniqCode = (p = "S2") => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.toUpperCase().slice(0, 40);
const idemKey = () => `test-${randomUUID()}`;

function draftBody(over: Record<string, unknown> = {}) {
  return {
    name: "Spring sale",
    templateKey: "first_charge_pro",
    offer: { kind: "percent_off", percentOff: 25 },
    code: uniqCode(),
    eligibility: { planIds: ["pro"], channels: ["web_checkout", "household_checkout"] },
    // Started yesterday so publish makes it ACTIVE now; ends next year.
    window: {
      startsAt: new Date(Date.now() - 86_400_000).toISOString().slice(0, 16),
      endsAt: `${new Date().getUTCFullYear() + 1}-06-30T23:59`,
      timezone: "UTC",
    },
    limits: { maxRedemptions: 100, maxPerCustomer: 1 },
    duration: { kind: "once", months: null },
    ...over,
  };
}

async function post(app: any, url: string, auth: string | null, body: unknown, headers: Record<string, string> = {}) {
  return app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}), ...headers },
    payload: JSON.stringify(body),
  });
}

async function createDraft(app: any, over: Record<string, unknown> = {}) {
  const res = await post(app, "/api/billing/admin/campaigns", await finance(), draftBody(over), { "idempotency-key": idemKey() });
  assert.equal(res.statusCode, 201, res.body);
  return res.json().campaign;
}

let grantSeq = 0;
const grant = () => `grant-${++grantSeq}-${randomUUID()}`;

async function publish(app: any, id: string, version: number, headers: Record<string, string> = {}) {
  return post(app, `/api/billing/admin/campaigns/${id}/publish`, await finance(), { expectedVersion: version }, {
    "idempotency-key": idemKey(),
    "x-step-up-token": grant(),
    ...headers,
  });
}

async function couponRow(db: any, code: string) {
  const { sql } = await import("drizzle-orm");
  const r: any = await db.execute(sql`SELECT * FROM billing_coupons WHERE code = ${code}`);
  return (Array.isArray(r) ? r : r.rows)[0];
}

async function seedFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const { ensureHouseholdBillingAccount } = await import("../src/lib/household-billing.js");
  const tag = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db.insert(tenants).values({ name: `s2-${tag}`, type: "B2C_FAMILY" } as any).returning();
  const [owner] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "s2-owner", role: "PARENT", email: `s2-owner-${tag}@test.local`, emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "s2 kid (user)", role: "LEARNER", email: `s2-l-${tag}@test.local`, emailVerified: false } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: owner.id, name: "S2 Kid" } as any)
    .returning();
  const household = await ensureHouseholdBillingAccount(db, { accountOwnerId: owner.id, tenantId: tenant.id });
  return { tenant, owner, learner, household };
}

async function quote(db: any, fam: any, code: string, planId: "pro" | "premium" = "pro") {
  const { createPricePreview } = await import("../src/lib/household-billing.js");
  const preview = await createPricePreview(db, {
    householdId: fam.household.id,
    learnerId: fam.learner.id,
    planId,
    billingInterval: "monthly",
    estimateOnly: true,
    campaignCode: code,
    userEmail: fam.owner.email,
  });
  return preview.campaignEvaluation!;
}

// ── tests ────────────────────────────────────────────────────────────────────

test("capability denials are typed: 401 without a bearer, 403 capability_required by role, org roles and impersonation", { skip: SKIP }, async () => {
  const { app, close } = await bootstrap();
  try {
    const list = (auth: string | null) =>
      app.inject({ method: "GET", url: "/api/billing/admin/campaigns", headers: auth ? { authorization: auth } : {} });
    assert.equal((await list(null)).statusCode, 401);
    const support = await list(await bearer("SUPPORT"));
    assert.equal(support.statusCode, 403);
    assert.equal(support.json().code, "capability_required");
    assert.equal(support.json().requiredCapability, "price_campaigns.read");
    assert.equal((await list(await bearer("SALES"))).statusCode, 200, "Sales reads campaigns");
    assert.equal((await list(await bearer("DISTRICT_ADMIN", { permissions: ["price_campaigns:read", "*"] }))).statusCode, 403);
    // A well-formed impersonation token reaches the capability check and is refused there.
    const imp = await list(
      await bearer("FINANCE", {
        imp: true,
        impersonatedBy: randomUUID(),
        act: randomUUID(),
        imp_sid: randomUUID(),
        imp_exp: Math.floor(Date.now() / 1000) + 600,
      }),
    );
    assert.equal(imp.statusCode, 403);
    assert.equal(imp.json().reason, "impersonated_token");

    // Marketing drafts but cannot publish or revoke; Sales cannot draft.
    const mk = await post(app, "/api/billing/admin/campaigns", await bearer("MARKETING"), draftBody(), { "idempotency-key": idemKey() });
    assert.equal(mk.statusCode, 201, mk.body);
    assert.deepEqual(mk.json().campaign.capabilities, [], "Marketing holds no publish/revoke on the record");
    const mkPublish = await post(app, `/api/billing/admin/campaigns/${mk.json().campaign.id}/publish`, await bearer("MARKETING"), { expectedVersion: 1 }, {
      "idempotency-key": idemKey(),
      "x-step-up-token": grant(),
    });
    assert.equal(mkPublish.statusCode, 403);
    assert.equal(mkPublish.json().requiredCapability, "price_campaigns.publish");
    const sales = await post(app, "/api/billing/admin/campaigns", await bearer("SALES"), draftBody(), { "idempotency-key": idemKey() });
    assert.equal(sales.statusCode, 403);
    // An explicitly empty bag revokes even Finance's baseline.
    assert.equal((await list(await bearer("FINANCE", { permissions: [] }))).statusCode, 403);
  } finally {
    await close();
  }
});

test("drafts that checkout cannot honour are refused 422 with a typed code; writes need an Idempotency-Key", { skip: SKIP }, async () => {
  const { app, close } = await bootstrap();
  try {
    const auth = await finance();
    const cases: Array<[Record<string, unknown>, string, string]> = [
      [{ offer: { kind: "amount_off", amountOffMinor: 500, currency: "USD" } }, "offer_unsupported", "offer.kind"],
      [{ offer: { kind: "percent_off", percentOff: 120 } }, "invalid_offer", "offer.percentOff"],
      [{ eligibility: { planIds: ["pro"], channels: ["apple"] } }, "channel_unsupported", "eligibility.channels"],
      [{ eligibility: { planIds: ["enterprise"], channels: ["web_checkout"] } }, "invalid_plan", "eligibility.planIds"],
      [{ duration: { kind: "repeating", months: 3 } }, "duration_unsupported", "duration.kind"],
      [{ window: { startsAt: "2027-11-26T00:00", endsAt: "2027-11-25T00:00", timezone: "UTC" } }, "window_order", "window.endsAt"],
      [{ window: { startsAt: "2027-11-26T00:00", endsAt: "2027-11-30T00:00", timezone: "Mars/Base" } }, "invalid_timezone", "window.timezone"],
      // 02:30 on the US spring-forward day does not exist in New York.
      [{ window: { startsAt: "2027-03-14T02:30", endsAt: "2027-03-20T00:00", timezone: "America/New_York" } }, "invalid_window", "window.startsAt"],
      [{ templateKey: "black_friday" }, "unknown_template", "templateKey"],
    ];
    for (const [over, code, field] of cases) {
      const res = await post(app, "/api/billing/admin/campaigns", auth, draftBody(over), { "idempotency-key": idemKey() });
      assert.equal(res.statusCode, 422, `${code}: ${res.body}`);
      assert.equal(res.json().code, code);
      assert.equal(res.json().field, field);
      assert.equal(typeof res.json().error, "string");
    }
    const noKey = await post(app, "/api/billing/admin/campaigns", auth, draftBody());
    assert.equal(noKey.statusCode, 428);
    assert.equal(noKey.json().code, "idempotency_key_required");
  } finally {
    await close();
  }
});

test("create stores a DISCOUNT coupon row (inactive) + lifecycle record, converting the wall-clock window from its timezone", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  try {
    const year = new Date().getUTCFullYear() + 1;
    const res = await post(
      app,
      "/api/billing/admin/campaigns",
      await finance(),
      draftBody({ window: { startsAt: `${year}-11-26T00:00`, endsAt: `${year}-11-30T23:59`, timezone: "America/New_York" } }),
      { "idempotency-key": idemKey() },
    );
    assert.equal(res.statusCode, 201, res.body);
    const { campaign, receipt, operation } = res.json();
    assert.equal(campaign.status, "draft");
    assert.equal(campaign.version, 1);
    assert.equal(campaign.providerSync.state, "pending");
    assert.deepEqual(campaign.offer, { kind: "percent_off", percentOff: 25 });
    assert.equal(campaign.window.startsAt, `${year}-11-26T00:00:00`);
    assert.equal(campaign.window.timezone, "America/New_York");
    assert.equal(campaign.window.startsAtUtc, `${year}-11-26T05:00:00.000Z`, "EST is UTC-5 in late November");
    assert.deepEqual(campaign.usage, { reserved: 0, confirmed: 0, released: 0, expired: 0 });
    assert.deepEqual(campaign.capabilities, ["campaign.publish"]);
    assert.equal(receipt.actionKey, "price_campaigns.draft");
    assert.equal(receipt.result, "ok");
    assert.equal(receipt.auditStatus, "confirmed");
    assert.ok(receipt.auditRef);
    assert.deepEqual(receipt.actor, { id: FINANCE_ID, displayName: "Fran Finance" });
    assert.equal(receipt.receiptPath, `/api/admin-svc/platform/receipts/${receipt.operationId}`);
    assert.equal(operation.persistenceStatus, "committed");
    const coupon = await couponRow(db, campaign.codes.code);
    assert.equal(coupon.coupon_type, "DISCOUNT");
    assert.equal(coupon.active, false, "a draft charges nobody");
    assert.equal(coupon.discount_pct, 25);
    assert.equal(coupon.max_redemptions_per_user, 1);

    // The code is unique across ALL coupons.
    const dup = await post(app, "/api/billing/admin/campaigns", await finance(), draftBody({ code: campaign.codes.code }), {
      "idempotency-key": idemKey(),
    });
    assert.equal(dup.statusCode, 409);
    assert.equal(dup.json().code, "campaign.code_taken");
  } finally {
    await close();
  }
});

test("lifecycle: step-up, stale version, publish, replay, revoke — and the household quote follows the coupon row", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  provider.mode = "ok";
  try {
    const fam = await seedFamily(db);
    const c = await createDraft(app);
    const code = c.codes.code;
    assert.equal((await quote(db, fam, code)).reason, "inactive", "a draft is never applied");

    // No step-up grant → 401 step_up_required, nothing changes, key not consumed.
    const key = idemKey();
    const noGrant = await post(app, `/api/billing/admin/campaigns/${c.id}/publish`, await finance(), { expectedVersion: 1 }, {
      "idempotency-key": key,
    });
    assert.equal(noGrant.statusCode, 401);
    assert.deepEqual(noGrant.json(), {
      error: "step_up_required",
      code: "step_up_required",
      scope: "pricing:publish",
      operation: "price_campaigns.publish",
    });
    assert.equal((await couponRow(db, code)).active, false);

    // Stale version → 409 VERSION_CONFLICT (checked before step-up: no grant burned).
    const callsBefore = verifyCalls.length;
    const stale = await publish(app, c.id, 7);
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().code, "VERSION_CONFLICT");
    assert.equal(stale.json().currentVersion, 1);
    assert.equal(verifyCalls.length, callsBefore, "a stale request never reaches the step-up verifier");

    // Same key as the refused step-up, now with a grant → executes.
    const ok = await publish(app, c.id, 1, { "idempotency-key": key });
    assert.equal(ok.statusCode, 200, ok.body);
    const pub = ok.json();
    assert.equal(pub.campaign.status, "active");
    assert.equal(pub.campaign.lifecycle, "published");
    assert.equal(pub.campaign.version, 2);
    assert.equal(pub.campaign.providerSync.state, "synced");
    assert.equal(pub.campaign.providerSync.objectId, `AIVO-DISC-${code}-25`);
    assert.ok(pub.campaign.providerSync.syncedAt);
    assert.deepEqual(pub.campaign.capabilities, ["campaign.revoke"]);
    assert.equal(pub.receipt.actionKey, "price_campaigns.publish");
    assert.ok(provider.coupons.has(`AIVO-DISC-${code}-25`), "the provider holds the coupon checkout will attach");
    assert.equal((await couponRow(db, code)).active, true);
    assert.equal(verifyCalls.at(-1)?.callerSub, FINANCE_ID);

    // The household quote evaluates the published campaign — for its plans only.
    const ev = await quote(db, fam, code, "pro");
    assert.equal(ev.selectedOffer, "campaign");
    assert.equal(ev.discountPercent, 25);
    const premium = await quote(db, fam, code, "premium");
    assert.equal(premium.reason, "plan_not_eligible");
    assert.equal(premium.selectedOffer, "none");

    // Replay: same key + same body → the exact original response, marked replayed.
    const replay = await publish(app, c.id, 1, { "idempotency-key": key });
    assert.equal(replay.statusCode, 200);
    assert.deepEqual(replay.json().campaign, pub.campaign);
    assert.deepEqual(replay.json().receipt, pub.receipt);
    assert.equal(replay.json().operation.replayed, true);
    // Same key + different body → 409 idempotency_conflict.
    const conflict = await publish(app, c.id, 2, { "idempotency-key": key });
    assert.equal(conflict.statusCode, 409);
    assert.equal(conflict.json().code, "idempotency_conflict");

    // Published is immutable except revoke: publishing again is refused.
    const again = await publish(app, c.id, 2);
    assert.equal(again.statusCode, 409);
    assert.equal(again.json().code, "campaign.invalid_transition");

    // Revoke: stale → 409; with grant → revoked, coupon inactive, quote ignores it.
    const staleRevoke = await post(app, `/api/billing/admin/campaigns/${c.id}/revoke`, await finance(), { expectedVersion: 1 }, {
      "idempotency-key": idemKey(),
      "x-step-up-token": grant(),
    });
    assert.equal(staleRevoke.statusCode, 409);
    assert.equal(staleRevoke.json().code, "VERSION_CONFLICT");
    const revoke = await post(app, `/api/billing/admin/campaigns/${c.id}/revoke`, await finance(), { expectedVersion: 2, reason: "pulled early" }, {
      "idempotency-key": idemKey(),
      "x-step-up-token": grant(),
    });
    assert.equal(revoke.statusCode, 200, revoke.body);
    assert.equal(revoke.json().campaign.status, "revoked");
    assert.equal(revoke.json().campaign.version, 3);
    assert.equal(revoke.json().campaign.revokeReason, "pulled early");
    assert.equal(revoke.json().receipt.reason, "pulled early");
    assert.deepEqual(revoke.json().campaign.capabilities, []);
    assert.equal((await couponRow(db, code)).active, false);
    assert.equal((await quote(db, fam, code)).reason, "inactive", "a revoked campaign is not applied");

    // Revoked is terminal (the state check runs before any step-up).
    const terminal = await publish(app, c.id, 3);
    assert.equal(terminal.statusCode, 409);
    assert.equal(terminal.json().code, "campaign.invalid_transition");

    // A step-up grant is single use: the one that published above cannot
    // publish another campaign.
    const other = await createDraft(app);
    const usedGrant = [...usedGrants][0];
    const replayGrant = await publish(app, other.id, 1, { "x-step-up-token": usedGrant });
    assert.equal(replayGrant.statusCode, 401);
    assert.equal(replayGrant.json().code, "step_up_required");

    // The legacy coupon DELETE cannot bypass the campaign lifecycle.
    const del = await app.inject({
      method: "DELETE",
      url: `/api/billing/admin/coupons/${code}`,
      headers: { authorization: await finance() },
    });
    assert.equal(del.statusCode, 409);
    assert.equal(del.json().code, "coupon.managed_by_price_campaign");

    // Audit rows were written in the same transactions.
    const { sql } = await import("drizzle-orm");
    const audit: any = await db.execute(sql`
      SELECT action FROM admin_audit_log WHERE resource_type = 'price_campaign' AND resource_id = ${c.id} ORDER BY seq
    `);
    assert.deepEqual(
      (Array.isArray(audit) ? audit : audit.rows).map((r: any) => r.action),
      ["billing.price_campaign.created", "billing.price_campaign.published", "billing.price_campaign.revoked"],
    );
  } finally {
    await close();
  }
});

test("provider failure is recorded truthfully: publish leaves a draft with sync failed; retry sync records the acknowledgement", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  try {
    const c = await createDraft(app);
    provider.mode = "fail";
    const failed = await publish(app, c.id, 1);
    assert.equal(failed.statusCode, 502, failed.body);
    const body = failed.json();
    assert.equal(body.code, "campaign.provider_sync_failed");
    assert.equal(body.retryable, true);
    assert.equal(body.campaign.status, "draft");
    assert.equal(body.campaign.version, 1, "a provider failure changes no customer-facing state");
    assert.equal(body.campaign.providerSync.state, "failed");
    assert.match(body.campaign.providerSync.error, /StripeAPIError/);
    assert.equal(body.campaign.providerSync.syncedAt, null);
    assert.equal(body.receipt.result, "error");
    assert.equal((await couponRow(db, c.codes.code)).active, false);

    // A provider answer without an object id is not an acknowledgement.
    provider.mode = "no_id";
    const sync0 = await post(app, `/api/billing/admin/campaigns/${c.id}/sync`, await finance(), {}, { "idempotency-key": idemKey() });
    assert.equal(sync0.statusCode, 502);
    assert.equal(sync0.json().campaign.providerSync.state, "failed");

    provider.mode = "ok";
    const sync = await post(app, `/api/billing/admin/campaigns/${c.id}/sync`, await finance(), {}, { "idempotency-key": idemKey() });
    assert.equal(sync.statusCode, 200, sync.body);
    assert.equal(sync.json().campaign.providerSync.state, "synced");
    assert.equal(sync.json().campaign.providerSync.error, null);
    assert.equal(sync.json().campaign.version, 1, "recording a provider acknowledgement does not bump the version");
    assert.equal(sync.json().campaign.status, "draft", "sync never publishes");
    assert.equal((await couponRow(db, c.codes.code)).active, false);

    const pub = await publish(app, c.id, 1);
    assert.equal(pub.statusCode, 200, pub.body);
    assert.equal(pub.json().campaign.status, "active");
  } finally {
    provider.mode = "ok";
    await close();
  }
});

test("usage and outcomes come from reservations and ledger 'succeeded' rows only — never the redeem counter", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  provider.mode = "ok";
  try {
    const { sql } = await import("drizzle-orm");
    const { reserveDiscount, attachReservationToCheckout, consumeReservationForSession, releaseReservationForSession } =
      await import("../src/lib/discount-reservations.js");
    const c = await createDraft(app, { limits: { maxRedemptions: null, maxPerCustomer: null } });
    const pub = await publish(app, c.id, 1);
    assert.equal(pub.statusCode, 200, pub.body);
    const code = c.codes.code;
    const tenantId = randomUUID();
    const reserve = (userId = randomUUID()) =>
      db.transaction((tx: any) => reserveDiscount(tx, { code, discountPct: 25, userId, tenantId }));

    // 1 live hold, 1 consumed (paid), 1 released, 1 expired-by-time (not yet swept).
    await reserve();
    const paid = await reserve();
    await attachReservationToCheckout(db, paid.reservation.id, { checkoutSessionId: `cs_${randomUUID()}`, stripeCouponId: "x" });
    const [paidRow]: any = await db.execute(sql`SELECT checkout_session_id FROM billing_discount_reservations WHERE id = ${paid.reservation.id}`).then((r: any) => (Array.isArray(r) ? r : r.rows));
    await consumeReservationForSession(db, { id: paidRow.checkout_session_id, amountDiscountCents: 1000, amountTotalCents: 2999, currency: "usd" });
    const gone = await reserve();
    await attachReservationToCheckout(db, gone.reservation.id, { checkoutSessionId: `cs_${randomUUID()}`, stripeCouponId: "x" });
    const [goneRow]: any = await db.execute(sql`SELECT checkout_session_id FROM billing_discount_reservations WHERE id = ${gone.reservation.id}`).then((r: any) => (Array.isArray(r) ? r : r.rows));
    await releaseReservationForSession(db, goneRow.checkout_session_id);
    const stale = await reserve();
    await db.execute(sql`UPDATE billing_discount_reservations SET expires_at = NOW() - interval '1 minute' WHERE id = ${stale.reservation.id}`);

    // Noise that must NOT count: a legacy "succeeded" row with no reservation,
    // a failed attempt, and an inflated redeem counter.
    await db.execute(sql`
      INSERT INTO billing_coupon_redemptions (code, coupon_type, status, details)
      VALUES (${code}, 'DISCOUNT', 'succeeded', '{"legacy": true}'::jsonb),
             (${code}, 'DISCOUNT', 'failed', '{"reservationId": "x"}'::jsonb)
    `);
    await db.execute(sql`UPDATE billing_coupons SET redemptions = 99 WHERE code = ${code}`);

    const read = await app.inject({ method: "GET", url: `/api/billing/admin/campaigns/${c.id}`, headers: { authorization: await finance() } });
    assert.equal(read.statusCode, 200, read.body);
    const got = read.json();
    assert.deepEqual(got.campaign.usage, { reserved: 1, confirmed: 1, released: 1, expired: 1 });
    assert.deepEqual(got.campaign.outcomes, { paidOrders: 1, discountMinor: 1000, netRevenueMinor: 2999, currency: "USD" });
    assert.deepEqual(got.campaign.outcomesStatus, { state: "reconciled" });
    assert.ok(got.readAt);
    assert.ok(got.sourceAsOf, "sourceAsOf names the freshest reservation/ledger fact");
    assert.equal(got.sourceAsOf, got.campaign.metricsAsOf);

    // A confirmed order without provider amounts makes the outcome
    // incomplete: no partial revenue is reported.
    const unpriced = await reserve();
    await attachReservationToCheckout(db, unpriced.reservation.id, { checkoutSessionId: `cs_${randomUUID()}`, stripeCouponId: "x" });
    const [unRow]: any = await db.execute(sql`SELECT checkout_session_id FROM billing_discount_reservations WHERE id = ${unpriced.reservation.id}`).then((r: any) => (Array.isArray(r) ? r : r.rows));
    await consumeReservationForSession(db, { id: unRow.checkout_session_id, amountDiscountCents: null, currency: "usd" });
    const after = (await app.inject({ method: "GET", url: `/api/billing/admin/campaigns/${c.id}`, headers: { authorization: await finance() } })).json();
    assert.equal(after.campaign.usage.confirmed, 2);
    assert.equal(after.campaign.outcomes, null);
    assert.deepEqual(after.campaign.outcomesStatus, { state: "incomplete", reason: "amounts_missing", unpricedOrders: 1 });
  } finally {
    await close();
  }
});

test("household checkout path honours the campaign's per-customer cap and names a revoked campaign 'inactive'", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  provider.mode = "ok";
  try {
    const { reserveDiscount, DiscountReservationError } = await import("../src/lib/discount-reservations.js");
    const c = await createDraft(app, { limits: { maxRedemptions: 10, maxPerCustomer: 1 } });
    const pub = await publish(app, c.id, 1);
    assert.equal(pub.statusCode, 200, pub.body);
    const userId = randomUUID();
    const heldTenant = randomUUID();
    // Household checkout reserves without passing the cap (snapshot path).
    await db.transaction((tx: any) => reserveDiscount(tx, { code: c.codes.code, discountPct: 25, userId, tenantId: heldTenant }));
    // The same buyer re-entering checkout gets the SAME hold back (double-click safe).
    const again = await db.transaction((tx: any) => reserveDiscount(tx, { code: c.codes.code, discountPct: 25, userId, tenantId: heldTenant }));
    assert.equal(again.alreadyReserved, true);
    await assert.rejects(
      () => db.transaction((tx: any) => reserveDiscount(tx, { code: c.codes.code, discountPct: 25, userId, tenantId: randomUUID() })),
      (e: any) => e instanceof DiscountReservationError && e.reason === "per_user_limit_reached",
    );
    const rev = await post(app, `/api/billing/admin/campaigns/${c.id}/revoke`, await finance(), { expectedVersion: 2 }, {
      "idempotency-key": idemKey(),
      "x-step-up-token": grant(),
    });
    assert.equal(rev.statusCode, 200, rev.body);
    await assert.rejects(
      () => db.transaction((tx: any) => reserveDiscount(tx, { code: c.codes.code, discountPct: 25, userId: randomUUID(), tenantId: randomUUID() })),
      (e: any) => e instanceof DiscountReservationError && e.reason === "inactive",
    );
    // A buyer who already holds a live reservation cannot carry it into a
    // checkout after the revoke either.
    await assert.rejects(
      () => db.transaction((tx: any) => reserveDiscount(tx, { code: c.codes.code, discountPct: 25, userId, tenantId: heldTenant })),
      (e: any) => e instanceof DiscountReservationError && e.reason === "inactive",
    );
  } finally {
    await close();
  }
});

test("web checkout gate: plan and channel eligibility for campaign codes; legacy codes unaffected", { skip: SKIP }, async () => {
  const { app, db, close } = await bootstrap();
  provider.mode = "ok";
  try {
    const { priceCampaignGate } = await import("../src/lib/price-campaigns.js");
    const c = await createDraft(app, { eligibility: { planIds: ["premium"], channels: ["household_checkout"] } });
    assert.equal(await priceCampaignGate(db, c.codes.code, { planId: "premium", channel: "household_checkout" }), "inactive");
    assert.equal((await publish(app, c.id, 1)).statusCode, 200);
    assert.equal(await priceCampaignGate(db, c.codes.code, { planId: "premium", channel: "household_checkout" }), null);
    assert.equal(await priceCampaignGate(db, c.codes.code.toLowerCase(), { planId: "pro", channel: "household_checkout" }), "plan_not_eligible");
    assert.equal(await priceCampaignGate(db, c.codes.code, { planId: "premium", channel: "web_checkout" }), "channel_not_eligible");
    assert.equal(await priceCampaignGate(db, "NO-CAMPAIGN-ROW", { planId: "pro", channel: "web_checkout" }), "inactive");
  } finally {
    await close();
  }
});

test("list: cursor pagination without gaps or repeats, status filter, typed 422s; detail 404 is typed", { skip: SKIP }, async () => {
  const { app, close } = await bootstrap();
  provider.mode = "ok";
  try {
    const mine = [await createDraft(app), await createDraft(app), await createDraft(app)];
    const auth = await finance();
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res: any = await app.inject({
        method: "GET",
        url: `/api/billing/admin/campaigns?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
        headers: { authorization: auth },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.ok(body.items.length <= 2);
      assert.ok(body.readAt);
      assert.ok("sourceAsOf" in body);
      assert.deepEqual(body.capabilities, ["campaign.draft", "campaign.publish", "campaign.revoke"]);
      seen.push(...body.items.map((i: any) => i.id));
      cursor = body.nextCursor;
      pages += 1;
    } while (cursor && !mine.every((m) => seen.includes(m.id)) && pages < 500);
    assert.ok(mine.every((m) => seen.includes(m.id)));
    assert.equal(new Set(seen).size, seen.length, "no campaign appears on two pages");
    // Newest first: our three appear in reverse creation order.
    const order = mine.map((m) => seen.indexOf(m.id));
    assert.ok(order[2] < order[1] && order[1] < order[0]);

    await publish(app, mine[0].id, 1);
    const active: any = await app.inject({ method: "GET", url: "/api/billing/admin/campaigns?status=active&limit=100", headers: { authorization: auth } });
    assert.ok(active.json().items.every((i: any) => i.status === "active"));
    assert.ok(active.json().items.some((i: any) => i.id === mine[0].id));

    const badStatus: any = await app.inject({ method: "GET", url: "/api/billing/admin/campaigns?status=live", headers: { authorization: auth } });
    assert.equal(badStatus.statusCode, 422);
    assert.equal(badStatus.json().code, "invalid_status");
    const badCursor: any = await app.inject({ method: "GET", url: "/api/billing/admin/campaigns?cursor=nope", headers: { authorization: auth } });
    assert.equal(badCursor.statusCode, 422);
    assert.equal(badCursor.json().code, "invalid_cursor");
    const badLimit: any = await app.inject({ method: "GET", url: "/api/billing/admin/campaigns?limit=0", headers: { authorization: auth } });
    assert.equal(badLimit.statusCode, 422);

    for (const id of [randomUUID(), "not-a-uuid"]) {
      const missing: any = await app.inject({ method: "GET", url: `/api/billing/admin/campaigns/${id}`, headers: { authorization: auth } });
      assert.equal(missing.statusCode, 404);
      assert.equal(missing.json().code, "campaign.not_found");
    }
  } finally {
    await close();
  }
});

test("templates are read-only and derived from the plan catalog (no invented numbers)", { skip: SKIP }, async () => {
  const { app, close } = await bootstrap();
  try {
    const { listAmountCentsForPlan, PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const res = await app.inject({ method: "GET", url: "/api/billing/admin/campaign-templates", headers: { authorization: await bearer("MARKETING") } });
    assert.equal(res.statusCode, 200, res.body);
    const items = res.json().items;
    assert.deepEqual(items.map((t: any) => t.key), ["first_charge_pro", "first_charge_premium", "first_charge_all_self_serve"]);
    for (const t of items) {
      assert.equal(t.catalogVersion, PLAN_CATALOG_VERSION);
      assert.ok(t.name && t.description);
      for (const p of t.listPrices) assert.equal(p.amountMinor, listAmountCentsForPlan(p.planId, p.interval));
      assert.deepEqual(t.defaults.duration, { kind: "once", months: null });
    }
    assert.equal((await app.inject({ method: "GET", url: "/api/billing/admin/campaign-templates", headers: { authorization: await bearer("SUPPORT") } })).statusCode, 403);
  } finally {
    await close();
  }
});

test("a store outage fails closed with 503 temporarily_unavailable, never an empty list", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerPriceCampaignRoutes } = await import("../src/routes/price-campaigns.js");
  const broken: any = {
    execute: async () => {
      throw new Error("connection refused");
    },
  };
  const app = Fastify();
  registerPriceCampaignRoutes(app, broken);
  await app.ready();
  try {
    const res = await app.inject({ method: "GET", url: "/api/billing/admin/campaigns", headers: { authorization: await finance() } });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.json(), { error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
  } finally {
    await app.close();
  }
});

test("window resolution: wall clock in an IANA zone ⇄ UTC; DST gap refused; explicit offsets honoured", async () => {
  const { resolveWindowBound, deriveCampaignStatus } = await import("../src/lib/price-campaigns.js");
  assert.equal(resolveWindowBound("2027-07-04T09:00", "America/Los_Angeles")?.utc.toISOString(), "2027-07-04T16:00:00.000Z");
  assert.equal(resolveWindowBound("2027-12-25T00:00", "Europe/London")?.utc.toISOString(), "2027-12-25T00:00:00.000Z");
  assert.equal(resolveWindowBound("2027-03-14T02:30", "America/New_York"), null, "spring-forward gap");
  // Fall-back hour resolves to its first occurrence (EDT, UTC-4).
  assert.equal(resolveWindowBound("2027-11-07T01:30", "America/New_York")?.utc.toISOString(), "2027-11-07T05:30:00.000Z");
  const z = resolveWindowBound("2027-11-26T05:00:00Z", "America/New_York");
  assert.equal(z?.local, "2027-11-26T00:00:00");
  const now = new Date("2027-01-01T00:00:00Z");
  assert.equal(deriveCampaignStatus("published", new Date("2027-02-01Z"), new Date("2027-03-01Z"), now), "scheduled");
  assert.equal(deriveCampaignStatus("published", new Date("2026-02-01Z"), new Date("2026-03-01Z"), now), "ended");
  assert.equal(deriveCampaignStatus("published", new Date("2026-02-01Z"), new Date("2027-03-01Z"), now), "active");
  assert.equal(deriveCampaignStatus("weird", null, null, now), "draft", "unknown lifecycle fails closed");
});
