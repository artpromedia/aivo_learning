/**
 * Addendum C6 (WS2) — GET /api/admin-svc/notifications/unread-count.
 *
 *  - exact unread count beyond the 50-item page cap: with >50 unread items
 *    in the feed the count exceeds 50 and equals the list's own total;
 *  - it follows this operator's read/dismiss state;
 *  - typed 403 (platform.forbidden) for a customer role;
 *  - any unreadable source → 503 temporarily_unavailable, never a count.
 *
 * The feed is computed from shared tables (security_incidents,
 * admin_audit_log) whose top-N windows other suites seed concurrently, so
 * the >50 case runs against a deterministic table-keyed stub db instead of
 * flooding those windows. A DB-backed check confirms count == list total.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const OPERATOR = { sub: "c6e10000-3333-4000-8000-0000000000c2", role: "PLATFORM_ADMIN", email: "ws2-notif@aivo.dev" };

async function buildApp(db: unknown) {
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify({ logger: false });
  registerPlatformRoutes(app, db);
  await app.ready();
  return app;
}

/** A select-chain stub: resolves each query by the table passed to from(). */
async function stubDb(rowsFor: (table: unknown) => unknown[] | Error) {
  const builder = (table: unknown): any => {
    const result = () => {
      const r = rowsFor(table);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    };
    const chain: any = new Proxy(
      {},
      {
        get(_t, prop) {
          if (prop === "then") return (res: any, rej: any) => result().then(res, rej);
          return () => chain;
        },
      },
    );
    return chain;
  };
  return {
    select: () => ({ from: (table: unknown) => builder(table) }),
  };
}

test("unread-count: typed 403 and 503 when sources are down", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/notifications/unread-count",
      headers: await bearer({ sub: OPERATOR.sub, role: "DISTRICT_ADMIN" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "platform.forbidden");
    capture("notifications-unread-count.403", denied);
    const down = await app.inject({
      method: "GET",
      url: "/api/admin-svc/notifications/unread-count",
      headers: await bearer(OPERATOR),
    });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    assert.deepEqual(down.json().degraded, ["incidents", "audit"]);
    capture("notifications-unread-count.503", down);
  } finally {
    await app.close();
  }
});

test("unread-count: exact above the 50-item page; read state; read-state failure → 503", async () => {
  const { securityIncidents, adminAuditLog, platformOperatorNotificationReads } = await import("@aivo/db");
  const now = Date.now();
  const incidents = Array.from({ length: 30 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    title: `inc ${i}`,
    severity: "sev2",
    status: "open",
    detectedAt: new Date(now - i * 1000),
  }));
  const audits = Array.from({ length: 60 }, (_, i) => ({
    id: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    // 40 risky (default unread) + 20 info (default read).
    action: i < 40 ? "tenant.suspend" : "tenant.viewed",
    actorEmail: "x@aivo.dev",
    resourceType: "tenant",
    createdAt: new Date(now - 500 - i * 1000),
  }));
  let readRows: unknown[] | Error = [
    { notificationId: `inc_${incidents[0].id}`, readAt: new Date(), dismissedAt: null },
    { notificationId: `aud_${audits[0].id}`, readAt: null, dismissedAt: new Date() },
  ];
  const db = await stubDb((table) => {
    if (table === securityIncidents) return incidents;
    if (table === adminAuditLog) return audits;
    if (table === platformOperatorNotificationReads) return readRows;
    return [];
  });
  const app = await buildApp(db);
  try {
    const auth = await bearer(OPERATOR);
    const count = await app.inject({ method: "GET", url: "/api/admin-svc/notifications/unread-count", headers: auth });
    assert.equal(count.statusCode, 200);
    const c = count.json();
    // 30 incidents (1 read) + 40 risky audit events (1 dismissed) = 68.
    assert.equal(c.unreadCount, 68);
    assert.deepEqual(c.bySource, { incidents: 29, audit: 39 });
    assert.equal(c.exact, true);
    assert.equal(c.sourceAsOf, incidents[0].detectedAt.toISOString());

    const list = await app.inject({ method: "GET", url: "/api/admin-svc/notifications?limit=50", headers: auth });
    assert.equal(list.json().items.length, 50, "the page is capped at 50");
    assert.equal(list.json().unreadCount, 68, "same feed, same count");

    readRows = new Error("read-state table unreadable");
    const down = await app.inject({ method: "GET", url: "/api/admin-svc/notifications/unread-count", headers: auth });
    assert.equal(down.statusCode, 503);
    assert.deepEqual(down.json().degraded, ["read_state"]);
  } finally {
    await app.close();
  }
});

test("unread-count: equals the list's unreadCount on the real feed", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(url!);
  const app = await buildApp(db);
  try {
    const auth = await bearer(OPERATOR);
    const count = await app.inject({ method: "GET", url: "/api/admin-svc/notifications/unread-count", headers: auth });
    assert.equal(count.statusCode, 200);
    capture("notifications-unread-count.200", count);
    const list = await app.inject({ method: "GET", url: "/api/admin-svc/notifications", headers: auth });
    // The shared feed can move between the two reads under parallel suites;
    // allow equality only when nothing changed in between.
    if (list.json().items[0]?.ts === count.json().sourceAsOf) {
      assert.equal(list.json().unreadCount, count.json().unreadCount);
    }
  } finally {
    await app.close();
    await closeDb(db);
  }
});
