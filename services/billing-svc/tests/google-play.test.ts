/**
 * Google Play verify / restore + acknowledgement retry, exercised through
 * the real Fastify routes with an INJECTED verifier (no live Play API) and
 * a table-aware fake drizzle db (no DATABASE_URL). Proves the acceptance
 * contract:
 *   - verification failure → 401 and NO ledger/entitlement write; Play
 *     infra failure → 500, never a rejection or a success;
 *   - happy path → durable ledger row + canonical subscription + server-side
 *     acknowledge, success ONLY after verify + durable write;
 *   - duplicate same-tenant → idempotent convergence, duplicate:true;
 *   - token bound to ANOTHER tenant → 409 cross_tenant_replay, no write;
 *   - product/plan mismatch → 422; cross-rail (Stripe OR Apple) → 409;
 *   - unconfigured verifier → 503;
 *   - linkedPurchaseToken supersede + attribution carry-forward;
 *   - ack failure never fails the request; the retry job converges it, and
 *     the 3-day cliff pages ops (exhausted);
 *   - out-of-order events never regress newer state;
 *   - PENDING purchases grant nothing and are tracked as pendingPurchase.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import {
  subscriptions,
  googlePlayTransactions,
  googlePlayNotificationEvents,
} from "@aivo/db";
import { registerGooglePlayRoutes } from "../src/routes/google-play.js";
import { installEnrollmentPolicy } from "../src/lib/enrollment-qualification.js";
import {
  GoogleNotConfiguredError,
  GooglePurchaseInvalidError,
  type GoogleSubscriptionPurchaseV2,
  type GoogleVerifier,
} from "../src/lib/google.js";
import { runGoogleAckRetryOnce, type AckAlertInput } from "../src/jobs/google-ack-retry.js";
import { makeDb } from "./helpers/google-fake-db.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const USER = "22222222-2222-4222-8222-222222222222";
const LEARNER = "33333333-3333-4333-8333-333333333333";
const TOKEN = "play-token-abcdefghijklmnop-0001";

function stubPurchase(
  over: Partial<GoogleSubscriptionPurchaseV2> = {},
): GoogleSubscriptionPurchaseV2 {
  return {
    kind: "androidpublisher#subscriptionPurchaseV2",
    startTime: new Date(Date.now() - 60_000).toISOString(),
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    latestOrderId: "GPA.1111-2222-3333-44444",
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
    lineItems: [
      {
        productId: "aivo.pro.monthly",
        expiryTime: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        autoRenewingPlan: { autoRenewEnabled: true },
        offerDetails: { basePlanId: "monthly" },
      },
    ],
    ...over,
  };
}

interface StubbedVerifier {
  verifier: GoogleVerifier;
  ackCalls: Array<{ productId: string; purchaseToken: string }>;
}

function stubVerifier(opts: {
  purchase?: GoogleSubscriptionPurchaseV2;
  getError?: Error;
  ackError?: Error;
} = {}): StubbedVerifier {
  const ackCalls: Array<{ productId: string; purchaseToken: string }> = [];
  return {
    ackCalls,
    verifier: {
      async getSubscription() {
        if (opts.getError) throw opts.getError;
        return opts.purchase ?? stubPurchase();
      },
      async acknowledge(productId: string, purchaseToken: string) {
        ackCalls.push({ productId, purchaseToken });
        if (opts.ackError) throw opts.ackError;
      },
    },
  };
}

async function appWith(db: any, verifier: GoogleVerifier | null) {
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, db, {
    verifierFactory: verifier
      ? async () => verifier
      : async () => {
          throw new GoogleNotConfiguredError("missing GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");
        },
  });
  await app.ready();
  return app;
}

let token: string;
beforeEach(async () => {
  token = await signJWT({ sub: USER, role: "PARENT", tenantId: TENANT, availableRoles: ["PARENT"] });
});

const authHeaders = () => ({ authorization: `Bearer ${token}` });
const verifyBody = (over: Record<string, unknown> = {}) => ({
  tenantId: TENANT,
  planId: "pro",
  learnerId: LEARNER,
  purchaseToken: TOKEN,
  productId: "aivo.pro.monthly",
  termsAccepted: true,
  ...over,
});

test("401 without a bearer token; NO ledger write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", payload: verifyBody() });
  assert.equal(res.statusCode, 401);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  await app.close();
});

test("Play API rejects the token → 401 and NO ledger/entitlement write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier({ getError: new GooglePurchaseInvalidError(400, "bad token") });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 401);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("Play infra failure → 500, never converted into a rejection or a success", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier({ getError: new Error("play api 503") });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 500);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  await app.close();
});

test("503 when the verifier is not configured", async () => {
  const db = makeDb();
  const app = await appWith(db, null);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 503);
  await app.close();
});

test("unqualified verified Play purchase grants nothing and cannot acknowledge or succeed on replay", async () => {
  const db = makeDb();
  const { verifier, ackCalls } = stubVerifier();
  installEnrollmentPolicy(db, { resolveInput: async (_db, request) => request, authorize: () => ({ allowed: false }) });
  const app = await appWith(db, verifier);
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
    assert.equal(response.statusCode, 409);
    assert.equal(db.rows(subscriptions).length, 0); assert.equal(db.rows(googlePlayTransactions).length, 0); assert.equal(ackCalls.length, 0);
  }
  await app.close();
});

test("happy path → ledger + canonical subscription + server-side acknowledge", async () => {
  const db = makeDb();
  const { verifier, ackCalls } = stubVerifier();
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.verified, true);
  assert.equal(body.duplicate, false);
  assert.equal(body.plan, "pro");
  assert.equal(body.status, "active");
  assert.equal(body.lifecycleStatus, "active");
  assert.equal(body.acknowledged, true);
  // The full token is NEVER echoed back — last 8 chars only.
  assert.equal(body.purchaseToken, `…${TOKEN.slice(-8)}`);
  assert.ok(!JSON.stringify(body).includes(TOKEN));

  const ledger = db.rows(googlePlayTransactions);
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].purchaseToken, TOKEN);
  assert.equal(ledger[0].source, "verify");
  assert.equal(ledger[0].tenantId, TENANT);
  assert.equal(ledger[0].ackState, "acknowledged");

  const subs = db.rows(subscriptions);
  assert.equal(subs.length, 1);
  assert.equal(subs[0].provider, "google");
  assert.equal(subs[0].googlePurchaseToken, TOKEN);
  assert.equal(subs[0].stripeStatus, "active");
  assert.equal(subs[0].lifecycleStatus, "active");
  assert.equal(subs[0].pendingPurchase, null);

  assert.equal(ackCalls.length, 1);
  assert.equal(ackCalls[0].productId, "aivo.pro.monthly");
  await app.close();
});

test("duplicate same-tenant → converges idempotently, duplicate:true, one ledger row", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: TENANT, userId: USER, learnerId: LEARNER, purchaseToken: TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "acknowledged", createdAt: new Date() },
  ]);
  db.seed(subscriptions, [
    { id: "sub-1", tenantId: TENANT, userId: USER, provider: "google", googlePurchaseToken: TOKEN, plan: "pro", stripeStatus: "active", lifecycleStatus: "active", updatedAt: new Date() },
  ]);
  const { verifier } = stubVerifier({ purchase: stubPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }) });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().duplicate, true);
  assert.equal(db.rows(googlePlayTransactions).length, 1);
  assert.equal(db.rows(subscriptions).length, 1);
  await app.close();
});

test("token bound to a DIFFERENT tenant → 409 cross_tenant_replay, NO write", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: OTHER_TENANT, purchaseToken: TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "acknowledged", createdAt: new Date() },
  ]);
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "cross_tenant_replay");
  assert.equal(db.rows(googlePlayTransactions).length, 1); // unchanged
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("product/plan mismatch → 422, no write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody({ planId: "premium" }) });
  assert.equal(res.statusCode, 422);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  await app.close();
});

test("verified purchase without the claimed product → 422, no write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier({
    purchase: stubPurchase({ lineItems: [{ productId: "aivo.premium.monthly", expiryTime: new Date(Date.now() + 86_400_000).toISOString() }] }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 422);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  await app.close();
});

test("already-expired subscription → 422, no write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier({
    purchase: stubPurchase({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED" }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 422);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  await app.close();
});

test("cross-rail conflict: active Stripe subscription → 409", async () => {
  const db = makeDb();
  db.seed(subscriptions, [
    { id: "sub-stripe", tenantId: TENANT, provider: "stripe", stripeSubscriptionId: "sub_1", stripeStatus: "active", plan: "premium", updatedAt: new Date() },
  ]);
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().provider, "stripe");
  await app.close();
});

test("cross-rail conflict: active APPLE subscription → 409 (provider apple)", async () => {
  const db = makeDb();
  db.seed(subscriptions, [
    { id: "sub-apple", tenantId: TENANT, provider: "apple", appleOriginalTransactionId: "APPLE-1", stripeStatus: "active", plan: "pro", updatedAt: new Date() },
  ]);
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().provider, "apple");
  await app.close();
});

test("linkedPurchaseToken: old ledger row superseded, attribution carried, sub row rebound", async () => {
  const OLD = "play-token-old-9999";
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-old", tenantId: TENANT, userId: USER, learnerId: LEARNER, purchaseToken: OLD, productId: "aivo.pro.monthly", plan: "pro", ackState: "pending", createdAt: new Date() },
  ]);
  db.seed(subscriptions, [
    { id: "sub-1", tenantId: TENANT, userId: USER, provider: "google", googlePurchaseToken: OLD, plan: "pro", stripeStatus: "active", lifecycleStatus: "active", updatedAt: new Date() },
  ]);
  const { verifier } = stubVerifier({
    purchase: stubPurchase({
      linkedPurchaseToken: OLD,
      lineItems: [
        { productId: "aivo.premium.monthly", expiryTime: new Date(Date.now() + 30 * 86_400_000).toISOString(), autoRenewingPlan: { autoRenewEnabled: true } },
      ],
    }),
  });
  const app = await appWith(db, verifier);
  // Upgrade to premium; note NO learnerId in the body — it must carry over.
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/verify",
    headers: authHeaders(),
    payload: { tenantId: TENANT, planId: "premium", purchaseToken: TOKEN, productId: "aivo.premium.monthly" },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().learnerId, LEARNER);

  const oldRow = db.rows(googlePlayTransactions).find((r: any) => r.purchaseToken === OLD);
  assert.ok(oldRow.supersededAt instanceof Date);
  assert.equal(oldRow.supersededByPurchaseToken, TOKEN);
  assert.equal(oldRow.ackState, "not_required"); // pending ack retired with the token

  const newRow = db.rows(googlePlayTransactions).find((r: any) => r.purchaseToken === TOKEN);
  assert.ok(newRow);
  assert.equal(newRow.learnerId, LEARNER);
  assert.equal(newRow.plan, "premium");

  // ONE canonical subscription row, rebound to the new token.
  const subs = db.rows(subscriptions);
  assert.equal(subs.length, 1);
  assert.equal(subs[0].googlePurchaseToken, TOKEN);
  assert.equal(subs[0].plan, "premium");
  await app.close();
});

test("PENDING purchase grants nothing: pending card record, no ack, no access status", async () => {
  const db = makeDb();
  const { verifier, ackCalls } = stubVerifier({
    purchase: stubPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_PENDING",
      acknowledgementState: "ACKNOWLEDGEMENT_STATE_UNSPECIFIED",
    }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.pending, true);
  assert.equal(body.lifecycleStatus, "pending_purchase");
  assert.equal(body.acknowledged, false);
  assert.equal(ackCalls.length, 0);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "pending_purchase");
  assert.equal(sub.stripeStatus, "incomplete"); // no access from pending
  assert.equal(sub.pendingPurchase.rail, "google");
  assert.ok(sub.pendingPurchase.orderRef);
  const ledger = db.rows(googlePlayTransactions)[0];
  assert.equal(ledger.ackState, "not_required");
  await app.close();
});

test("out-of-order guard: an older event never regresses newer state", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: TENANT, userId: USER, purchaseToken: TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "acknowledged", createdAt: new Date() },
  ]);
  db.seed(subscriptions, [
    // A NEWER event already recorded on_hold; the verify (now) is older.
    { id: "sub-1", tenantId: TENANT, userId: USER, provider: "google", googlePurchaseToken: TOKEN, plan: "pro", stripeStatus: "unpaid", lifecycleStatus: "on_hold", lastGoogleEventTime: new Date(Date.now() + 3_600_000), updatedAt: new Date() },
  ]);
  const { verifier } = stubVerifier({ purchase: stubPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }) });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().applied, false);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.stripeStatus, "unpaid"); // newer state preserved
  assert.equal(sub.lifecycleStatus, "on_hold");
  await app.close();
});

test("restore: applies valid tokens, skips expired + foreign, empty result is not an error", async () => {
  const OTHERS_TOKEN = "play-token-foreign-0002";
  const EXPIRED_TOKEN = "play-token-expired-0003";
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-f", tenantId: OTHER_TENANT, purchaseToken: OTHERS_TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "acknowledged", createdAt: new Date() },
  ]);
  const purchases: Record<string, GoogleSubscriptionPurchaseV2> = {
    [TOKEN]: stubPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }),
    [OTHERS_TOKEN]: stubPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }),
    [EXPIRED_TOKEN]: stubPurchase({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED" }),
  };
  const verifier: GoogleVerifier = {
    async getSubscription(t: string) {
      const p = purchases[t];
      if (!p) throw new GooglePurchaseInvalidError(404, "unknown");
      return p;
    },
    async acknowledge() {},
  };
  const app = await appWith(db, verifier);
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers: authHeaders(),
    payload: { tenantId: TENANT, purchaseTokens: [TOKEN, OTHERS_TOKEN, EXPIRED_TOKEN, "bogus-token"] },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.restored, 1);
  assert.equal(body.skipped, 2); // foreign + expired
  assert.equal(body.failed, 1); // bogus
  assert.equal(body.plan, "pro");
  assert.deepEqual(body.verifiedTokens, [`…${TOKEN.slice(-8)}`]);
  // The foreign token is still bound to the other tenant — no second row.
  const mine = db.rows(googlePlayTransactions).filter((r: any) => r.tenantId === TENANT);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].source, "restore");

  // Empty restore list → honest zeros, 200.
  const empty = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers: authHeaders(),
    payload: { tenantId: TENANT, purchaseTokens: [] },
  });
  assert.equal(empty.statusCode, 200);
  assert.equal(empty.json().restored, 0);
  await app.close();
});

test("ack failure never fails the request; the retry job converges it", async () => {
  const db = makeDb();
  const first = stubVerifier({ ackError: new Error("ack transient failure") });
  const app = await appWith(db, first.verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200); // entitlement is durable
  assert.equal(res.json().acknowledged, false);
  const ledger = db.rows(googlePlayTransactions)[0];
  assert.equal(ledger.ackState, "pending");
  assert.ok(ledger.lastAckAttemptAt instanceof Date);
  // Entitlement is applied regardless of ack.
  assert.equal(db.rows(subscriptions)[0].stripeStatus, "active");
  await app.close();

  // The retry job picks the pending row up and acks it.
  const second = stubVerifier(); // ack succeeds now
  const result = await runGoogleAckRetryOnce(db, { verifierFactory: async () => second.verifier });
  assert.equal(result.status, "ok");
  assert.equal(result.acked, 1);
  assert.equal(second.ackCalls.length, 1);
  assert.equal(db.rows(googlePlayTransactions)[0].ackState, "acknowledged");
});

test("ack retry: >24h unacked pages a warning; past the 3-day cliff → exhausted + critical page", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-old", tenantId: TENANT, userId: USER, purchaseToken: "tok-overdue-0001", productId: "aivo.pro.monthly", plan: "pro", ackState: "pending", ackAttempts: 2, createdAt: new Date(Date.now() - 30 * 3_600_000) },
    { id: "gt-dead", tenantId: TENANT, userId: USER, purchaseToken: "tok-exhausted-01", productId: "aivo.pro.monthly", plan: "pro", ackState: "pending", ackAttempts: 8, createdAt: new Date(Date.now() - 4 * 86_400_000) },
  ]);
  const alerts: AckAlertInput[] = [];
  const failing = stubVerifier({ ackError: new Error("still failing") });
  const result = await runGoogleAckRetryOnce(db, {
    verifierFactory: async () => failing.verifier,
    alert: async (a) => {
      alerts.push(a);
    },
  });
  assert.equal(result.status, "ok");
  assert.equal(result.exhausted, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.alerted, 1);
  const bySeverity = Object.fromEntries(alerts.map((a) => [a.severity, a]));
  assert.ok(bySeverity.warning, "24h overdue warning page");
  assert.ok(bySeverity.critical, "3-day cliff critical page");
  const dead = db.rows(googlePlayTransactions).find((r: any) => r.id === "gt-dead");
  assert.equal(dead.ackState, "exhausted");
  const overdue = db.rows(googlePlayTransactions).find((r: any) => r.id === "gt-old");
  assert.equal(overdue.ackState, "pending"); // keeps retrying until the cliff
});

test("ack retry job no-ops cleanly when the Google rail is unconfigured", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: TENANT, purchaseToken: "tok-x", productId: "aivo.pro.monthly", plan: "pro", ackState: "pending", createdAt: new Date() },
  ]);
  const result = await runGoogleAckRetryOnce(db, {
    verifierFactory: async () => {
      throw new GoogleNotConfiguredError("missing GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");
    },
  });
  assert.equal(result.status, "skipped");
  assert.equal(db.rows(googlePlayTransactions)[0].ackState, "pending"); // untouched
});

test("google notification events table unused by verify (sanity: no cross-writes)", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier().verifier);
  await app.inject({ method: "POST", url: "/api/billing/google/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(db.rows(googlePlayNotificationEvents).length, 0);
  await app.close();
});

test("DISTRICT_ADMIN of another tenant is refused verify + restore (403), no write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  const foreignAdmin = await signJWT({ sub: USER, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT, availableRoles: ["DISTRICT_ADMIN"] });
  const headers = { authorization: `Bearer ${foreignAdmin}` };
  const verify = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers, payload: verifyBody() });
  assert.equal(verify.statusCode, 403);
  const restore = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers,
    payload: { tenantId: TENANT, purchaseTokens: [TOKEN] },
  });
  assert.equal(restore.statusCode, 403);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("DISTRICT_ADMIN of the SAME tenant still passes the tenant check", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  const ownAdmin = await signJWT({ sub: USER, role: "DISTRICT_ADMIN", tenantId: TENANT, availableRoles: ["DISTRICT_ADMIN"] });
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers: { authorization: `Bearer ${ownAdmin}` },
    payload: { tenantId: TENANT, purchaseTokens: [] },
  });
  assert.equal(res.statusCode, 200);
  await app.close();
});

test("DISTRICT_ADMIN without a tenant claim is refused verify + restore (403), no write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  const tenantless = await signJWT({ sub: USER, role: "DISTRICT_ADMIN", availableRoles: ["DISTRICT_ADMIN"] } as any);
  const headers = { authorization: `Bearer ${tenantless}`, "x-support-reason": "ticket 4821" };
  const verify = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers, payload: verifyBody() });
  assert.equal(verify.statusCode, 403);
  assert.equal(verify.json().error, "Access denied");
  const restore = await app.inject({
    method: "POST",
    url: "/api/billing/google/restore",
    headers,
    payload: { tenantId: TENANT, purchaseTokens: [TOKEN] },
  });
  assert.equal(restore.statusCode, 403);
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("a same-tenant care-team member is not a billing manager on the Google rail (403), no write", async () => {
  const db = makeDb();
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  for (const role of ["CAREGIVER", "TEACHER"]) {
    const delegated = await signJWT({ sub: USER, role, tenantId: TENANT, availableRoles: [role] } as any);
    const headers = { authorization: `Bearer ${delegated}` };
    const verify = await app.inject({ method: "POST", url: "/api/billing/google/verify", headers, payload: verifyBody() });
    assert.equal(verify.statusCode, 403, role);
    assert.equal(verify.json().error, "Billing is only visible to the account owner", role);
    const restore = await app.inject({
      method: "POST",
      url: "/api/billing/google/restore",
      headers,
      payload: { tenantId: TENANT, purchaseTokens: [TOKEN] },
    });
    assert.equal(restore.statusCode, 403, role);
  }
  assert.equal(db.rows(googlePlayTransactions).length, 0);
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("PLATFORM_ADMIN still passes the Google tenant check across tenants, with or without a support reason", async () => {
  for (const extra of [{}, { "x-support-reason": "ticket 4821" }]) {
    const db = makeDb();
    const { verifier } = stubVerifier();
    const app = await appWith(db, verifier);
    const platform = await signJWT({ sub: USER, role: "PLATFORM_ADMIN", tenantId: OTHER_TENANT, availableRoles: ["PLATFORM_ADMIN"] });
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/google/restore",
      headers: { authorization: `Bearer ${platform}`, ...extra },
      payload: { tenantId: TENANT, purchaseTokens: [] },
    });
    assert.equal(res.statusCode, 200, res.body);
    await app.close();
  }
});
