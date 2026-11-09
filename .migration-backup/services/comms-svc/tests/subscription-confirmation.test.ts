/**
 * §9 — comms-svc subscription confirmation delivery (DB-backed).
 *
 * Proves the internal billing-notification route, on a
 * `parent.subscription_confirmation` event, resolves the owner's email,
 * writes the in-app notification, and enqueues exactly one confirmation email
 * into the durable email outbox (dedupe-keyed so retries don't duplicate).
 *
 * POSTMARK_API_TOKEN is read at module load, so it (and INTERNAL_SERVICE_KEY)
 * are set before the route/postmark modules are imported. Skipped without
 * DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const KEY = "test-internal-key";

async function bootstrap() {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  process.env.POSTMARK_API_TOKEN = "test-postmark-token"; // makes isConfigured() true
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  const { registerBillingNotificationRoutes } = await import("../src/routes/billing-notifications.js");
  const db = createDb(process.env.DATABASE_URL!);
  setEmailOutboxDb(db as any); // durable path: sendEmail enqueues, never calls Postmark
  const app = Fastify({ logger: false });
  registerBillingNotificationRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  await app.close();
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

async function seedUser(db: any): Promise<{ userId: string; email: string }> {
  const { tenants, users } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `sc-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const email = `sc-parent-${stamp}@test.local`;
  const [u] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Confirm Parent", role: "PARENT", email } as any)
    .returning();
  return { userId: u.id as string, email };
}

function post(app: any, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/comms/internal/billing-notification",
    headers: { "x-internal-key": KEY, "content-type": "application/json" },
    payload: { eventType: "parent.subscription_confirmation", payload },
  });
}

test("confirmation event writes in-app notification + one durable email", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await bootstrap();
  try {
    const { sql } = await import("drizzle-orm");
    const { userId, email } = await seedUser(db);
    const subId = `sub_email_${Date.now()}`;
    const payload = { userId, planLabel: "Premium", stripeSubscriptionId: subId, deepLink: "https://app/x" };

    const res = await post(app, payload);
    assert.equal(res.statusCode, 200, res.body);

    const inapp: any = await db.execute(
      sql`SELECT title, template FROM parent_in_app_notifications WHERE parent_id = ${userId} AND template = 'subscription_confirmation'`,
    );
    assert.equal((Array.isArray(inapp) ? inapp : inapp.rows).length, 1, "one in-app notification");

    const emails: any = await db.execute(
      sql`SELECT to_email, tag FROM email_outbox WHERE to_email = ${email} AND tag = 'subscription_confirmation'`,
    );
    const rows = Array.isArray(emails) ? emails : emails.rows;
    assert.equal(rows.length, 1, "one email enqueued");
    assert.equal(rows[0].to_email, email);

    // Retry the same event — the email outbox dedupeKey collapses it.
    const res2 = await post(app, payload);
    assert.equal(res2.statusCode, 200);
    const emails2: any = await db.execute(
      sql`SELECT id FROM email_outbox WHERE to_email = ${email} AND tag = 'subscription_confirmation'`,
    );
    assert.equal((Array.isArray(emails2) ? emails2 : emails2.rows).length, 1, "still one email after retry");
  } finally {
    await teardown(app, db);
  }
});

test("missing userId is a safe no-op (200, no crash)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await bootstrap();
  try {
    const res = await post(app, { planLabel: "Premium" });
    assert.equal(res.statusCode, 200);
  } finally {
    await teardown(app, db);
  }
});
