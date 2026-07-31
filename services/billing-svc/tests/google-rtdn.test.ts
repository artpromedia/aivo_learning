/**
 * Google Play RTDN (Pub/Sub push) consumer, exercised through the real
 * Fastify route with an INJECTED verifier and the table-aware fake db.
 * Proves the acceptance contract:
 *   - malformed envelope → 400; optional RTDN_PUSH_TOKEN checked
 *     constant-time (403 mismatch);
 *   - dedupe by Pub/Sub messageId → duplicate:true, no re-processing;
 *   - VERIFY-THEN-WRITE: the pushed body is only a pointer — stored state
 *     always matches the Play API, never a lying push;
 *   - ON_HOLD / GRACE / REVOKED / EXPIRED / PAUSED transitions incl.
 *     lifecycleStatus + legacy stripeStatus writes;
 *   - unattributed token → 200 acknowledged (never a fabricated 5xx);
 *   - out-of-order events never regress newer state;
 *   - handler failure → error stamped + 500 so Pub/Sub redelivers;
 *   - unconfigured verifier → 503 with NO dedup write (redelivery works);
 *   - PENDING → PURCHASED settles the pending card and acks server-side.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import {
  subscriptions,
  googlePlayTransactions,
  googlePlayNotificationEvents,
} from "@aivo/db";
import { registerGooglePlayRoutes } from "../src/routes/google-play.js";
import {
  GoogleNotConfiguredError,
  GooglePurchaseInvalidError,
  type GoogleSubscriptionPurchaseV2,
  type GoogleVerifier,
} from "../src/lib/google.js";
import { makeDb } from "./helpers/google-fake-db.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const LEARNER = "33333333-3333-4333-8333-333333333333";
const TOKEN = "play-token-rtdn-abcdefgh-0001";

function stubPurchase(
  over: Partial<GoogleSubscriptionPurchaseV2> = {},
): GoogleSubscriptionPurchaseV2 {
  return {
    kind: "androidpublisher#subscriptionPurchaseV2",
    startTime: new Date(Date.now() - 86_400_000).toISOString(),
    subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
    latestOrderId: "GPA.9999-8888-7777-66666",
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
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
  getCalls: string[];
}

function stubVerifier(opts: {
  purchase?: GoogleSubscriptionPurchaseV2;
  getError?: Error;
  ackError?: Error;
} = {}): StubbedVerifier {
  const ackCalls: Array<{ productId: string; purchaseToken: string }> = [];
  const getCalls: string[] = [];
  return {
    ackCalls,
    getCalls,
    verifier: {
      async getSubscription(t: string) {
        getCalls.push(t);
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

let messageCounter = 0;
function envelope(notification: Record<string, unknown>, messageId?: string) {
  return {
    message: {
      data: Buffer.from(JSON.stringify(notification)).toString("base64"),
      messageId: messageId ?? `msg-${++messageCounter}`,
      publishTime: new Date().toISOString(),
    },
    subscription: "projects/aivo/subscriptions/play-rtdn",
  };
}

function subscriptionNotification(notificationType: number, over: Record<string, unknown> = {}) {
  return {
    version: "1.0",
    packageName: "com.aivo.mobile",
    eventTimeMillis: String(Date.now()),
    subscriptionNotification: {
      version: "1.0",
      notificationType,
      purchaseToken: TOKEN,
      subscriptionId: "aivo.pro.monthly",
    },
    ...over,
  };
}

function seededDb() {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: TENANT, userId: USER, learnerId: LEARNER, purchaseToken: TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "acknowledged", createdAt: new Date(Date.now() - 86_400_000) },
  ]);
  db.seed(subscriptions, [
    { id: "sub-1", tenantId: TENANT, userId: USER, provider: "google", googlePurchaseToken: TOKEN, plan: "pro", stripeStatus: "active", lifecycleStatus: "active", lastGoogleEventTime: new Date(Date.now() - 86_400_000), updatedAt: new Date() },
  ]);
  return db;
}

afterEach(() => {
  delete process.env.RTDN_PUSH_TOKEN;
});

test("malformed envelope → 400 (no message.data / messageId)", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier().verifier);
  for (const payload of [{}, { message: {} }, { message: { data: "eyJ9" } }]) {
    const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload });
    assert.equal(res.statusCode, 400);
  }
  // non-base64-JSON data
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: { message: { data: Buffer.from("not json").toString("base64"), messageId: "m1" } },
  });
  assert.equal(res.statusCode, 400);
  assert.equal(db.rows(googlePlayNotificationEvents).length, 0);
  await app.close();
});

test("RTDN_PUSH_TOKEN: wrong/missing secret → 403; correct secret → processed", async () => {
  process.env.RTDN_PUSH_TOKEN = "shh-rtdn-secret";
  const db = seededDb();
  const app = await appWith(db, stubVerifier().verifier);
  const bad = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn?token=wrong-secret-x",
    payload: envelope(subscriptionNotification(2)),
  });
  assert.equal(bad.statusCode, 403);
  const missing = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: envelope(subscriptionNotification(2)),
  });
  assert.equal(missing.statusCode, 403);
  assert.equal(db.rows(googlePlayNotificationEvents).length, 0); // no writes on 403
  const ok = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn?token=shh-rtdn-secret",
    payload: envelope(subscriptionNotification(2)),
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().outcome, "applied");
  await app.close();
});

test("dedupe by Pub/Sub messageId → duplicate:true, no re-processing", async () => {
  const db = seededDb();
  const { verifier, getCalls } = stubVerifier();
  const app = await appWith(db, verifier);
  const first = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(2), "msg-dup") });
  assert.equal(first.statusCode, 200);
  const callsAfterFirst = getCalls.length;
  const second = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(2), "msg-dup") });
  assert.equal(second.statusCode, 200);
  assert.equal(second.json().duplicate, true);
  assert.equal(getCalls.length, callsAfterFirst); // Play API NOT re-queried
  assert.equal(db.rows(googlePlayNotificationEvents).length, 1);
  await app.close();
});

test("VERIFY-THEN-WRITE: push body lies (CANCELED) but Play API says ACTIVE → stored state matches the API", async () => {
  const db = seededDb();
  // Push claims type 3 (CANCELED); canonical Play state is ACTIVE.
  const { verifier } = stubVerifier({ purchase: stubPurchase() });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(3)) });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.stripeStatus, "active");
  assert.equal(sub.lifecycleStatus, "active"); // the API truth, not the push
  await app.close();
});

test("ON_HOLD → lifecycle on_hold, access-blocking legacy status (unpaid)", async () => {
  const db = seededDb();
  const { verifier } = stubVerifier({ purchase: stubPurchase({ subscriptionState: "SUBSCRIPTION_STATE_ON_HOLD" }) });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(5)) });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "on_hold");
  assert.equal(sub.stripeStatus, "unpaid");
  assert.ok(sub.lifecycleContext.holdStartedAt);
  await app.close();
});

test("IN_GRACE_PERIOD → grace_period + past_due + graceExpiresAt context", async () => {
  const db = seededDb();
  const graceEnd = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const { verifier } = stubVerifier({
    purchase: stubPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
      lineItems: [{ productId: "aivo.pro.monthly", expiryTime: graceEnd }],
    }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(6)) });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "grace_period");
  assert.equal(sub.stripeStatus, "past_due"); // access stays on during grace
  assert.equal(sub.lifecycleContext.graceExpiresAt, new Date(graceEnd).toISOString());
  await app.close();
});

test("PAUSED → paused + pauseResumesAt context", async () => {
  const db = seededDb();
  const resume = new Date(Date.now() + 10 * 86_400_000).toISOString();
  const { verifier } = stubVerifier({
    purchase: stubPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_PAUSED",
      pausedStateContext: { autoResumeTime: resume },
    }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(10)) });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "paused");
  assert.equal(sub.stripeStatus, "paused");
  assert.equal(sub.lifecycleContext.pauseResumesAt, resume);
  await app.close();
});

test("REVOKED (12) → lifecycle revoked, canceled legacy status, outcome revoked", async () => {
  const db = seededDb();
  // Play reports the revoked sub as EXPIRED; the type-12 override records
  // the truthful 'revoked' lifecycle.
  const { verifier } = stubVerifier({ purchase: stubPurchase({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED" }) });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(12)) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "revoked");
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "revoked");
  assert.equal(sub.stripeStatus, "canceled");
  assert.ok(sub.canceledAt instanceof Date);
  await app.close();
});

test("EXPIRED (13) → expired + canceled", async () => {
  const db = seededDb();
  const { verifier } = stubVerifier({ purchase: stubPurchase({ subscriptionState: "SUBSCRIPTION_STATE_EXPIRED" }) });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(13)) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "applied");
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "expired");
  assert.equal(sub.stripeStatus, "canceled");
  await app.close();
});

test("voidedPurchaseNotification → refunded (entitlement revoked)", async () => {
  const db = seededDb();
  // A voided token is typically dead at the API too.
  const { verifier } = stubVerifier({ getError: new GooglePurchaseInvalidError(410, "gone") });
  const app = await appWith(db, verifier);
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: envelope({
      version: "1.0",
      packageName: "com.aivo.mobile",
      eventTimeMillis: String(Date.now()),
      voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: "GPA.1", productType: 1, refundType: 1 },
    }),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "revoked");
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "refunded");
  assert.equal(sub.stripeStatus, "canceled");
  await app.close();
});

test("unattributed token → 200 acknowledged, no subscription write", async () => {
  const db = makeDb(); // nothing seeded
  const { verifier } = stubVerifier();
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(2)) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "unattributed");
  assert.equal(db.rows(subscriptions).length, 0);
  await app.close();
});

test("out-of-order guard: an older RTDN never regresses newer state", async () => {
  const db = seededDb();
  // Local row already carries a NEWER event.
  db.rows(subscriptions)[0].lastGoogleEventTime = new Date(Date.now() + 3_600_000);
  db.rows(subscriptions)[0].stripeStatus = "unpaid";
  db.rows(subscriptions)[0].lifecycleStatus = "on_hold";
  const { verifier } = stubVerifier({ purchase: stubPurchase() }); // API says ACTIVE
  const app = await appWith(db, verifier);
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: envelope(subscriptionNotification(2, { eventTimeMillis: String(Date.now() - 86_400_000) })),
  });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.stripeStatus, "unpaid"); // newer state preserved
  assert.equal(sub.lifecycleStatus, "on_hold");
  await app.close();
});

test("handler failure → error stamped on the event row + 500 so Pub/Sub redelivers", async () => {
  const db = seededDb();
  const { verifier } = stubVerifier({ getError: new Error("play api melted") });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(2), "msg-fail") });
  assert.equal(res.statusCode, 500);
  const event = db.rows(googlePlayNotificationEvents).find((r: any) => r.messageId === "msg-fail");
  assert.ok(event);
  assert.match(String(event.error), /melted/);
  assert.equal(event.processedAt ?? null, null);
  await app.close();
});

test("unconfigured verifier → 503 and NO dedup row (redelivery still processes later)", async () => {
  const db = seededDb();
  const app = await appWith(db, null);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(2), "msg-unconf") });
  assert.equal(res.statusCode, 503);
  assert.equal(db.rows(googlePlayNotificationEvents).length, 0);
  await app.close();
});

test("PENDING → PURCHASED (4): clears the pending card, applies active, acks server-side", async () => {
  const db = makeDb();
  db.seed(googlePlayTransactions, [
    { id: "gt-1", tenantId: TENANT, userId: USER, learnerId: LEARNER, purchaseToken: TOKEN, productId: "aivo.pro.monthly", plan: "pro", ackState: "not_required", createdAt: new Date() },
  ]);
  db.seed(subscriptions, [
    {
      id: "sub-1", tenantId: TENANT, userId: USER, provider: "google", googlePurchaseToken: TOKEN,
      plan: "pro", stripeStatus: "incomplete", lifecycleStatus: "pending_purchase",
      pendingPurchase: { rail: "google", orderRef: "GPA.PENDING", productId: "aivo.pro.monthly", createdAt: new Date().toISOString() },
      lastGoogleEventTime: new Date(Date.now() - 3_600_000), updatedAt: new Date(),
    },
  ]);
  const { verifier, ackCalls } = stubVerifier({
    purchase: stubPurchase({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING" }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(4)) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "applied");
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "active");
  assert.equal(sub.stripeStatus, "active");
  assert.equal(sub.pendingPurchase, null); // pending card resolved
  assert.equal(ackCalls.length, 1); // server acknowledged the settled purchase
  await app.close();
});

test("RECOVERED (1) and RESTARTED (7) re-activate from hold", async () => {
  for (const type of [1, 7]) {
    const db = seededDb();
    db.rows(subscriptions)[0].stripeStatus = "unpaid";
    db.rows(subscriptions)[0].lifecycleStatus = "on_hold";
    const { verifier } = stubVerifier({ purchase: stubPurchase() });
    const app = await appWith(db, verifier);
    const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(type)) });
    assert.equal(res.statusCode, 200);
    assert.equal(db.rows(subscriptions)[0].lifecycleStatus, "active", `type ${type}`);
    await app.close();
  }
});

test("CANCELED (3) with time left → cancelled_active (access until period end)", async () => {
  const db = seededDb();
  const { verifier } = stubVerifier({
    purchase: stubPurchase({
      subscriptionState: "SUBSCRIPTION_STATE_CANCELED",
      lineItems: [
        { productId: "aivo.pro.monthly", expiryTime: new Date(Date.now() + 10 * 86_400_000).toISOString(), autoRenewingPlan: { autoRenewEnabled: false } },
      ],
    }),
  });
  const app = await appWith(db, verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(3)) });
  assert.equal(res.statusCode, 200);
  const sub = db.rows(subscriptions)[0];
  assert.equal(sub.lifecycleStatus, "cancelled_active");
  assert.equal(sub.stripeStatus, "active"); // access truth: on until period end
  assert.equal(sub.cancelAtPeriodEnd, true);
  await app.close();
});

test("test notification is recorded and acknowledged", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/google/rtdn",
    payload: envelope({ version: "1.0", packageName: "com.aivo.mobile", eventTimeMillis: String(Date.now()), testNotification: { version: "1.0" } }),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "recorded");
  await app.close();
});

test("unknown notification type acknowledged without touching entitlement", async () => {
  const db = seededDb();
  const before = { ...db.rows(subscriptions)[0] };
  const app = await appWith(db, stubVerifier().verifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/google/rtdn", payload: envelope(subscriptionNotification(99)) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().outcome, "unknown_type");
  assert.equal(db.rows(subscriptions)[0].stripeStatus, before.stripeStatus);
  await app.close();
});
