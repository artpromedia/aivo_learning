/**
 * AIVO Focus add-on — catalog, Stripe checkout, all three rails, cross-rail
 * duplicate prevention, replay protection, lifecycle projection, resolver,
 * and base-plan independence. Exercised through the REAL Fastify routes with
 * injected verifiers / a Stripe client stub and the table-aware fake drizzle
 * db (no DATABASE_URL needed). Proves the merge-blocking invariants:
 *
 *   - the /plans catalog serves the real add-on catalog ($9.99, trialDays 0,
 *     eligible free/pro/premium) and "focus" is NEVER a PlanId;
 *   - Stripe checkout carries the add-on metadata + per-learner idempotency
 *     key and 503s (fail-closed) without STRIPE_PRICE_FOCUS;
 *   - Apple/Google verify → durable focus_addon_subscriptions row, success
 *     only after verification + write; Google acks AFTER the write;
 *   - one live paid entitlement per (tenant, learner, add-on) across ALL
 *     rails (ADDON_ALREADY_ACTIVE_OTHER_ORIGIN, "managed on <origin>");
 *   - replay protection per rail (Apple originalTransactionId, Google
 *     purchaseToken, Stripe subscription id);
 *   - renewal extends, grace/billing-retry keep granted, hold suspends,
 *     cancel keeps access to period end, refund/revoke turn off NOW,
 *     pending NEVER grants;
 *   - cancelling Focus never cancels the base plan and vice versa.
 */
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import {
  focusAddonSubscriptions,
  focusAddonEvents,
  subscriptions,
  learners,
  learnerPlanAssignments,
  enterpriseContracts,
  enterpriseContractEntitlements,
  enterpriseSeatAssignments,
  invoices as invoicesTable,
  districtSettings,
} from "@aivo/db";
import {
  ENTERPRISE_FLAG_ENV_VARS,
  FOCUS_GLOBAL_KILL_ENV_VAR,
  killSwitchEnvVar,
} from "@aivo/feature-flags";
import { ADDON_CATALOG_VERSION, isPlanId } from "@aivo/billing-entitlements";
import { registerPlanRoutes } from "../src/routes/plans.js";
import { registerFocusAddonRoutes } from "../src/routes/focus-addons.js";
import { registerAppleIapRoutes } from "../src/routes/apple-iap.js";
import { registerGooglePlayRoutes } from "../src/routes/google-play.js";
import { dispatchStripeEvent } from "../src/routes/webhooks.js";
import { setStripeClientForTests } from "../src/lib/stripe.js";
import {
  type GoogleSubscriptionPurchaseV2,
  type GoogleVerifier,
} from "../src/lib/google.js";
import type { AppleVerifier } from "../src/lib/apple.js";
import {
  ADDON_LAST_INVOICE_EVENT_KEY,
  addonInvoiceTransitionIsStale,
} from "../src/lib/focus-addons.js";
import { makeDb, type FakeDb } from "./helpers/focus-fake-db.js";
import { installEnrollmentPolicy } from "../src/lib/enrollment-qualification.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const USER = "22222222-2222-4222-8222-222222222222";
const LEARNER = "33333333-3333-4333-8333-333333333333";
const LEARNER_USER = "44444444-4444-4444-8444-444444444444";
const APPLE_OTX = "2000000123456789";
const PLAY_TOKEN = "focus-play-token-abcdefghijklmnop-0001";
const STRIPE_SUB = "sub_focus_0001";
const FUTURE = () => new Date(Date.now() + 30 * 86_400_000);

const silentLog = { info() {}, warn() {}, error() {} };

function seedLearner(db: FakeDb, over: Record<string, unknown> = {}) {
  db.seed(learners, [
    {
      id: LEARNER,
      tenantId: TENANT,
      parentId: USER,
      userId: LEARNER_USER,
      name: "Maya",
      ...over,
    },
  ]);
}

function liveAppleRow(over: Record<string, unknown> = {}) {
  return {
    id: "fas-apple-1",
    tenantId: TENANT,
    learnerId: LEARNER,
    accountOwnerId: USER,
    addOnId: "focus",
    provider: "apple",
    status: "active",
    appleOriginalTransactionId: APPLE_OTX,
    productId: "aivo.focus.monthly",
    currentPeriodEnd: FUTURE(),
    cancelAtPeriodEnd: false,
    pendingPurchase: false,
    catalogVersion: ADDON_CATALOG_VERSION,
    updatedAt: new Date(),
    createdAt: new Date(),
    ...over,
  };
}

function focusTxn(over: Record<string, unknown> = {}) {
  return {
    originalTransactionId: APPLE_OTX,
    transactionId: `txn-${Math.random().toString(16).slice(2, 8)}`,
    productId: "aivo.focus.monthly",
    purchaseDate: Date.now() - 60_000,
    expiresDate: Date.now() + 30 * 86_400_000,
    signedDate: Date.now(),
    environment: "Sandbox",
    ...over,
  };
}

function appleStub(opts: {
  txn?: Record<string, unknown>;
  notification?: Record<string, unknown>;
  renewal?: Record<string, unknown> | null;
}): AppleVerifier {
  return {
    async verifyAndDecodeTransaction() {
      return (opts.txn ?? focusTxn()) as any;
    },
    async verifyAndDecodeNotification() {
      return (opts.notification ?? {}) as any;
    },
    async verifyAndDecodeRenewalInfo() {
      if (!opts.renewal) throw new Error("no renewal info");
      return opts.renewal as any;
    },
  };
}

function playPurchase(over: Partial<GoogleSubscriptionPurchaseV2> = {}): GoogleSubscriptionPurchaseV2 {
  return {
    kind: "androidpublisher#subscriptionPurchaseV2",
    startTime: new Date(Date.now() - 60_000).toISOString(),
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    latestOrderId: "GPA.9999-8888-7777-66666",
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    lineItems: [
      {
        productId: "aivo.focus.monthly",
        expiryTime: FUTURE().toISOString(),
        autoRenewingPlan: { autoRenewEnabled: true },
        offerDetails: { basePlanId: "monthly" },
      },
    ],
    ...over,
  };
}

function googleStub(opts: { purchase?: GoogleSubscriptionPurchaseV2; ackError?: Error } = {}) {
  const ackCalls: Array<{ productId: string; purchaseToken: string }> = [];
  const verifier: GoogleVerifier = {
    async getSubscription() {
      return opts.purchase ?? playPurchase();
    },
    async acknowledge(productId: string, purchaseToken: string) {
      ackCalls.push({ productId, purchaseToken });
      if (opts.ackError) throw opts.ackError;
    },
  };
  return { verifier, ackCalls };
}

