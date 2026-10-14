/**
 * GL-F04 at the ROUTE level: the acknowledgement each rail returns must
 * match the inbox state, because the status code is what decides whether the
 * provider ever tries again.
 *
 * The pre-fix routes answered 200 `{duplicate: true}` for every redelivery
 * whose provider key already existed — including one whose handler had
 * FAILED and one whose worker had DIED mid-flight. A 200 tells Stripe /
 * Apple / Pub-Sub the event is settled, so the failed work was never
 * retried and paid access, seats, renewals and refunds drifted silently.
 *
 * Asserted per rail:
 *   applied redelivery → 200 duplicate, handler NOT re-run
 *   live lease         → 409 (come back), handler NOT run
 *   handler failure    → 500 AND the row left retryable
 *   inbox unavailable  → 503 AND no domain effect applied
 *   dead-lettered      → 200 deadLettered (an operator owns it now)
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { stripeWebhookEvents } from "@aivo/db";
import Stripe from "stripe";
import { registerWebhookRoutes } from "../src/routes/webhooks.js";
import { claimEvent, markApplied, markFailed } from "../src/lib/provider-inbox.js";
import { UnsupportedEnrollmentError } from "../src/lib/enrollment-qualification.js";
import { STRIPE_INBOX } from "../src/lib/provider-inbox-rails.js";
import { makeInboxDb, type InboxFakeDb } from "./helpers/inbox-fake-db.js";

const EVENT_ID = "evt_route_1";
const EVENT = {
  id: EVENT_ID,
  type: "customer.subscription.updated",
  created: 1_780_000_000,
  data: { object: { id: "sub_1", metadata: {} } },
};
const RAW_BODY = JSON.stringify(EVENT);
const WEBHOOK_SECRET = "whsec_testroutes0123456789abcdef";

/** A REAL Stripe signature over RAW_BODY, so verification is not stubbed. */
function signature(): string {
  return Stripe.webhooks.generateTestHeaderString({
    payload: RAW_BODY,
    secret: WEBHOOK_SECRET,
  });
}

let db: InboxFakeDb;

beforeEach(() => {
  db = makeInboxDb();
  process.env.STRIPE_SECRET_KEY = "sk_test_routes";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
});

/**
 * Build the Stripe route with the DOMAIN DISPATCHER injected, so the test
 * isolates the inbox decision rather than re-testing every entitlement
 * handler. Signature verification stays REAL: the payload below is signed
 * with the same secret the route verifies against, using the Stripe SDK's
 * own test-header helper. `dispatchCalls` counts real dispatch entries.
 */
async function appWith(opts: { dispatchFails?: boolean; quarantine?: boolean } = {}) {
  const app = Fastify({ logger: false });
  let dispatchCalls = 0;
  app.addHook("onRequest", async (req) => {
    (req as any).rawBody = RAW_BODY;
  });
  registerWebhookRoutes(app as any, db, {
    dispatch: async () => {
      dispatchCalls += 1;
      if (opts.dispatchFails) throw new Error("entitlement write failed");
      if (opts.quarantine) throw new UnsupportedEnrollmentError();
    },
  });
  await app.ready();
  return {
    app,
    calls: () => dispatchCalls,
    async close() {
      await app.close();
    },
  };
}

const post = (app: any) =>
  app.inject({
    method: "POST",
    url: "/api/billing/webhooks/stripe",
    headers: { "stripe-signature": signature(), "content-type": "application/json" },
    payload: EVENT,
  });

const row = () => db.rows(stripeWebhookEvents)[0];

test("a first delivery dispatches once and records applied", async () => {
  const h = await appWith();
  const res = await post(h.app);
  assert.equal(res.statusCode, 200);
  assert.equal(h.calls(), 1);
  assert.equal(row().status, "applied");
  await h.close();
});

test("a redelivery of an APPLIED event is 200 and does NOT re-run the handler", async () => {
  const h = await appWith();
  await post(h.app);
  const again = await post(h.app);
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().duplicate, true);
  // The handler ran exactly once across both deliveries.
  assert.equal(h.calls(), 1);
  await h.close();
});

