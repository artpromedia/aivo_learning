/**
 * Addendum C6 (WS2) — lead totals and pad-waitlist server search/filter.
 *
 * Leads:
 *  - `totals` (list) and GET /leads/totals: queue-wide all / assignedToMe /
 *    unassigned / byStatus / byOwner, independent of page and filters;
 *    assignedToMe is the caller's own id from the token;
 *  - typed 403 (platform.forbidden with the required roles, from the owner
 *    route policy that answers ahead of the route); 503 when the store is down.
 * Pad waitlist:
 *  - q / plan / country / color filters, keyset cursor pages disjoint and
 *    exhaustive, `matched` independent of the page;
 *  - 422 on malformed filters; 503 when the store is down.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const ME = { sub: "c6f10000-3333-4000-8000-0000000000c1", role: "SALES", email: "ws2-sales@aivo.dev" };
const OTHER = "c6f10000-3333-4000-8000-0000000000c2";

async function buildApp(db: unknown) {
  const { registerLeadRoutes } = await import("../src/routes/leads.js");
  const { registerPadWaitlistRoutes } = await import("../src/routes/pad-waitlist.js");
  const app = Fastify({ logger: false });
  registerLeadRoutes(app, db);
  registerPadWaitlistRoutes(app, db);
  await app.ready();
  return app;
}

test("leads + pad: typed 403, 422s and 503 (no db needed)", async () => {
  const db = throwingDb();
  const app = await buildApp(db);
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/leads/totals",
      headers: await bearer({ sub: ME.sub, role: "SUPPORT" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "platform.forbidden");
    assert.deepEqual([...denied.json().required_roles].sort(), ["PLATFORM_ADMIN", "SALES"]);
    capture("leads-totals.403", denied);
    const auth = await bearer(ME);
    for (const path of ["/api/admin-svc/leads", "/api/admin-svc/leads/totals"]) {
      const res = await app.inject({ method: "GET", url: path, headers: auth });
      assert.equal(res.statusCode, 503, path);
      assert.equal(res.json().code, "temporarily_unavailable");
      if (path.endsWith("totals")) capture("leads-totals.503", res);
    }

    const admin = await bearer({ sub: ME.sub, role: "PLATFORM_ADMIN" });
    for (const [qs, code] of [
      ["plan=gold", "invalid_plan"],
      ["country=%3Cscript%3E", "invalid_country"],
      ["limit=1001", "invalid_limit"],
      ["cursor=@@", "invalid_cursor"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: `/api/admin-svc/pad-waitlist?${qs}`, headers: admin });
      assert.equal(res.statusCode, 422, qs);
      assert.equal(res.json().code, code, qs);
    }
    const padDown = await app.inject({ method: "GET", url: "/api/admin-svc/pad-waitlist", headers: admin });
    assert.equal(padDown.statusCode, 503);
    capture("pad-waitlist.503", padDown);
    const padDenied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/pad-waitlist",
      headers: await bearer({ sub: ME.sub, role: "MARKETING" }),
    });
    assert.equal(padDenied.statusCode, 403);
    assert.equal(padDenied.json().code, "permission_required");
  } finally {
    await app.close();
  }
});

test("leads: queue-wide totals independent of page and filters", { skip: !url }, async () => {
  const { createDb, closeDb, leadSubmissions } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2lead${Date.now()}`;
  try {
    const auth = await bearer(ME);
    const before = (await app.inject({ method: "GET", url: "/api/admin-svc/leads/totals", headers: auth })).json();
    await db.insert(leadSubmissions).values([
      { type: "demo", name: `${marker} a`, email: `${marker}a@x.dev`, status: "new", ownerId: ME.sub, ownerEmail: ME.email },
      { type: "demo", name: `${marker} b`, email: `${marker}b@x.dev`, status: "contacted", ownerId: ME.sub, ownerEmail: ME.email },
      { type: "demo", name: `${marker} c`, email: `${marker}c@x.dev`, status: "new", ownerId: OTHER },
      { type: "demo", name: `${marker} d`, email: `${marker}d@x.dev`, status: "qualified" },
    ] as never);

    const totals = await app.inject({ method: "GET", url: "/api/admin-svc/leads/totals", headers: auth });
    assert.equal(totals.statusCode, 200);
    const t = totals.json();
    // Other suites write leads concurrently: queue-wide deltas are lower
    // bounds; assignedToMe is keyed on this test's own actor, so it is exact.
    assert.ok(t.all - before.all >= 4);
    assert.equal(t.assignedToMe - before.assignedToMe, 2);
    assert.ok(t.unassigned - before.unassigned >= 1);
    assert.ok(t.byStatus.new - before.byStatus.new >= 2);
    const mine = t.byOwner.find((o: any) => o.ownerId === ME.sub);
    assert.ok(mine && mine.count >= 2 && mine.ownerEmail === ME.email);
    assert.ok(t.readAt);
    capture("leads-totals.200", totals);

    // The list carries the same totals on every page and under any filter;
    // `total` counts the filter.
    const p1 = await app.inject({ method: "GET", url: `/api/admin-svc/leads?search=${marker}&pageSize=1&page=1`, headers: auth });
    const p2 = await app.inject({ method: "GET", url: `/api/admin-svc/leads?search=${marker}&owner=me&pageSize=1&page=2`, headers: auth });
    assert.equal(p1.json().total, 4);
    assert.equal(p2.json().total, 2, "assigned to me within this filter");
    assert.equal(p1.json().totals.assignedToMe, t.assignedToMe, "totals do not move with the filter");
    assert.equal(p2.json().totals.assignedToMe, t.assignedToMe, "or with the page");
  } finally {
    await db.delete(leadSubmissions).where(like(leadSubmissions.name, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});

test("pad waitlist: search/filter + cursor pages; matched independent of page", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(url!);
  const webMigrations = path.resolve(here, "../../../apps/web/src/server/db/migrations");
  for (const file of ["0043_pad_waitlist.sql", "0067_pad_deposit_refund_operations.sql"]) {
    const text = fs.readFileSync(path.join(webMigrations, file), "utf8");
    for (const stmt of text.split("--> statement-breakpoint")) if (stmt.trim()) await db.execute(sql.raw(stmt));
  }
  const app = await buildApp(db);
  const marker = `ws2pad${Date.now()}`;
  try {
    const base = Date.now() - 3_600_000;
    const seed = [
      { n: 0, country: "US", color: "aivo-violet", plan: "free" },
      { n: 1, country: "US", color: "aivo-aqua", plan: "deposit" },
      { n: 2, country: "CA", color: "aivo-violet", plan: "free" },
      { n: 3, country: "US", color: "aivo-violet", plan: "free" },
      { n: 4, country: "GB", color: "midnight-navy", plan: "free" },
    ];
    for (const r of seed) {
      const email = `${marker}-${r.n}@example.com`;
      // Rows 0 and 3 share a millisecond: the keyset must still split them.
      const at = new Date(base + (r.n === 3 ? 0 : r.n) * 1000).toISOString();
      await db.execute(sql`
        INSERT INTO pad_waitlist_signups (id, tenant_id, email, email_norm, country, preferred_color, plan, created_at)
        VALUES (${`${marker}-${r.n}`}, 't-public', ${email}, ${email}, ${r.country}, ${r.color}, ${r.plan}, ${at}::timestamptz)`);
    }
    // Row 2 has a deposit reservation, so it reads as plan=deposit.
    await db.execute(sql`
      INSERT INTO pad_reservations (id, tenant_id, code, signup_id, email, email_norm, amount_cents, status)
      VALUES (${`${marker}-rsv`}, 't-public', ${`RSV-${marker}`}, ${`${marker}-2`}, ${`${marker}-2@example.com`}, ${`${marker}-2@example.com`}, 10000, 'held')`);

    const auth = await bearer({ sub: ME.sub, role: "PLATFORM_ADMIN" });
    const get = (qs: string) => app.inject({ method: "GET", url: `/api/admin-svc/pad-waitlist?q=${marker}&${qs}`, headers: auth });

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await get(`limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().matched, 5, "matched independent of page");
      seen.push(...res.json().rows.map((r: any) => r.id));
      if (pages === 0) capture("pad-waitlist.200", res);
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 6);
    assert.equal(pages, 3);
    assert.equal(seen.length, 5);
    assert.equal(new Set(seen).size, 5);
    // Emails stay masked even when searched by email.
    const one = await get("limit=1");
    assert.ok(one.json().rows.every((r: any) => !r.maskedEmail.includes(marker)));

    const deposit = await get("plan=deposit");
    assert.deepEqual(deposit.json().rows.map((r: any) => r.id).sort(), [`${marker}-1`, `${marker}-2`]);
    assert.equal(deposit.json().matched, 2);
    const us = await get("country=US&color=aivo-violet");
    assert.deepEqual(us.json().rows.map((r: any) => r.id).sort(), [`${marker}-0`, `${marker}-3`]);
    assert.deepEqual(us.json().filters, { q: marker, plan: null, country: "US", color: "aivo-violet" });
    assert.equal(us.json().state, "available");
  } finally {
    await db.execute(sql`DELETE FROM pad_reservations WHERE id = ${`${marker}-rsv`}`);
    await db.execute(sql`DELETE FROM pad_waitlist_signups WHERE id LIKE ${`${marker}%`}`);
    await app.close();
    await closeDb(db);
  }
});
