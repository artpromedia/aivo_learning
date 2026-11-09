import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import Fastify from "fastify";
import Stripe from "stripe";
import {
  closeDb,
  createDb,
  learners,
  learnerPlanAssignments,
  stripeWebhookEvents,
  tenants,
  users,
} from "@aivo/db";
import { UnsupportedEnrollmentError } from "../src/lib/enrollment-qualification.js";
import { registerWebhookRoutes } from "../src/routes/webhooks.js";

const skip = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && skip)
  throw new Error("Stripe quarantine integration tests require real Postgres");
const secret = "whsec_postgres_quarantine_test";
let db: any;

before(() => {
  if (!skip) db = createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (db) await closeDb(db);
});

async function post(eventId: string, dispatch: (...args: any[]) => Promise<void>) {
  const event = {
    id: eventId,
    type: "customer.subscription.updated",
    created: 1_780_000_000,
    data: { object: { id: `sub_${eventId}`, metadata: {} } },
  };
  const rawBody = JSON.stringify(event);
  process.env.STRIPE_SECRET_KEY = "sk_test_quarantine";
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (request) => {
    (request as any).rawBody = rawBody;
  });
  registerWebhookRoutes(app as any, db, { dispatch });
  await app.ready();
  const response = await app.inject({
    method: "POST",
    url: "/api/billing/webhooks/stripe",
    headers: {
      "stripe-signature": Stripe.webhooks.generateTestHeaderString({
        payload: rawBody,
        secret,
      }),
      "content-type": "application/json",
    },
    payload: event,
  });
  return { app, response };
}

test(
  "Postgres quarantine rolls back entitlement writes, records terminal inbox state, and acknowledges duplicates",
  { skip },
  async () => {
    const suffix = randomUUID();
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `webhook-quarantine-${suffix}`, type: "B2C_FAMILY" })
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Webhook quarantine parent",
        email: `${suffix}@webhook-quarantine.test`,
        role: "PARENT",
      })
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "Webhook quarantine learner",
        email: `learner-${suffix}@webhook-quarantine.test`,
        role: "LEARNER",
      })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: learnerUser.id,
        parentId: parent.id,
        name: "Webhook quarantine learner",
      })
      .returning();
    const eventId = `evt_quarantine_${suffix}`;
    let dispatchCalls = 0;
    const dispatch = async (tx: any) => {
      dispatchCalls += 1;
      await tx.insert(learnerPlanAssignments).values({
        learnerId: learner.id,
        tenantId: tenant.id,
        accountOwnerId: parent.id,
        planId: "pro",
        planVersion: "quarantine-test",
        status: "active",
      });
      throw new UnsupportedEnrollmentError();
    };
    const first = await post(eventId, dispatch);
    try {
      assert.equal(first.response.statusCode, 200, first.response.body);
      assert.deepEqual(first.response.json(), {
        received: true,
        status: "quarantined",
      });
      const [inbox] = await db
        .select()
        .from(stripeWebhookEvents)
        .where(eq(stripeWebhookEvents.id, eventId));
      assert.equal(inbox.status, "dead_letter");
      assert.equal(inbox.lastError, "unsupported_enrollment");
      assert.ok(inbox.processedAt instanceof Date);
      assert.equal(
        (await db
          .select()
          .from(learnerPlanAssignments)
          .where(eq(learnerPlanAssignments.learnerId, learner.id))).length,
        0,
      );

      const duplicate = await first.app.inject({
        method: "POST",
        url: "/api/billing/webhooks/stripe",
        headers: {
          "stripe-signature": Stripe.webhooks.generateTestHeaderString({
            payload: JSON.stringify({
              id: eventId,
              type: "customer.subscription.updated",
              created: 1_780_000_000,
              data: { object: { id: `sub_${eventId}`, metadata: {} } },
            }),
            secret,
          }),
          "content-type": "application/json",
        },
        payload: {
          id: eventId,
          type: "customer.subscription.updated",
          created: 1_780_000_000,
          data: { object: { id: `sub_${eventId}`, metadata: {} } },
        },
      });
      assert.equal(duplicate.statusCode, 200);
      assert.deepEqual(duplicate.json(), {
        received: true,
        status: "quarantined",
      });
      assert.equal(dispatchCalls, 1);
    } finally {
      await first.app.close();
      await db.delete(stripeWebhookEvents).where(eq(stripeWebhookEvents.id, eventId));
      await db.delete(learners).where(eq(learners.id, learner.id));
      await db.delete(users).where(eq(users.id, learnerUser.id));
      await db.delete(users).where(eq(users.id, parent.id));
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
    }
  },
);

test(
  "Postgres preserves genuine webhook failures as retryable",
  { skip },
  async () => {
    const eventId = `evt_retry_${randomUUID()}`;
    const result = await post(eventId, async () => {
      throw new Error("temporary entitlement database failure");
    });
    try {
      assert.equal(result.response.statusCode, 500);
      const [inbox] = await db
        .select()
        .from(stripeWebhookEvents)
        .where(eq(stripeWebhookEvents.id, eventId));
      assert.equal(inbox.status, "retryable");
      assert.match(inbox.lastError, /temporary entitlement database failure/);
    } finally {
      await result.app.close();
      await db.delete(stripeWebhookEvents).where(eq(stripeWebhookEvents.id, eventId));
    }
  },
);
