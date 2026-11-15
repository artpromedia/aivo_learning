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

async function seedTenantAdmin(db: any, label: string) {
  const { tenants, users } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `prefs-${label}-${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [u] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: `prefs-${label}-admin`,
      role: "DISTRICT_ADMIN",
      email: `prefs-${label}-admin-${stamp}@test.local`,
    } as any)
    .returning();
  return { tenantId: t.id as string, adminId: u.id as string };
}

async function cleanupTenant(db: any, tenantId: string) {
  const { eq } = await import("drizzle-orm");
  const { tenants, users } = await import("@aivo/db");
  await db.delete(users).where(eq(users.tenantId, tenantId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
}

function scopedRequests(userId: string) {
  return [
    { method: "GET" as const, url: `/api/comms/preferences/${userId}` },
    { method: "PUT" as const, url: `/api/comms/preferences/${userId}`, payload: { email: { enabled: false } } },
    { method: "GET" as const, url: `/api/comms/notifications/${userId}` },
  ];
}

test(
  "DISTRICT_ADMIN from another tenant cannot read/write a user's preferences or notifications",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const fix = await seed(db);
    const other = await seedTenantAdmin(db, "other");
    try {
      const token = await tokenFor(other.adminId, "DISTRICT_ADMIN", other.tenantId);
      for (const req of scopedRequests(fix.parentId)) {
        const res = await app.inject({
          ...req,
          headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
        });
        assert.equal(res.statusCode, 403, `${req.method} ${req.url}`);
      }
      const { eq } = await import("drizzle-orm");
      const { parentNotificationPreferences } = await import("@aivo/db");
      const rows = await db
        .select()
        .from(parentNotificationPreferences)
        .where(eq(parentNotificationPreferences.parentId, fix.parentId));
      assert.equal(rows.length, 0, "cross-tenant PUT must not write");
    } finally {
      await cleanup(db, fix);
      await cleanupTenant(db, other.tenantId);
      await teardown(app, db);
    }
  },
);

test(
  "tenantless DISTRICT_ADMIN is denied; same-tenant DISTRICT_ADMIN is allowed for a teacher and refused a parent (O27)",
  { skip: SKIP },
  async () => {
    // O27 (owner accepted the recommended default on 2026-11-15): a
    // same-tenant district admin no longer reads or changes a parent's
    // preferences or inbox. This case used to allow the parent; it changed
    // with the policy. A non-parent user of the tenant stays reachable.
    const { app, db } = await bootstrap();
    const fix = await seed(db);
    const { users, parentNotificationPreferences } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [teacher] = await db
      .insert(users)
      .values({ tenantId: fix.tenantId, name: "prefs-teacher", role: "TEACHER", email: `prefs-teacher-${Date.now()}@test.local` } as any)
      .returning();
    try {
      const { signJWT } = await import("@aivo/security");
      const tenantless = await signJWT({ sub: "tenantless-admin", role: "DISTRICT_ADMIN" }, "5m");
      const sameTenant = await tokenFor("same-tenant-admin", "DISTRICT_ADMIN", fix.tenantId);
      for (const target of [fix.parentId, teacher.id as string]) {
        for (const req of scopedRequests(target)) {
          const denied = await app.inject({
            ...req,
            headers: { Authorization: `Bearer ${tenantless}`, "content-type": "application/json" },
          });
          assert.equal(denied.statusCode, 403, `tenantless ${req.method} ${req.url}`);
        }
      }
      for (const req of scopedRequests(fix.parentId)) {
        const refused = await app.inject({
          ...req,
          headers: { Authorization: `Bearer ${sameTenant}`, "content-type": "application/json" },
        });
        assert.equal(refused.statusCode, 403, `same-tenant → parent ${req.method} ${req.url}`);
      }
      for (const req of scopedRequests(teacher.id)) {
        const allowed = await app.inject({
          ...req,
          headers: { Authorization: `Bearer ${sameTenant}`, "content-type": "application/json" },
        });
        assert.equal(allowed.statusCode, 200, `same-tenant → teacher ${req.method} ${req.url}`);
      }
    } finally {
      await db.delete(parentNotificationPreferences).where(eq(parentNotificationPreferences.parentId, teacher.id));
      await cleanup(db, fix);
      await teardown(app, db);
    }
  },
);