async function focusApp(db: FakeDb) {
  const app = Fastify({ logger: false });
  registerFocusAddonRoutes(app as any, db);
  await app.ready();
  return app;
}

const FOCUS_FLAG_ENV = ENTERPRISE_FLAG_ENV_VARS.focusSessions;
const FOCUS_KILL_ENV = killSwitchEnvVar("focusSessions");
let token: string;
beforeEach(async () => {
  process.env[FOCUS_FLAG_ENV] = "true";
  delete process.env[FOCUS_KILL_ENV];
  delete process.env[FOCUS_GLOBAL_KILL_ENV_VAR];
  token = await signJWT({
    sub: USER,
    role: "PARENT",
    tenantId: TENANT,
    availableRoles: ["PARENT"],
    email: "parent@focus.test.local",
  } as any);
});
after(() => {
  delete process.env[FOCUS_FLAG_ENV];
  delete process.env[FOCUS_KILL_ENV];
  delete process.env[FOCUS_GLOBAL_KILL_ENV_VAR];
});
const authHeaders = () => ({ authorization: `Bearer ${token}` });

for (const rail of ["apple", "google"] as const) for (const privateHeader of [false, true]) {
  test(`${rail} add-on verification cannot bypass qualification or ignore authenticated certification context (${privateHeader ? "fixture" : "public"})`, async () => {
    const db = makeDb(); seedLearner(db); const requests: any[] = [];
    installEnrollmentPolicy(db, { resolveInput: async (_db, request) => { requests.push(request); return request; }, authorize: () => ({ allowed: false }) });
    const app = Fastify({ logger: false }), google = googleStub();
    if (rail === "apple") registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({ txn: focusTxn({ environment: "Production" }) }) });
    else registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => google.verifier });
    await app.ready();
    const response = await app.inject({ method: "POST", url: `/api/billing/${rail}/verify`, headers: { ...authHeaders(), ...(privateHeader ? { "x-aivo-certification-token": "synthetic-private-fixture-token-1234567890" } : {}) }, payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, ...(rail === "apple" ? { signedTransaction: "jws" } : { productId: "aivo.focus.monthly", purchaseToken: PLAY_TOKEN, termsAccepted: true }) } });
    assert.equal(response.statusCode, 409, response.body); assert.equal(response.json().code, "UNSUPPORTED_FEATURE");
    assert.equal(requests.length, 1); assert.equal(requests[0].actorId, USER); assert.equal(requests[0].actorTenantId, TENANT); assert.equal(requests[0].routeId, "provider-assignment"); assert.equal(requests[0].planId, "focus"); assert.equal(Boolean(requests[0].certificationToken), privateHeader);
    assert.equal(db.rows(focusAddonSubscriptions).length, 0); assert.equal(db.rows(focusAddonEvents).length, 0); assert.equal(google.ackCalls.length, 0);
    await app.close();
  });
}

/* ─────────────────────────── catalog & plan purity ─────────────────────── */

test("/api/billing/plans serves the real Focus add-on catalog at $9.99", async () => {
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, makeDb());
  await app.ready();
  const res = await app.inject({ method: "GET", url: "/api/billing/plans" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  const focus = body.addons.find((a: any) => a.id === "focus");
  assert.ok(focus, "focus add-on must be served");
  assert.equal(focus.amountCents, 999);
  assert.equal(focus.price, 9.99);
  assert.equal(focus.priceLabel, "$9.99/learner/month");
  assert.equal(focus.interval, "month");
  assert.equal(focus.trialDays, 0);
  assert.equal(focus.perLearner, true);
  assert.deepEqual(focus.eligibleBasePlans, ["free", "pro", "premium"]);
  assert.equal(focus.enterpriseContractEligible, true);
  // Focus is an ADD-ON, never a fifth plan.
  assert.equal(isPlanId("focus"), false);
  assert.ok(!body.plans.some((p: any) => p.id === "focus"));
  await app.close();
});

test("focus is rejected wherever a PlanId is expected", async () => {
  // Plan checkout path.
  const planApp = Fastify({ logger: false });
  registerPlanRoutes(planApp as any, makeDb());
  await planApp.ready();
  const checkout = await planApp.inject({
    method: "POST",
    url: "/api/billing/checkout/session",
    headers: authHeaders(),
    payload: { tenantId: TENANT, planId: "focus", termsAccepted: true },
  });
  assert.equal(checkout.statusCode, 400);
  await planApp.close();

  // Apple verify path.
  const db = makeDb();
  seedLearner(db);
  const appleApp = Fastify({ logger: false });
  registerAppleIapRoutes(appleApp as any, db, { verifierFactory: async () => appleStub({}) });
  await appleApp.ready();
  const av = await appleApp.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, planId: "focus", signedTransaction: "jws" },
  });
  assert.equal(av.statusCode, 400);
  await appleApp.close();

  // Google verify path.
  const gApp = Fastify({ logger: false });
  registerGooglePlayRoutes(gApp as any, db, { verifierFactory: async () => googleStub().verifier });
  await gApp.ready();
  const gv = await gApp.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      planId: "focus",
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
    },
  });
  assert.equal(gv.statusCode, 400);
  await gApp.close();
});

/* ─────────────────────────────── Stripe rail ───────────────────────────── */

test("Stripe checkout: add-on metadata + per-learner idempotency key; no trial", async () => {
  process.env.STRIPE_PRICE_FOCUS = "price_focus_test_123";
  const captured: Array<{ args: any; opts: any }> = [];
  setStripeClientForTests({
    checkout: {
      sessions: {
        create: async (args: any, opts: any) => {
          captured.push({ args, opts });
          return { id: "cs_focus_1", url: "https://checkout.stripe.com/c/focus" };
        },
      },
    },
  });
  const db = makeDb();
  seedLearner(db);
  const app = await focusApp(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: authHeaders(),
    payload: {
      termsAccepted: true,
      successUrl: "https://app.test/billing/success",
      cancelUrl: "https://app.test/billing/cancel",
    },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().checkoutUrl, "https://checkout.stripe.com/c/focus");
  assert.equal(captured.length, 1);
  const { args, opts } = captured[0];
  assert.equal(args.line_items[0].price, "price_focus_test_123");
  assert.equal(args.line_items[0].quantity, 1);
  assert.equal(args.metadata.aivo_tenant_id, TENANT);
  assert.equal(args.metadata.aivo_learner_id, LEARNER);
  assert.equal(args.metadata.aivo_addon_id, "focus");
  assert.equal(args.metadata.aivo_purchase_kind, "addon");
  assert.equal(args.metadata.aivo_catalog_version, ADDON_CATALOG_VERSION);
  assert.deepEqual(args.subscription_data.metadata, args.metadata);
  // trialDays 0: no trial fields ever.
  assert.equal(args.subscription_data.trial_period_days, undefined);
  assert.equal(opts.idempotencyKey, `checkout:addon:${TENANT}:focus:${USER}:${LEARNER}`);
  setStripeClientForTests(null);
  delete process.env.STRIPE_PRICE_FOCUS;
  await app.close();
});