test("a handler failure answers 500 and leaves the row RETRYABLE", async () => {
  const h = await appWith({ dispatchFails: true });
  const res = await post(h.app);
  assert.equal(res.statusCode, 500);
  // Pre-fix, this row was stamped with `error` and every redelivery was
  // then acknowledged as a duplicate — the event was lost here.
  assert.equal(row().status, "retryable");
  assert.match(row().lastError, /entitlement write failed/);
  await h.close();
});

test("unsupported enrollment is quarantined terminally and duplicate delivery is acknowledged without redispatch", async () => {
  const h = await appWith({ quarantine: true });
  const first = await post(h.app);
  assert.equal(first.statusCode, 200, first.body);
  assert.deepEqual(first.json(), { received: true, status: "quarantined" });
  assert.equal(row().status, "dead_letter");
  assert.equal(row().lastError, "unsupported_enrollment");
  const duplicate = await post(h.app);
  assert.equal(duplicate.statusCode, 200);
  assert.deepEqual(duplicate.json(), { received: true, status: "quarantined" });
  assert.equal(h.calls(), 1);
  await h.close();
});

test("after a failure, the NEXT delivery dispatches again", async () => {
  const failing = await appWith({ dispatchFails: true });
  assert.equal((await post(failing.app)).statusCode, 500);
  await failing.close();

  // Simulate the provider's redelivery reaching a healthy worker.
  const healthy = await appWith();
  const res = await post(healthy.app);
  assert.equal(res.statusCode, 200);
  assert.equal(healthy.calls(), 1, "the retry must actually re-dispatch");
  assert.equal(row().status, "applied");
  await healthy.close();
});

test("a LIVE lease answers 409 — never 200 — and does not dispatch", async () => {
  // Another worker holds the lease.
  await claimEvent(db, STRIPE_INBOX, EVENT_ID, { id: EVENT_ID, type: EVENT.type });
  const h = await appWith();
  const res = await post(h.app);
  assert.equal(res.statusCode, 409);
  assert.equal(h.calls(), 0);
  // Acknowledging with 200 here is precisely how the old code lost events.
  await h.close();
});

test("an inbox write failure answers 503 and applies NO domain effect", async () => {
  db.failNext(stripeWebhookEvents, "insert", new Error("connection reset"));
  const h = await appWith();
  const res = await post(h.app);
  assert.equal(res.statusCode, 503);
  // The pre-fix code caught this and processed the event anyway, trusting
  // every downstream handler to tolerate replay.
  assert.equal(h.calls(), 0);
  assert.equal(db.rows(stripeWebhookEvents).length, 0);
  await h.close();
});

test("a dead-lettered event is acknowledged as such, not retried forever", async () => {
  // Exhaust the attempts out of band.
  const cfg = { maxAttempts: 1 };
  const claim = await claimEvent(db, STRIPE_INBOX, EVENT_ID, { id: EVENT_ID, type: EVENT.type }, cfg);
  await markFailed(db, STRIPE_INBOX, EVENT_ID, claim.leaseOwner, new Error("broken"), 1, cfg);
  assert.equal(row().status, "dead_letter");

  const h = await appWith();
  const res = await post(h.app);
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().deadLettered, true);
  assert.equal(h.calls(), 0, "a dead-lettered event must not silently re-run");
  await h.close();
});

test("a worker whose lease was reassigned cannot claim the apply", async () => {
  const first = await claimEvent(db, STRIPE_INBOX, EVENT_ID, { id: EVENT_ID, type: EVENT.type });
  const second = await claimEvent(
    db,
    STRIPE_INBOX,
    EVENT_ID,
    { id: EVENT_ID, type: EVENT.type },
    { now: () => new Date(Date.now() + 10 * 60_000) },
  );
  assert.equal(second.decision, "process");
  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT_ID, first.leaseOwner), false);
  assert.equal(await markApplied(db, STRIPE_INBOX, EVENT_ID, second.leaseOwner), true);
});
