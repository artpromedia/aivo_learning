/**
 * billing-svc route log (P1 "Dead logs", lane T).
 *
 * billing-svc builds Fastify with `logger: false`, so the `req.log` /
 * `app.log` lines in the routes were no-ops in deployed pods. They now go
 * through `billingRouteLog`. These tests capture that logger and show that
 * (a) a Stripe webhook handler failure and (b) a refused active-role header
 * reach the service log, and that the lines carry ids, never the bearer
 * token, a query's bound parameters or an address. On the old code nothing
 * reached `billingRouteLog`, so every assertion on `lines` fails there.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import Stripe from "stripe";
import { initKeys, signJWT } from "@aivo/security";
import { createLogger, type Logger } from "@aivo/observability";
import { billingRouteLog } from "../src/lib/route-log.js";
import { registerWebhookRoutes } from "../src/routes/webhooks.js";
import { registerAdminSubscriptionRoutes } from "../src/routes/admin-subscriptions.js";
import { makeInboxDb } from "./helpers/inbox-fake-db.js";

const lines: Array<Record<string, any>> = [];
let original: Logger;
before(async () => {
  await initKeys();
  original = billingRouteLog.logger;
  billingRouteLog.logger = createLogger("billing-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
after(() => {
  billingRouteLog.logger = original;
});

/** A drizzle-orm DrizzleQueryError shape: the message and `params` carry the bound values. */
function queryError(): Error {
  const err = new Error(
    "Failed query: insert into billing_contacts (email) values ($1)\nparams: payer@example.com",
  ) as Error & { query: string; params: unknown[] };
  err.query = "insert into billing_contacts (email) values ($1)";
  err.params = ["payer@example.com"];
  return err;
}

test("a Stripe webhook handler failure reaches the route log with the error reduced", async () => {
  const WEBHOOK_SECRET = "whsec_routelog0123456789abcdef";
  process.env.STRIPE_SECRET_KEY = "sk_test_routelog";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  const event = { id: `evt_${randomUUID()}`, type: "customer.subscription.updated", created: 1_780_000_000, data: { object: { id: "sub_1", metadata: {} } } };
  const raw = JSON.stringify(event);
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).rawBody = raw;
  });
  registerWebhookRoutes(app as any, makeInboxDb(), {
    dispatch: async () => {
      throw queryError();
    },
  });
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/webhooks/stripe",
      headers: { "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload: raw, secret: WEBHOOK_SECRET }), "content-type": "application/json" },
      payload: event,
    });
    assert.equal(res.statusCode, 500, res.body);
  } finally {
    await app.close();
  }
  const line = lines.find((l) => l.msg === "Webhook handler failed");
  assert.ok(line, `handler failure logged: ${JSON.stringify(lines)}`);
  assert.equal(line.eventId, event.id);
  assert.equal(line.err.query, "insert into billing_contacts (email) values ($1)");
  const text = JSON.stringify(lines);
  assert.doesNotMatch(text, /payer@example\.com/, "no bound parameter or address in the log");
});

test("a refused x-aivo-active-role header reaches the route log without the token", async () => {
  const userId = randomUUID();
  const token = await signJWT({ sub: userId, tenantId: randomUUID(), role: "PARENT" } as any);
  const app = Fastify({ logger: false });
  registerAdminSubscriptionRoutes(app, {} as any);
  await app.ready();
  lines.length = 0;
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/admin/tenants/${randomUUID()}/subscriptions/${randomUUID()}/recovery`,
      headers: { authorization: `Bearer ${token}`, "x-aivo-active-role": "PLATFORM_ADMIN" },
    });
    assert.equal(res.statusCode, 403, res.body);
  } finally {
    await app.close();
  }
  const line = lines.find((l) => l.msg === "rejected x-aivo-active-role header");
  assert.ok(line, `refusal logged: ${JSON.stringify(lines)}`);
  assert.equal(line.userId, userId);
  assert.equal(line.level, "warn");
  assert.ok(!JSON.stringify(lines).includes(token), "the bearer token is never logged");
});