test("Stripe checkout fails CLOSED (503) when STRIPE_PRICE_FOCUS is unset", async () => {
  delete process.env.STRIPE_PRICE_FOCUS;
  setStripeClientForTests({
    checkout: { sessions: { create: async () => ({ id: "x", url: "y" }) } },
  });
  const db = makeDb();
  seedLearner(db);
  const app = await focusApp(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: authHeaders(),
    payload: { termsAccepted: true },
  });
  assert.equal(res.statusCode, 503);
  setStripeClientForTests(null);
  await app.close();
});

test("checkout requires termsAccepted and a manage-capable role", async () => {
  const db = makeDb();
  seedLearner(db);
  const app = await focusApp(db);
  const noTerms = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: authHeaders(),
    payload: {},
  });
  assert.equal(noTerms.statusCode, 400);
  // A LEARNER can read but never purchase.
  const learnerToken = await signJWT({
    sub: LEARNER_USER,
    role: "LEARNER",
    tenantId: TENANT,
    availableRoles: ["LEARNER"],
  } as any);
  const asLearner = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: { authorization: `Bearer ${learnerToken}` },
    payload: { termsAccepted: true },
  });
  assert.equal(asLearner.statusCode, 403);
  await app.close();
});

test("enterprise learners cannot self-serve purchase (contract-provisioned instead)", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(learnerPlanAssignments, [
    {
      id: "lpa-1",
      learnerId: LEARNER,
      tenantId: TENANT,
      planId: "enterprise",
      planVersion: "v",
      status: "active",
      sponsorshipType: "enterprise",
      createdAt: new Date(),
    },
  ]);
  const app = await focusApp(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: authHeaders(),
    payload: { termsAccepted: true },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "ADDON_NOT_ELIGIBLE_FOR_PLAN");
  await app.close();
});

test("Focus checkout enforces tenant focusSessions capability and global/scoped kill switches before charging", async () => {
  delete process.env[FOCUS_FLAG_ENV];
  process.env.STRIPE_PRICE_FOCUS = "price_focus_gate_test";
  setStripeClientForTests({
    checkout: {
      sessions: {
        create: async () => ({ id: "cs_focus_gate", url: "https://checkout.stripe.com/c/focus-gate" }),
      },
    },
  });

  try {
    const db = makeDb();
    seedLearner(db);
    const app = await focusApp(db);

    const checkoutPayload = {
      termsAccepted: true,
      successUrl: "https://app.test/billing/success",
      cancelUrl: "https://app.test/billing/cancel",
    };

    // 1. Default OFF globally and no tenant override -> 409 FOCUS_SESSIONS_DISABLED
    const denied = await app.inject({
      method: "POST",
      url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
      headers: authHeaders(),
      payload: checkoutPayload,
    });
    assert.equal(denied.statusCode, 409, denied.body);
    assert.equal(denied.json().code, "FOCUS_SESSIONS_DISABLED");

    // 2. Tenant override ON in district_settings -> 200 checkout URL
    db.seed(districtSettings, [
      {
        tenantId: TENANT,
        featureOverrides: { focusSessions: true },
      },
    ]);
    const allowed = await app.inject({
      method: "POST",
      url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
      headers: authHeaders(),
      payload: checkoutPayload,
    });
    assert.equal(allowed.statusCode, 200, allowed.body);
    assert.equal(allowed.json().checkoutUrl, "https://checkout.stripe.com/c/focus-gate");

    // 3. Scoped kill switch AIVO_KILL_FOCUS_SESSIONS=true overrides tenant true -> 409
    process.env[FOCUS_KILL_ENV] = "true";
    const killedScoped = await app.inject({
      method: "POST",
      url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
      headers: authHeaders(),
      payload: checkoutPayload,
    });
    assert.equal(killedScoped.statusCode, 409, killedScoped.body);
    assert.equal(killedScoped.json().code, "FOCUS_SESSIONS_DISABLED");
    delete process.env[FOCUS_KILL_ENV];

    // 4. Global Focus kill switch AIVO_KILL_FOCUS=true overrides tenant true -> 409
    process.env[FOCUS_GLOBAL_KILL_ENV_VAR] = "true";
    const killedGlobal = await app.inject({
      method: "POST",
      url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
      headers: authHeaders(),
      payload: checkoutPayload,
    });
    assert.equal(killedGlobal.statusCode, 409, killedGlobal.body);
    assert.equal(killedGlobal.json().code, "FOCUS_SESSIONS_DISABLED");

    await app.close();
  } finally {
    setStripeClientForTests(null);
    delete process.env.STRIPE_PRICE_FOCUS;
    delete process.env[FOCUS_KILL_ENV];
    delete process.env[FOCUS_GLOBAL_KILL_ENV_VAR];
  }
});

