/**
 * Integration tests for PUT /api/comms/preferences/:userId persistence.
 *
 * The previous handler returned `{ status: 'updated' }` without writing,
 * silently discarding the user's preferences. These tests lock in that:
 *   - PUT actually inserts the row on first save,
 *   - subsequent PUT updates rather than duplicates,
 *   - GET returns the persisted prefs (merged over defaults), and
 *   - cross-user access is still blocked.
 *
 * DB-backed; skipped when DATABASE_URL is absent so the broader suite
 * can still run without a Postgres handy.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

async function seed(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const stamp = Date.now();
  const [t] = await db
    .insert(tenants)
    .values({ name: `prefs-test-${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [u] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "prefs-parent",
      role: "PARENT",
      email: `prefs-parent-${stamp}@test.local`,
    } as any)
    .returning();
  return { tenantId: t.id as string, parentId: u.id as string };
}

async function cleanup(db: any, fix: { tenantId: string; parentId: string }) {
  const { eq } = await import("drizzle-orm");
  const { tenants, users, parentNotificationPreferences } = await import("@aivo/db");
  await db
    .delete(parentNotificationPreferences)
    .where(eq(parentNotificationPreferences.parentId, fix.parentId));
  await db.delete(users).where(eq(users.tenantId, fix.tenantId));
  await db.delete(tenants).where(eq(tenants.id, fix.tenantId));
}

async function tokenFor(sub: string, role: string, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, tenantId }, "5m");
}

test(
  "PUT /api/comms/preferences/:userId persists, GET reads back, single row across upserts",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const fix = await seed(db);
    try {
      const token = await tokenFor(fix.parentId, "PARENT", fix.tenantId);
      const payload = {
        email: { enabled: true, digest: "weekly", marketing: true },
        push: { enabled: false, sessionReminders: false, progressUpdates: true },
        sms: { enabled: true },
      };
      // First PUT — inserts the row.
      const put1 = await app.inject({
        method: "PUT",
        url: `/api/comms/preferences/${fix.parentId}`,
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload,
      });
      assert.equal(put1.statusCode, 200);
      assert.equal(put1.json().status, "updated");

      // GET surfaces the persisted prefs.
      const get1 = await app.inject({
        method: "GET",
        url: `/api/comms/preferences/${fix.parentId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(get1.statusCode, 200);
      const got = get1.json();
      assert.equal(got.email.digest, "weekly");
      assert.equal(got.email.marketing, true);
      assert.equal(got.push.enabled, false);
      assert.equal(got.sms.enabled, true);

      // Second PUT — upserts; we should still have exactly one row.
      const put2 = await app.inject({
        method: "PUT",
        url: `/api/comms/preferences/${fix.parentId}`,
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        payload: { ...payload, email: { ...payload.email, digest: "daily" } },
      });
      assert.equal(put2.statusCode, 200);

      const { parentNotificationPreferences } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const rows = await db
        .select()
        .from(parentNotificationPreferences)
        .where(eq(parentNotificationPreferences.parentId, fix.parentId));
      assert.equal(rows.length, 1, "upsert must not create a second row");
      assert.equal((rows[0].prefs as any).email.digest, "daily");
    } finally {
      await cleanup(db, fix);
      await teardown(app, db);
    }
  },
);

test(
  "PUT /api/comms/preferences/:userId rejects when caller is not the owner and not admin",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const fix = await seed(db);
    try {
      const otherToken = await tokenFor("other-parent-id", "PARENT", fix.tenantId);
      const res = await app.inject({
        method: "PUT",
        url: `/api/comms/preferences/${fix.parentId}`,
        headers: { Authorization: `Bearer ${otherToken}`, "content-type": "application/json" },
        payload: { email: { enabled: false } },
      });
      assert.equal(res.statusCode, 403);
    } finally {
      await cleanup(db, fix);
      await teardown(app, db);
    }
  },
);
