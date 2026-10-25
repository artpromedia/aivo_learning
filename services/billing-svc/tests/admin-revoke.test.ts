/**
 * B15 (G-033): support can find and revoke a subscription without DB access.
 *
 *   POST /api/billing/admin/subscriptions/:id/revoke
 *     billing operator (FINANCE, billing:manage) + step-up → 200
 *     without a valid step-up grant                        → 428
 *     a parent token                                       → 403
 *     an already-cancelled subscription                    → 409
 *   GET /api/billing/admin/subscriptions?email=&tenantId=&cursor=
 *     bounded, paginated, masked owner email
 *
 * Step-up crosses an HTTP boundary to identity-svc `verify-internal`, so one
 * stub identity app (verdict flipped per case) is bound BEFORE the route is
 * imported, exactly like admin-subscriptions.test.ts. Stripe calls go to a
 * recording fake. Skips without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP)
  throw new Error("admin revoke tests require real Postgres");

let stubApp: any;
const stubState = { valid: true, calls: 0, lastScope: "" };
let app: any;
let db: any;
let schema: any;
let fx: typeof import("./helpers/revocation-fixtures.js");
let stripeMod: typeof import("../src/lib/stripe.js");
let signJWT: (p: any) => Promise<string>;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  stubApp = Fastify();
  stubApp.post("/api/auth/step-up/verify-internal", async (req: any) => {
    stubState.calls += 1;
    stubState.lastScope = req.body?.scope;
    return stubState.valid ? { valid: true } : { valid: false, reason: "missing-token" };
  });
  await stubApp.listen({ port: 0, host: "127.0.0.1" });
  const addr = stubApp.server.address();
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  process.env.INTERNAL_SERVICE_KEY = "test-internal-key";

  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  fx = await import("./helpers/revocation-fixtures.js");
  stripeMod = await import("../src/lib/stripe.js");
  ({ signJWT } = (await import("@aivo/security")) as any);
  const { registerAdminSubscriptionRoutes } = await import("../src/routes/admin-subscriptions.js");
  app = Fastify();
  registerAdminSubscriptionRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await stubApp?.close();
  await schema.closeDb(db);
});

async function tokenFor(role: string, sub = "00000000-0000-4000-8000-0000000000b1") {
  return signJWT({ sub, role, email: `${role.toLowerCase()}@aivo.dev`, tenantId: null, name: role });
}

function revoke(id: string, token: string, body: any, stepUp = true) {
  return app.inject({
    method: "POST",
    url: `/api/billing/admin/subscriptions/${id}/revoke`,
    headers: { authorization: `Bearer ${token}`, ...(stepUp ? { "x-step-up-token": "grant" } : {}) },
    payload: body,
  });
}

async function subRow(id: string) {
  const [row] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, id));
  return row;
}

test("billing operator with step-up → 200, cancelled, refunded, entitlements revoked, audited", { skip: SKIP }, async () => {
  stubState.valid = true;
  const f = await fx.seedPlanFixture(db);
  const fake = fx.makeFakeStripe({
    items: [f.subscriptionItemId],
    paidInvoice: { id: f.invoiceId, amount_paid: 3999, charge: f.chargeId },
  });
  stripeMod.setStripeClientForTests(fake.client);
  try {
    const res = await revoke(f.subscriptionRowId, await tokenFor("FINANCE"), {
      reason: "fraud",
      refund: "full",
      note: "Card reported stolen (ticket 4411)",
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.deepEqual(Object.keys(body).sort(), ["entitlementsRevoked", "refundId", "status", "subscriptionId"]);
    assert.equal(body.subscriptionId, f.subscriptionRowId);
    assert.equal(body.status, "canceled");
    assert.match(body.refundId, /^re_/);
    assert.equal(body.entitlementsRevoked, 1);
    assert.equal(stubState.lastScope, "config:update");

    assert.equal(fake.calls.refunds.length, 1);
    assert.equal(fake.calls.refunds[0].params.charge, f.chargeId);
    assert.equal(fake.calls.refunds[0].params.amount, 3999);
    assert.equal(fake.calls.refunds[0].params.reason, "fraudulent");
    assert.equal(fake.calls.refunds[0].opts.idempotencyKey, `aivo-admin-revoke:${f.subscriptionRowId}:full`);
    assert.equal(fake.calls.cancel.length, 1);
    assert.equal(fake.calls.cancel[0].params.prorate, false);

    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.stripeStatus, "canceled");
    assert.equal(row.canceledReason, "fraud");
    const [audit] = await db
      .select()
      .from(schema.auditEvents)
      .where(
        and(
          eq(schema.auditEvents.eventType, "billing.plan.admin_revoked"),
          eq(schema.auditEvents.resourceId, f.stripeSubscriptionId),
        ),
      );
    assert.ok(audit, "admin revoke must be audited");
    assert.equal(audit.userId, "00000000-0000-4000-8000-0000000000b1");
    assert.equal(audit.details.note, "Card reported stolen (ticket 4411)");
    assert.equal(audit.details.refundId, body.refundId);
    assert.equal(audit.details.refundMode, "full");
  } finally {
    stripeMod.setStripeClientForTests(null);
  }
});

test("prorated refund is the unused share of the period", { skip: SKIP }, async () => {
  stubState.valid = true;
  const f = await fx.seedPlanFixture(db);
  const fake = fx.makeFakeStripe({
    items: [f.subscriptionItemId],
    paidInvoice: { id: f.invoiceId, amount_paid: 3000, charge: f.chargeId },
  });
  stripeMod.setStripeClientForTests(fake.client);
  try {
    const res = await revoke(f.subscriptionRowId, await tokenFor("PLATFORM_ADMIN"), {
      reason: "support",
      refund: "prorated",
      note: "Goodwill: customer moved abroad",
    });
    assert.equal(res.statusCode, 200, res.body);
    // Fixture period: 10 days used of 30 → about two thirds back.
    const amount = fake.calls.refunds[0].params.amount;
    assert.ok(amount > 1900 && amount < 2100, `prorated amount ${amount}`);
    assert.equal(fake.calls.refunds[0].params.reason, "requested_by_customer");
  } finally {
    stripeMod.setStripeClientForTests(null);
  }
});

test("without a valid step-up grant → 428 and nothing changes", { skip: SKIP }, async () => {
  stubState.valid = false;
  const f = await fx.seedPlanFixture(db);
  const fake = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(fake.client);
  try {
    const res = await revoke(
      f.subscriptionRowId,
      await tokenFor("FINANCE"),
      { reason: "support", refund: "none", note: "x" },
      false,
    );
    assert.equal(res.statusCode, 428, res.body);
    assert.equal(res.json().code, "step_up_required");
    assert.equal(res.json().scope, "config:update");
    assert.equal(fake.calls.cancel.length, 0);
    assert.equal((await subRow(f.subscriptionRowId)).stripeStatus, "active");
  } finally {
    stubState.valid = true;
    stripeMod.setStripeClientForTests(null);
  }
});

test("a parent token → 403; an operator without billing:manage → 403", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const parent = await revoke(f.subscriptionRowId, await tokenFor("PARENT"), {
    reason: "support",
    refund: "none",
    note: "x",
  });
  assert.equal(parent.statusCode, 403);
  const support = await revoke(f.subscriptionRowId, await tokenFor("SUPPORT"), {
    reason: "support",
    refund: "none",
    note: "x",
  });
  assert.equal(support.statusCode, 403);
  assert.equal(support.json().required_permission, "billing:manage");
  assert.equal((await subRow(f.subscriptionRowId)).stripeStatus, "active");
});

test("already cancelled → 409 before any step-up is consumed", { skip: SKIP }, async () => {
  stubState.valid = true;
  const f = await fx.seedPlanFixture(db, { stripeStatus: "canceled" });
  const before = stubState.calls;
  const res = await revoke(f.subscriptionRowId, await tokenFor("FINANCE"), {
    reason: "support",
    refund: "none",
    note: "x",
  });
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().error, "already_canceled");
  assert.equal(stubState.calls, before);
});

test("a second revoke of the same subscription → 409", { skip: SKIP }, async () => {
  stubState.valid = true;
  const f = await fx.seedPlanFixture(db);
  const fake = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(fake.client);
  try {
    const token = await tokenFor("FINANCE");
    const body = { reason: "support", refund: "none", note: "duplicate click" };
    const first = await revoke(f.subscriptionRowId, token, body);
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().refundId, null);
    const second = await revoke(f.subscriptionRowId, token, body);
    assert.equal(second.statusCode, 409);
    assert.equal(fake.calls.cancel.length, 1);
  } finally {
    stripeMod.setStripeClientForTests(null);
  }
});

test("validation: unknown reason or empty note → 400; unknown id → 404", { skip: SKIP }, async () => {
  const token = await tokenFor("FINANCE");
  const f = await fx.seedPlanFixture(db);
  assert.equal((await revoke(f.subscriptionRowId, token, { reason: "whim", refund: "none", note: "x" })).statusCode, 400);
  assert.equal((await revoke(f.subscriptionRowId, token, { reason: "support", refund: "none", note: "   " })).statusCode, 400);
  assert.equal(
    (await revoke(f.subscriptionRowId, token, { reason: "support", refund: "none", note: "x".repeat(501) })).statusCode,
    400,
  );
  assert.equal(
    (await revoke("00000000-0000-4000-8000-00000000dead", token, { reason: "support", refund: "none", note: "x" }))
      .statusCode,
    404,
  );
});

test("search by email and tenant: masked, bounded, paginated", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const token = await tokenFor("SALES"); // billing:read only
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/admin/subscriptions?email=${encodeURIComponent(f.parentEmail.toUpperCase())}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.nextCursor, null);
  assert.equal(body.items.length, 1);
  assert.deepEqual(body.items[0], {
    id: f.subscriptionRowId,
    tenantId: f.tenantId,
    ownerEmailMasked: `p***@b15-revocation.test`,
    plan: "pro",
    status: "active",
    currentPeriodEnd: body.items[0].currentPeriodEnd,
    provider: "stripe",
    lastInvoiceAmountCents: 3999,
    canceledReason: null,
    disputeOpen: false,
  });
  assert.ok(!Number.isNaN(Date.parse(body.items[0].currentPeriodEnd)));

  // Pagination over one tenant with more rows than a page.
  const extra = [];
  for (let i = 0; i < 26; i += 1) {
    extra.push({
      tenantId: f.tenantId,
      userId: f.parentId,
      plan: "pro",
      stripeSubscriptionId: `sub_b15_page_${f.suffix}_${i}`,
      stripeStatus: "canceled",
    });
  }
  await db.insert(schema.subscriptions).values(extra);
  const seen = new Set<string>();
  let cursor: string | null = null;
  let pages = 0;
  do {
    const page: any = await app.inject({
      method: "GET",
      url: `/api/billing/admin/subscriptions?tenantId=${f.tenantId}${cursor ? `&cursor=${cursor}` : ""}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(page.statusCode, 200, page.body);
    const json = page.json();
    assert.ok(json.items.length <= 25);
    for (const item of json.items) seen.add(item.id);
    cursor = json.nextCursor;
    pages += 1;
  } while (cursor && pages < 5);
  assert.equal(pages, 2);
  assert.equal(seen.size, 27);

  const noFilter = await app.inject({
    method: "GET",
    url: `/api/billing/admin/subscriptions`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(noFilter.statusCode, 400);
  const parent = await app.inject({
    method: "GET",
    url: `/api/billing/admin/subscriptions?tenantId=${f.tenantId}`,
    headers: { authorization: `Bearer ${await tokenFor("PARENT")}` },
  });
  assert.equal(parent.statusCode, 403);
});