test("Stripe webhook projects add-on subscriptions onto the add-on domain, never the plan tables", async () => {
  const db = makeDb();
  seedLearner(db);
  const sub = {
    id: STRIPE_SUB,
    status: "active",
    customer: "cus_1",
    cancel_at_period_end: false,
    current_period_start: Math.floor(Date.now() / 1000) - 60,
    current_period_end: Math.floor(FUTURE().getTime() / 1000),
    items: { data: [{ id: "si_1", price: { id: "price_focus_env_unset" } }] },
    metadata: {
      aivo_tenant_id: TENANT,
      aivo_learner_id: LEARNER,
      aivo_addon_id: "focus",
      aivo_purchase_kind: "addon",
      userId: USER,
    },
  };
  await dispatchStripeEvent(
    db,
    { id: "evt_1", type: "customer.subscription.created", created: Math.floor(Date.now() / 1000), data: { object: sub } } as any,
    silentLog,
  );
  const rows = db.rows(focusAddonSubscriptions);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].provider, "stripe");
  assert.equal(rows[0].status, "active");
  assert.equal(rows[0].stripeSubscriptionId, STRIPE_SUB);
  assert.equal(rows[0].tenantId, TENANT);
  assert.equal(rows[0].learnerId, LEARNER);
  // NEVER a plan row, NEVER a learner plan assignment.
  assert.equal(db.rows(subscriptions).length, 0);
  assert.equal(db.rows(learnerPlanAssignments).length, 0);
  // Lifecycle events appended: lifecycle_changed + activated.
  const events = db.rows(focusAddonEvents).map((e: any) => e.eventType);
  assert.ok(events.includes("focus.addon.lifecycle_changed"));
  assert.ok(events.includes("focus.addon.activated"));

  // invoice.payment_failed → billing_retry (still granted, never punish).
  await dispatchStripeEvent(
    db,
    {
      id: "evt_2",
      type: "invoice.payment_failed",
      created: Math.floor(Date.now() / 1000) + 10,
      data: { object: { id: "in_1", subscription: STRIPE_SUB, customer: "cus_1" } },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "billing_retry");

  // Finalizing the retry invoice is not a payment: the add-on stays in
  // billing_retry until money actually arrives.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_2b",
      type: "invoice.finalized",
      created: Math.floor(Date.now() / 1000) + 12,
      data: {
        object: {
          id: "in_1",
          subscription: STRIPE_SUB,
          customer: "cus_1",
          status: "open",
          paid: false,
          // Resolvable tenant: without the add-on return, this invoice would
          // go on into the PLAN invoice mirror.
          metadata: { aivo_tenant_id: TENANT },
        },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "billing_retry");
  // An add-on invoice stays on the add-on domain for every outcome,
  // finalization included: it never becomes a plan invoice row.
  assert.equal(db.rows(invoicesTable).length, 0);

  // Nor is an event that is only NAMED invoice.paid: its invoice is still open.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_2c",
      type: "invoice.paid",
      created: Math.floor(Date.now() / 1000) + 14,
      data: {
        object: { id: "in_1", subscription: STRIPE_SUB, customer: "cus_1", status: "open", paid: false },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "billing_retry");

  // invoice.paid for a PAID invoice → back to active. The fixture carries the
  // invoice state Stripe sends with this event (status + paid): the event
  // name alone no longer counts as settlement.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_3",
      type: "invoice.paid",
      created: Math.floor(Date.now() / 1000) + 20,
      data: {
        object: { id: "in_1", subscription: STRIPE_SUB, customer: "cus_1", status: "paid", paid: true },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");

  // A failure notice whose invoice has been paid by now is not a failure:
  // it must not push a paid-up add-on back into billing_retry.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_3b",
      type: "invoice.payment_failed",
      created: Math.floor(Date.now() / 1000) + 25,
      data: {
        object: { id: "in_1", subscription: STRIPE_SUB, customer: "cus_1", status: "paid", paid: true },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");

  // subscription.deleted at period end → expired + deactivated event.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_4",
      type: "customer.subscription.deleted",
      created: Math.floor(FUTURE().getTime() / 1000) + 60,
      data: { object: { ...sub, status: "canceled" } },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "expired");
  assert.ok(
    db.rows(focusAddonEvents).some((e: any) => e.eventType === "focus.addon.deactivated"),
  );
});

// O38: add-on invoices have no invoice mirror, so they are ordered against
// the add-on row by Stripe's event.created (never the receiver's clock).
async function stripeFocusAddon(created: number) {
  const db = makeDb();
  seedLearner(db);
  await dispatchStripeEvent(
    db,
    {
      id: "evt_o38_sub",
      type: "customer.subscription.created",
      created,
      data: {
        object: {
          id: STRIPE_SUB,
          status: "active",
          customer: "cus_1",
          cancel_at_period_end: false,
          current_period_start: created - 60,
          current_period_end: Math.floor(FUTURE().getTime() / 1000),
          items: { data: [{ id: "si_1", price: { id: "price_focus_env_unset" } }] },
          metadata: {
            aivo_tenant_id: TENANT,
            aivo_learner_id: LEARNER,
            aivo_addon_id: "focus",
            aivo_purchase_kind: "addon",
            userId: USER,
          },
        },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  return db;
}

function focusInvoiceEvent(
  id: string,
  type: "invoice.paid" | "invoice.payment_failed",
  created: number,
  invoiceId: string,
) {
  const object =
    type === "invoice.paid"
      ? { id: invoiceId, subscription: STRIPE_SUB, customer: "cus_1", status: "paid", paid: true }
      : { id: invoiceId, subscription: STRIPE_SUB, customer: "cus_1", status: "open", paid: false };
  return { id, type, created, data: { object } } as any;
}

test("O38: an older invoice.payment_failed delivered after invoice.paid leaves the add-on active", async () => {
  const t0 = Math.floor(Date.now() / 1000);
  const db = await stripeFocusAddon(t0);
  // Renewal invoice: the first attempt failed at t0+10, the retry paid at
  // t0+20. Stripe delivers the payment first.
  await dispatchStripeEvent(db, focusInvoiceEvent("evt_paid", "invoice.paid", t0 + 20, "in_r1"), silentLog);
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  await dispatchStripeEvent(
    db,
    focusInvoiceEvent("evt_fail", "invoice.payment_failed", t0 + 10, "in_r1"),
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  assert.ok(!db.rows(focusAddonEvents).some((e: any) => e.status === "billing_retry"));
});

test("O38: invoice.payment_failed then a later invoice.paid (in order) → billing_retry then active", async () => {
  const t0 = Math.floor(Date.now() / 1000);
  const db = await stripeFocusAddon(t0);
  await dispatchStripeEvent(
    db,
    focusInvoiceEvent("evt_fail", "invoice.payment_failed", t0 + 10, "in_r1"),
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "billing_retry");
  await dispatchStripeEvent(db, focusInvoiceEvent("evt_paid", "invoice.paid", t0 + 20, "in_r1"), silentLog);
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  // A failure on the NEXT renewal invoice, newer than the payment, still
  // moves the add-on into retry.
  await dispatchStripeEvent(
    db,
    focusInvoiceEvent("evt_fail2", "invoice.payment_failed", t0 + 30, "in_r2"),
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "billing_retry");
});

test("O38: a failure older than the last applied subscription event is ignored", async () => {
  const t0 = Math.floor(Date.now() / 1000);
  const db = await stripeFocusAddon(t0 + 50);
  await dispatchStripeEvent(
    db,
    focusInvoiceEvent("evt_fail", "invoice.payment_failed", t0 + 10, "in_r1"),
    silentLog,
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
});

test("O38: equal event.created — the payment wins the tie in either delivery order", async () => {
  const t0 = Math.floor(Date.now() / 1000);
  // Payment delivered first, failure stamped the same second: stays active.
  const a = await stripeFocusAddon(t0);
  await dispatchStripeEvent(a, focusInvoiceEvent("evt_paid", "invoice.paid", t0 + 20, "in_r1"), silentLog);
  await dispatchStripeEvent(
    a,
    focusInvoiceEvent("evt_fail", "invoice.payment_failed", t0 + 20, "in_r1"),
    silentLog,
  );
  assert.equal(a.rows(focusAddonSubscriptions)[0].status, "active");

  // Failure delivered first, payment stamped the same second: active.
  const b = await stripeFocusAddon(t0);
  await dispatchStripeEvent(
    b,
    focusInvoiceEvent("evt_fail", "invoice.payment_failed", t0 + 20, "in_r1"),
    silentLog,
  );
  assert.equal(b.rows(focusAddonSubscriptions)[0].status, "billing_retry");
  await dispatchStripeEvent(b, focusInvoiceEvent("evt_paid", "invoice.paid", t0 + 20, "in_r1"), silentLog);
  assert.equal(b.rows(focusAddonSubscriptions)[0].status, "active");
});

test("O38: addonInvoiceTransitionIsStale reads provider event times only", () => {
  const paidAt = new Date("2026-11-01T00:00:20Z");
  const row = {
    lastStripeEventAt: new Date("2026-11-01T00:00:00Z"),
    metadata: {
      [ADDON_LAST_INVOICE_EVENT_KEY]: { at: paidAt.toISOString(), outcome: "paid", invoiceId: "in_a" },
    },
  };
  const at = (s: number) => new Date(paidAt.getTime() + s * 1000);
  const stale = (outcome: "paid" | "payment_failed", invoiceId: string, s: number) =>
    addonInvoiceTransitionIsStale(row, { outcome, invoiceId, eventTime: at(s) });
  assert.equal(stale("payment_failed", "in_b", -1), true);
  assert.equal(stale("payment_failed", "in_b", 0), true);
  assert.equal(stale("payment_failed", "in_b", 1), false);
  // The invoice the row last saw paid never fails afterwards.
  assert.equal(stale("payment_failed", "in_a", 5), true);
  assert.equal(stale("paid", "in_a", 0), false);
  assert.equal(stale("paid", "in_a", -1), true);
  // No invoice record yet: only the subscription guard applies (ties pass).
  assert.equal(
    addonInvoiceTransitionIsStale(
      { lastStripeEventAt: paidAt },
      { outcome: "payment_failed", invoiceId: "in_a", eventTime: paidAt },
    ),
    false,
  );
});

test("charge.refunded on a Focus invoice → refunded (entitlement off NOW)", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({
      id: "fas-stripe-1",
      provider: "stripe",
      appleOriginalTransactionId: null,
      stripeSubscriptionId: STRIPE_SUB,
    }),
  ]);
  db.seed(invoicesTable, [
    { id: "inv-1", tenantId: TENANT, stripeInvoiceId: "in_refund", stripeSubscriptionId: STRIPE_SUB },
  ]);
  let reconciled = 0;
  await dispatchStripeEvent(
    db,
    {
      id: "evt_r",
      type: "charge.refunded",
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: "ch_1", invoice: "in_refund", amount:1000, amount_refunded:1000 } },
    } as any,
    silentLog,
    async()=>{reconciled++;return {outcome:"needs_review"};},
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "refunded");
  assert.equal(reconciled,1);
});

