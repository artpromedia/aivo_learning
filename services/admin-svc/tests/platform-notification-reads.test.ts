/**
 * Platform notification read-state tests (Finding A / D-01..D-03).
 *
 * The bell feed is computed from live signals (security incidents + audit
 * events); per-operator read/dismiss state persists in
 * platform_operator_notification_reads. These tests exercise, end to end
 * through the Fastify handlers with a forged PLATFORM_ADMIN JWT:
 *
 *   · GET returns the {items, nextCursor, unreadCount} envelope with tone
 *     defaults (incident → unread, info audit event → read)
 *   · POST /:id/read persists durably (visible on a fresh GET) + idempotent
 *   · POST /:id/unread explicitly un-reads a default-read item
 *   · POST /read-all {beforeTs} is timestamp-bounded
 *   · DELETE /:id dismisses (hidden from the feed, still per-operator)
 *   · read state is PER OPERATOR — operator B never sees operator A's marks
 *   · invalid ids are rejected 400
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, users, securityIncidents, adminAuditLog, appendAudit, platformOperatorNotificationReads } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const { eq } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerPlatformRoutes(app, db);
  await app.ready();

  const mkOperator = async (tag: string) => {
    const [op] = await db
      .insert(users)
      .values({
        email: `notif-op-${tag}-${Date.now()}@aivo.dev`,
        name: `Notif Op ${tag}`,
        role: "PLATFORM_ADMIN",
        passwordHash:
          "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      } as any)
      .returning();
    const token = await signJWT({
      sub: op.id,
      role: "PLATFORM_ADMIN",
      email: op.email,
      tenantId: null,
      name: op.name,
    } as any);
    return { id: op.id, auth: { authorization: `Bearer ${token}` } };
  };

  // Seed one open incident (default UNREAD) + one low-risk audit event
  // (default READ) so the feed always has both default classes.
  const [incident] = await db
    .insert(securityIncidents)
    .values({
      title: `notif-test incident ${Date.now()}`,
      severity: "sev2",
      status: "open",
      detectedAt: new Date(),
    } as any)
    .returning();
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    action: "notif_test.event.created",
    actorId: "00000000-0000-0000-0000-000000000000",
    actorEmail: "seed@aivo.dev",
    actorRole: "PLATFORM_ADMIN",
    onBehalfOfId: null,
    resourceType: "notif_test",
    resourceId: "seed",
    tenantId: null,
    details: {},
    ipAddress: null,
    userAgent: null,
  });

  const cleanup = async (operatorIds: string[]) => {
    for (const id of operatorIds) {
      await db.delete(platformOperatorNotificationReads).where(eq(platformOperatorNotificationReads.operatorId, id)).catch(() => {});
      await db.delete(users).where(eq(users.id, id)).catch(() => {});
    }
    await db.delete(securityIncidents).where(eq(securityIncidents.id, incident.id)).catch(() => {});
    await closeDb();
  };

  return { app, db, mkOperator, incidentId: `inc_${incident.id}`, cleanup };
}

async function getFeed(app: any, auth: Record<string, string>, qs = "") {
  const res = await app.inject({ method: "GET", url: `/api/admin-svc/notifications${qs}`, headers: auth });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as {
    items: { id: string; read: boolean; tone: string; ts: string; href: string }[];
    nextCursor: string | null;
    unreadCount: number;
  };
}

test("notification read state: envelope, defaults, durable read, idempotency, per-operator isolation", { skip: SKIP }, async () => {
  const { app, mkOperator, incidentId, cleanup } = await bootstrap();
  const a = await mkOperator("a");
  const b = await mkOperator("b");
  try {
    // Envelope + tone defaults.
    const feed = await getFeed(app, a.auth);
    assert.ok(Array.isArray(feed.items) && feed.items.length > 0, "feed has items");
    assert.ok(typeof feed.unreadCount === "number");
    const inc = feed.items.find((i) => i.id === incidentId);
    assert.ok(inc, "seeded incident appears in the feed");
    assert.equal(inc!.read, false, "incident defaults to unread");
    assert.equal(inc!.href, "/platform/security", "incident row carries a real destination");
    const infoItem = feed.items.find((i) => i.tone === "info");
    assert.ok(infoItem, "an info audit event appears");
    assert.equal(infoItem!.read, true, "info audit events default to read");

    // Mark read → durable on a FRESH GET (not client state).
    const mark = await app.inject({ method: "POST", url: `/api/admin-svc/notifications/${incidentId}/read`, headers: a.auth });
    assert.equal(mark.statusCode, 200, mark.body);
    const after = await getFeed(app, a.auth);
    assert.equal(after.items.find((i) => i.id === incidentId)!.read, true, "read state survives re-read");
    assert.equal(after.unreadCount, feed.unreadCount - 1, "unread count decremented");

    // Idempotent: marking again changes nothing.
    const again = await app.inject({ method: "POST", url: `/api/admin-svc/notifications/${incidentId}/read`, headers: a.auth });
    assert.equal(again.statusCode, 200);
    const after2 = await getFeed(app, a.auth);
    assert.equal(after2.unreadCount, after.unreadCount, "double mark-read is a no-op");

    // Per-operator isolation: B still sees the incident unread.
    const feedB = await getFeed(app, b.auth);
    assert.equal(feedB.items.find((i) => i.id === incidentId)!.read, false, "operator B unaffected");

    // Explicit unread on a default-read item.
    const un = await app.inject({ method: "POST", url: `/api/admin-svc/notifications/${infoItem!.id}/unread`, headers: a.auth });
    assert.equal(un.statusCode, 200);
    const after3 = await getFeed(app, a.auth);
    assert.equal(after3.items.find((i) => i.id === infoItem!.id)!.read, false, "explicit unread persists");

    // Invalid id shapes → 400.
    const bad = await app.inject({ method: "POST", url: "/api/admin-svc/notifications/evil%2F..%2Fpath/read", headers: a.auth });
    assert.equal(bad.statusCode, 400);
  } finally {
    await cleanup([a.id, b.id]);
    await app.close();
  }
});

test("read-all is timestamp-bounded and dismiss hides per-operator", { skip: SKIP }, async () => {
  const { app, db, mkOperator, incidentId, cleanup } = await bootstrap();
  const a = await mkOperator("c");
  try {
    const feed = await getFeed(app, a.auth);
    const before = feed.items[0]?.ts ?? new Date().toISOString();

    // read-all bounded at the newest current item: everything current reads.
    const ra = await app.inject({
      method: "POST",
      url: "/api/admin-svc/notifications/read-all",
      headers: { ...a.auth, "content-type": "application/json" },
      payload: { beforeTs: before },
    });
    assert.equal(ra.statusCode, 200, ra.body);
    const after = await getFeed(app, a.auth);
    assert.equal(after.unreadCount, 0, "everything at/before the bound is read");

    // A NEW incident arriving after the bound stays unread on re-read-all
    // with the OLD bound.
    const { securityIncidents } = await import("@aivo/db");
    const [fresh] = await db
      .insert(securityIncidents)
      .values({ title: `post-bound incident ${Date.now()}`, severity: "sev1", status: "open", detectedAt: new Date(Date.now() + 1000) } as any)
      .returning();
    try {
      const ra2 = await app.inject({
        method: "POST",
        url: "/api/admin-svc/notifications/read-all",
        headers: { ...a.auth, "content-type": "application/json" },
        payload: { beforeTs: before },
      });
      assert.equal(ra2.statusCode, 200);
      const withFresh = await getFeed(app, a.auth);
      const freshRow = withFresh.items.find((i) => i.id === `inc_${fresh.id}`);
      assert.ok(freshRow, "fresh incident in feed");
      assert.equal(freshRow!.read, false, "item newer than beforeTs stays unread");

      // Dismiss removes the row from THIS operator's feed.
      const del = await app.inject({ method: "DELETE", url: `/api/admin-svc/notifications/${incidentId}`, headers: a.auth });
      assert.equal(del.statusCode, 200);
      const afterDismiss = await getFeed(app, a.auth);
      assert.equal(afterDismiss.items.some((i) => i.id === incidentId), false, "dismissed row hidden");

      // Bad beforeTs → 400.
      const badTs = await app.inject({
        method: "POST",
        url: "/api/admin-svc/notifications/read-all",
        headers: { ...a.auth, "content-type": "application/json" },
        payload: { beforeTs: "not-a-date" },
      });
      assert.equal(badTs.statusCode, 400);
    } finally {
      const { eq } = await import("drizzle-orm");
      await db.delete((await import("@aivo/db")).securityIncidents).where(eq((await import("@aivo/db")).securityIncidents.id, fresh.id)).catch(() => {});
    }
  } finally {
    await cleanup([a.id]);
    await app.close();
  }
});