test("a partial Focus refund retains add-on access", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({
      id: "fas-stripe-1",
      provider: "stripe",
      appleOriginalTransactionId: null,
      stripeSubscriptionId: STRIPE_SUB,
    }),
  ]);
  db.seed(invoicesTable, [
    { id: "inv-1", tenantId: TENANT, stripeInvoiceId: "in_refund", stripeSubscriptionId: STRIPE_SUB },
  ]);
  let reconciled = 0;
  await dispatchStripeEvent(
    db,
    {
      id: "evt_r",
      type: "charge.refunded",
      created: Math.floor(Date.now() / 1000),
      data: { object: { id: "ch_1", invoice: "in_refund", amount:1000, amount_refunded:500 } },
    } as any,
    silentLog,
    async()=>{reconciled++;return {outcome:"needs_review"};},
  );
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  assert.equal(reconciled,1);
});

test("base-plan independence: a PLAN cancellation never touches Focus, and vice versa", async () => {
  const db = makeDb();
  seedLearner(db);
  // Live Pro plan subscription + live Focus add-on for the same tenant.
  db.seed(subscriptions, [
    {
      id: "sub-row-1",
      tenantId: TENANT,
      userId: USER,
      plan: "pro",
      provider: "stripe",
      stripeSubscriptionId: "sub_plan_1",
      stripeStatus: "active",
      cancelAtPeriodEnd: false,
      updatedAt: new Date(),
    },
  ]);
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({
      id: "fas-stripe-2",
      provider: "stripe",
      appleOriginalTransactionId: null,
      stripeSubscriptionId: STRIPE_SUB,
      externalCustomerId: "cus_1",
    }),
  ]);
  // Plan subscription deleted → Focus row untouched.
  await dispatchStripeEvent(
    db,
    {
      id: "evt_p1",
      type: "customer.subscription.deleted",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: "sub_plan_1",
          status: "canceled",
          customer: "cus_1",
          items: { data: [{ id: "si", price: { id: "price_pro_x" } }] },
          metadata: { aivo_tenant_id: TENANT, aivo_plan_id: "pro", userId: USER },
        },
      },
    } as any,
    silentLog,
  );
  assert.equal(db.rows(subscriptions)[0].stripeStatus, "canceled");
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active", "Focus survives plan cancel");

  // Focus cancel (route) → plan row untouched.
  setStripeClientForTests({
    subscriptions: {
      update: async (id: string, params: any) => ({
        id,
        status: "active",
        cancel_at_period_end: params.cancel_at_period_end,
        current_period_end: Math.floor(FUTURE().getTime() / 1000),
        trial_end: null,
      }),
    },
  });
  const app = await focusApp(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/cancel`,
    headers: authHeaders(),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().cancelAtPeriodEnd, true);
  const focusRow = db.rows(focusAddonSubscriptions)[0];
  assert.equal(focusRow.cancelAtPeriodEnd, true);
  // Cancel keeps access until period end: still granted.
  assert.equal(focusRow.status, "active");
  // The plan row was not resumed/cancelled/touched by the Focus cancel.
  assert.equal(db.rows(subscriptions)[0].stripeStatus, "canceled");
  setStripeClientForTests(null);
  await app.close();
});

/* ─────────────────────────────── Apple rail ────────────────────────────── */

test("Apple verify → durable focus entitlement (per-learner, provider apple)", async () => {
  const db = makeDb();
  seedLearner(db);
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({}) });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, signedTransaction: "jws" },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.verified, true);
  assert.equal(body.addOnId, "focus");
  assert.equal(body.learnerId, LEARNER);
  const rows = db.rows(focusAddonSubscriptions);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].provider, "apple");
  assert.equal(rows[0].status, "active");
  assert.equal(rows[0].appleOriginalTransactionId, APPLE_OTX);
  // NEVER the plan pipeline.
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("Apple verify: learnerId is required and must belong to the tenant", async () => {
  const db = makeDb();
  seedLearner(db, { tenantId: OTHER_TENANT });
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({}) });
  await app.ready();
  const noLearner = await app.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", signedTransaction: "jws" },
  });
  assert.equal(noLearner.statusCode, 400);
  const wrongTenant = await app.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, signedTransaction: "jws" },
  });
  assert.equal(wrongTenant.statusCode, 422);
  assert.equal(db.rows(focusAddonSubscriptions).length, 0);
  await app.close();
});

test("Apple replay protection: originalTransactionId bound elsewhere → 409, no write", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [liveAppleRow({ tenantId: OTHER_TENANT, learnerId: "other" })]);
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({}) });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, signedTransaction: "jws" },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "cross_tenant_replay");
  assert.equal(db.rows(focusAddonSubscriptions).length, 1);
  await app.close();
});

test("Apple restore re-links the SAME origin; unknown transactions are skipped honestly", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [liveAppleRow({ status: "expired" })]);
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({}) });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/apple/restore",
    headers: authHeaders(),
    payload: { tenantId: TENANT, signedTransactions: ["jws"] },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().restored, 1);
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");

  // A focus transaction never verified here: skipped (no learner invented).
  const db2 = makeDb();
  seedLearner(db2);
  const app2 = Fastify({ logger: false });
  registerAppleIapRoutes(app2 as any, db2, { verifierFactory: async () => appleStub({}) });
  await app2.ready();
  const res2 = await app2.inject({
    method: "POST",
    url: "/api/billing/apple/restore",
    headers: authHeaders(),
    payload: { tenantId: TENANT, signedTransactions: ["jws"] },
  });
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.json().restored, 0);
  assert.equal(res2.json().skipped, 1);
  assert.equal(db2.rows(focusAddonSubscriptions).length, 0);
  await app.close();
  await app2.close();
});

async function postAppleNotification(db: FakeDb, notification: Record<string, unknown>, opts: {
  txn?: Record<string, unknown>;
  renewal?: Record<string, unknown> | null;
} = {}) {
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, {
    verifierFactory: async () => appleStub({ notification, txn: opts.txn, renewal: opts.renewal }),
  });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/apple/notifications",
    payload: { signedPayload: "signed" },
  });
  await app.close();
  return res;
}

test("Apple ASN renewal extends the period; notification UUID replays are deduped", async () => {
  const db = makeDb();
  const oldEnd = new Date(Date.now() + 86_400_000);
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({ currentPeriodEnd: oldEnd, lastAppleSignedDate: new Date(Date.now() - 60_000) }),
  ]);
  const newExpiry = Date.now() + 60 * 86_400_000;
  const notification = {
    notificationType: "DID_RENEW",
    notificationUUID: "uuid-renew-1",
    signedDate: Date.now(),
    data: { signedTransactionInfo: "txn" },
  };
  const res = await postAppleNotification(db, notification, {
    txn: focusTxn({ expiresDate: newExpiry }),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "applied");
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "active");
  assert.equal(row.currentPeriodEnd.getTime(), new Date(newExpiry).getTime());

  // Replay of the SAME notificationUUID → duplicate, never re-applied.
  const replay = await postAppleNotification(db, notification, {
    txn: focusTxn({ expiresDate: newExpiry }),
  });
  assert.equal(replay.json().duplicate, true);
});

test("Apple ASN grace keeps the entitlement GRANTED (never punish the learner)", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({ lastAppleSignedDate: new Date(Date.now() - 60_000) }),
  ]);
  const graceEnd = Date.now() + 16 * 86_400_000;
  const res = await postAppleNotification(
    db,
    {
      notificationType: "DID_FAIL_TO_RENEW",
      subtype: "GRACE_PERIOD",
      notificationUUID: "uuid-grace-1",
      signedDate: Date.now(),
      data: { signedTransactionInfo: "txn", signedRenewalInfo: "renewal" },
    },
    { txn: focusTxn(), renewal: { autoRenewStatus: 1, gracePeriodExpiresDate: graceEnd } },
  );
  assert.equal(res.statusCode, 200);
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "grace");
  assert.equal(row.graceExpiresAt.getTime(), new Date(graceEnd).getTime());
  // Granted while in grace.
  const events = db.rows(focusAddonEvents);
  assert.equal(events[events.length - 1].granted, true);
});

test("Apple ASN cancel (auto-renew off) keeps access until period end", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({ lastAppleSignedDate: new Date(Date.now() - 60_000) }),
  ]);
  const res = await postAppleNotification(
    db,
    {
      notificationType: "DID_CHANGE_RENEWAL_STATUS",
      subtype: "AUTO_RENEW_DISABLED",
      notificationUUID: "uuid-cancel-1",
      signedDate: Date.now(),
      data: { signedTransactionInfo: "txn", signedRenewalInfo: "renewal" },
    },
    { txn: focusTxn(), renewal: { autoRenewStatus: 0 } },
  );
  assert.equal(res.statusCode, 200);
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "active", "still active until period end");
  assert.equal(row.cancelAtPeriodEnd, true);
});

test("Apple ASN REFUND/REVOKE turn the entitlement off immediately", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({ lastAppleSignedDate: new Date(Date.now() - 60_000) }),
  ]);
  const res = await postAppleNotification(
    db,
    {
      notificationType: "REFUND",
      notificationUUID: "uuid-refund-1",
      signedDate: Date.now(),
      data: { signedTransactionInfo: "txn" },
    },
    { txn: focusTxn({ revocationDate: Date.now() }) },
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "revoked");
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "refunded");
  assert.ok(
    db.rows(focusAddonEvents).some((e: any) => e.eventType === "focus.addon.deactivated"),
  );
});

/* ─────────────────────────────── Google rail ───────────────────────────── */

test("Google verify → entitlement write FIRST, then server-side acknowledge", async () => {
  const db = makeDb();
  seedLearner(db);
  const { verifier, ackCalls } = googleStub();
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => verifier });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      addOnId: "focus",
      learnerId: LEARNER,
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
      termsAccepted: true,
    },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.verified, true);
  assert.equal(body.addOnId, "focus");
  assert.equal(body.acknowledged, true);
  // Token is never echoed back in full.
  assert.ok(!JSON.stringify(body).includes(PLAY_TOKEN));
  const rows = db.rows(focusAddonSubscriptions);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].provider, "google");
  assert.equal(rows[0].status, "active");
  assert.equal(rows[0].ackState, "acknowledged");
  assert.equal(ackCalls.length, 1);
  assert.equal(ackCalls[0].productId, "aivo.focus.monthly");
  // NEVER the plan pipeline.
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("Google ack failure never fails the request; row stays pending for the retry job", async () => {
  const db = makeDb();
  seedLearner(db);
  const { verifier } = googleStub({ ackError: new Error("ack 503") });
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => verifier });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      addOnId: "focus",
      learnerId: LEARNER,
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
    },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().acknowledged, false);
  assert.equal(db.rows(focusAddonSubscriptions)[0].ackState, "pending");
  await app.close();
});

test("Google PENDING purchase holds the slot but NEVER grants", async () => {
  const db = makeDb();
  seedLearner(db);
  const { verifier, ackCalls } = googleStub({
    purchase: playPurchase({ subscriptionState: "SUBSCRIPTION_STATE_PENDING" }),
  });
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => verifier });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      addOnId: "focus",
      learnerId: LEARNER,
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
    },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().pending, true);
  assert.equal(ackCalls.length, 0, "nothing to acknowledge on a pending purchase");
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "pending");
  assert.equal(row.pendingPurchase, true);
  // Resolver: pending never grants and never enables enforcement claims.
  const fApp = await focusApp(db);
  const r = await fApp.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  assert.equal(r.json().resolution.granted, false);
  assert.equal(r.json().resolution.reconciliationDelayed, true);
  await app.close();
  await fApp.close();
});

test("Google token bound to another tenant → 409 cross_tenant_replay", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [
    liveAppleRow({
      id: "fas-g-1",
      tenantId: OTHER_TENANT,
      learnerId: "other",
      provider: "google",
      appleOriginalTransactionId: null,
      googlePurchaseToken: PLAY_TOKEN,
    }),
  ]);
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => googleStub().verifier });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      addOnId: "focus",
      learnerId: LEARNER,
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
    },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "cross_tenant_replay");
  assert.equal(db.rows(focusAddonSubscriptions).length, 1);
  await app.close();
});

async function postRtdn(db: FakeDb, verifier: GoogleVerifier, typeCode: number, messageId: string) {
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => verifier });
  await app.ready();
  const notification = {
    version: "1.0",
    packageName: "com.aivo.mobile",
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: "1.0",
      notificationType: typeCode,
      purchaseToken: PLAY_TOKEN,
      subscriptionId: "aivo.focus.monthly",
    },
  };
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: {
      message: {
        data: Buffer.from(JSON.stringify(notification)).toString("base64"),
        messageId,
        publishTime: new Date().toISOString(),
      },
      subscription: "projects/x/subscriptions/y",
    },
  });
  await app.close();
  return res;
}

function liveGoogleRow(over: Record<string, unknown> = {}) {
  return liveAppleRow({
    id: "fas-g-live",
    provider: "google",
    appleOriginalTransactionId: null,
    googlePurchaseToken: PLAY_TOKEN,
    ackState: "acknowledged",
    lastGoogleEventTime: new Date(Date.now() - 60_000),
    ...over,
  });
}

test("Google RTDN ON_HOLD suspends the entitlement (not granted, slot held)", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [liveGoogleRow()]);
  const { verifier } = googleStub({
    purchase: playPurchase({ subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD" }),
  });
  const res = await postRtdn(db, verifier, 5, "rtdn-hold-1");
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "applied");
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "on_hold");
  const events = db.rows(focusAddonEvents);
  assert.equal(events[events.length - 1].granted, false);
});

test("Google RTDN IN_GRACE_PERIOD keeps the entitlement GRANTED", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [liveGoogleRow()]);
  const { verifier } = googleStub({
    purchase: playPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    }),
  });
  const res = await postRtdn(db, verifier, 6, "rtdn-grace-1");
  assert.equal(res.statusCode, 200);
  const row = db.rows(focusAddonSubscriptions)[0];
  assert.equal(row.status, "grace");
  const events = db.rows(focusAddonEvents);
  assert.equal(events[events.length - 1].granted, true);
});

test("Google RTDN REVOKED turns the entitlement off immediately", async () => {
  const db = makeDb();
  db.seed(focusAddonSubscriptions, [liveGoogleRow()]);
  const { verifier } = googleStub({
    purchase: playPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    }),
  });
  const res = await postRtdn(db, verifier, 12, "rtdn-revoke-1");
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "revoked");
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "revoked");
});

test("Google restore re-links the SAME origin only", async () => {
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [liveGoogleRow({ status: "expired" })]);
  const { verifier } = googleStub({
    purchase: playPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }),
  });
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, { verifierFactory: async () => verifier });
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers: authHeaders(),
    payload: { tenantId: TENANT, purchaseTokens: [PLAY_TOKEN] },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().restored, 1);
  assert.equal(db.rows(focusAddonSubscriptions)[0].status, "active");
  await app.close();
});

/* ──────────────────── cross-rail duplicate prevention ──────────────────── */

test("cross-rail duplicate blocked on every rail with managedOn <origin>", async () => {
  // Live APPLE row → Google verify AND Stripe checkout must 409.
  const db = makeDb();
  seedLearner(db);
  db.seed(focusAddonSubscriptions, [liveAppleRow()]);

  const gApp = Fastify({ logger: false });
  registerGooglePlayRoutes(gApp as any, db, { verifierFactory: async () => googleStub().verifier });
  await gApp.ready();
  const gRes = await gApp.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: {
      tenantId: TENANT,
      addOnId: "focus",
      learnerId: LEARNER,
      purchaseToken: PLAY_TOKEN,
      productId: "aivo.focus.monthly",
    },
  });
  assert.equal(gRes.statusCode, 409);
  assert.equal(gRes.json().code, "ADDON_ALREADY_ACTIVE_OTHER_ORIGIN");
  assert.equal(gRes.json().managedOn, "apple");
  await gApp.close();

  process.env.STRIPE_PRICE_FOCUS = "price_focus_test_123";
  setStripeClientForTests({
    checkout: { sessions: { create: async () => ({ id: "cs", url: "u" }) } },
  });
  const fApp = await focusApp(db);
  const sRes = await fApp.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/checkout`,
    headers: authHeaders(),
    payload: { termsAccepted: true },
  });
  assert.equal(sRes.statusCode, 409);
  assert.equal(sRes.json().code, "ADDON_ALREADY_ACTIVE_OTHER_ORIGIN");
  assert.equal(sRes.json().managedOn, "apple");
  setStripeClientForTests(null);
  delete process.env.STRIPE_PRICE_FOCUS;

  // Cancel/portal on the wrong rail also route to the owning origin.
  const cancel = await fApp.inject({
    method: "POST",
    url: `/api/billing/learners/${LEARNER}/addons/focus/cancel`,
    headers: authHeaders(),
  });
  assert.equal(cancel.statusCode, 409);
  assert.equal(cancel.json().managedOn, "apple");
  await fApp.close();

  // And a live GOOGLE row blocks an Apple verify symmetrically.
  const db2 = makeDb();
  seedLearner(db2);
  db2.seed(focusAddonSubscriptions, [liveGoogleRow({ appleOriginalTransactionId: null })]);
  const aApp = Fastify({ logger: false });
  registerAppleIapRoutes(aApp as any, db2, {
    verifierFactory: async () => appleStub({ txn: focusTxn({ originalTransactionId: "999888777" }) }),
  });
  await aApp.ready();
  const aRes = await aApp.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, signedTransaction: "jws" },
  });
  assert.equal(aRes.statusCode, 409);
  assert.equal(aRes.json().code, "ADDON_ALREADY_ACTIVE_OTHER_ORIGIN");
  assert.equal(aRes.json().managedOn, "google");
  await aApp.close();
});

/* ────────────────────────────── resolver ───────────────────────────────── */

test("resolver: consumer live row → granted with source/status/validUntil", async () => {
  const db = makeDb();
  seedLearner(db);
  const periodEnd = FUTURE();
  db.seed(focusAddonSubscriptions, [liveAppleRow({ currentPeriodEnd: periodEnd })]);
  const app = await focusApp(db);
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.resolution.granted, true);
  assert.equal(body.resolution.decision, "consumer_active");
  assert.equal(body.resolution.source, "apple");
  assert.equal(body.resolution.status, "active");
  assert.equal(body.resolution.validUntil, periodEnd.getTime());
  assert.equal(body.manageOrigin, "apple");
  assert.equal(body.priceLabel, "$9.99/learner/month");
  await app.close();
});

test("resolver: grace keeps granted (consumer_grace, validUntil = grace end)", async () => {
  const db = makeDb();
  seedLearner(db);
  const graceEnd = new Date(Date.now() + 10 * 86_400_000);
  db.seed(focusAddonSubscriptions, [liveAppleRow({ status: "grace", graceExpiresAt: graceEnd })]);
  const app = await focusApp(db);
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  const body = res.json();
  assert.equal(body.resolution.granted, true);
  assert.equal(body.resolution.decision, "consumer_grace");
  assert.equal(body.resolution.validUntil, graceEnd.getTime());
  await app.close();
});

test("resolver: hold/paused suspend; expired/revoked deny; default is DENIED", async () => {
  const db = makeDb();
  seedLearner(db);
  const app = await focusApp(db);
  for (const [status, granted] of [
    ["on_hold", false],
    ["paused", false],
    ["expired", false],
    ["revoked", false],
  ] as const) {
    db.seed(focusAddonSubscriptions, [liveAppleRow({ status })]);
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/learners/${LEARNER}/addons/focus`,
      headers: authHeaders(),
    });
    assert.equal(res.json().resolution.granted, granted, `status ${status}`);
  }
  db.seed(focusAddonSubscriptions, []);
  const none = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  assert.equal(none.json().resolution.granted, false);
  assert.equal(none.json().resolution.decision, "denied");
  assert.equal(none.json().resolution.source, "none");
  await app.close();
});

test("resolver: enterprise inclusion is EXPLICIT (contract entitlement row), never inferred", async () => {
  const db = makeDb();
  seedLearner(db);
  const contractId = "55555555-5555-4555-8555-555555555555";
  const ends = new Date(Date.now() + 180 * 86_400_000);
  db.seed(enterpriseContracts, [
    { id: contractId, tenantId: TENANT, status: "active", endsAt: ends },
  ]);
  db.seed(enterpriseSeatAssignments, [
    { id: "seat-1", contractId, learnerId: LEARNER, tenantId: TENANT, status: "active" },
  ]);
  const app = await focusApp(db);

  // No addon entitlement row → DENIED (plan=enterprise alone grants nothing).
  const before = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  assert.equal(before.json().resolution.granted, false);

  // Explicit provisioning (internal endpoint) → granted from contract.
  process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
  const prov = await app.inject({
    method: "POST",
    url: "/api/internal/focus-addons/contract-entitlements",
    headers: { authorization: "Bearer test-internal-token" },
    payload: { contractId, addOnId: "focus" },
  });
  assert.equal(prov.statusCode, 200);
  assert.equal(prov.json().provisioned, true);
  assert.equal(db.rows(enterpriseContractEntitlements).length, 1);

  const after = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  const body = after.json();
  assert.equal(body.resolution.granted, true);
  assert.equal(body.resolution.decision, "enterprise_contract");
  assert.equal(body.resolution.source, "contract");
  assert.equal(body.resolution.validUntil, ends.getTime());

  // Removing the inclusion turns it off again.
  const rm = await app.inject({
    method: "DELETE",
    url: "/api/internal/focus-addons/contract-entitlements",
    headers: { authorization: "Bearer test-internal-token" },
    payload: { contractId, addOnId: "focus" },
  });
  assert.equal(rm.json().removed, true);
  const final = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/addons/focus`,
    headers: authHeaders(),
  });
  assert.equal(final.json().resolution.granted, false);
  delete process.env.INTERNAL_SERVICE_TOKEN;
  await app.close();
});

/* ─────────────────────── lifecycle event seam (poll API) ───────────────── */

test("internal lifecycle poll: cursor-ordered focus.addon.* events for the web projector", async () => {
  const db = makeDb();
  seedLearner(db);
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, { verifierFactory: async () => appleStub({}) });
  registerFocusAddonRoutes(app as any, db);
  await app.ready();
  await app.inject({
    method: "POST",
    url: "/api/billing/apple/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, addOnId: "focus", learnerId: LEARNER, signedTransaction: "jws" },
  });
  process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
  const res = await app.inject({
    method: "GET",
    url: "/api/internal/focus-addons/events?afterSeq=0",
    headers: { authorization: "Bearer test-internal-token" },
  });
  assert.equal(res.statusCode, 200);
  const { events, nextAfterSeq } = res.json();
  assert.ok(events.length >= 2);
  const types = events.map((e: any) => e.eventType);
  assert.ok(types.includes("focus.addon.lifecycle_changed"));
  assert.ok(types.includes("focus.addon.activated"));
  assert.equal(events[events.length - 1].seq, nextAfterSeq);
  // The cursor pages past everything already seen.
  const empty = await app.inject({
    method: "GET",
    url: `/api/internal/focus-addons/events?afterSeq=${nextAfterSeq}`,
    headers: { authorization: "Bearer test-internal-token" },
  });
  assert.equal(empty.json().events.length, 0);
  // No token → 401; unset token config → 503 fail-closed.
  const unauth = await app.inject({ method: "GET", url: "/api/internal/focus-addons/events" });
  assert.equal(unauth.statusCode, 401);
  delete process.env.INTERNAL_SERVICE_TOKEN;
  const unconfigured = await app.inject({
    method: "GET",
    url: "/api/internal/focus-addons/events",
  });
  assert.equal(unconfigured.statusCode, 503);
  await app.close();
});
