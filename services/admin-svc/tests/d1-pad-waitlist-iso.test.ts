/**
 * Round 2 D1 — pad waitlist dates are ISO 8601.
 *
 * `rows[].createdAt` used to be the postgres driver's text form of a
 * timestamptz (`2026-11-02 10:34:53.454+00`). Every date the GET returns —
 * `createdAt`, `refund.requestedAt`, `refund.confirmedAt` and `readAt` — is
 * now `YYYY-MM-DDTHH:MM:SS.mmmZ`, and denotes the same instant as the
 * stored value. A null refund confirmation stays null.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { bearer, capture } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test("padIso: Date, ISO and driver text forms", async () => {
  const { padIso } = await import("../src/routes/pad-waitlist.js");
  assert.equal(padIso(new Date("2026-11-02T10:34:53.454Z")), "2026-11-02T10:34:53.454Z");
  assert.equal(padIso("2026-11-02T10:34:53.454Z"), "2026-11-02T10:34:53.454Z");
  assert.equal(padIso("2026-11-02 12:34:53.454+02"), "2026-11-02T10:34:53.454Z");
  assert.equal(padIso(null), null);
  assert.equal(padIso(""), null);
  assert.equal(padIso("not a date"), null);
});

test("pad waitlist GET: every date field is ISO 8601 UTC", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { registerPadWaitlistRoutes } = await import("../src/routes/pad-waitlist.js");
  const db = createDb(url!);
  const webMigrations = path.resolve(here, "../../../apps/web/src/server/db/migrations");
  for (const file of ["0043_pad_waitlist.sql", "0067_pad_deposit_refund_operations.sql"]) {
    const text = fs.readFileSync(path.join(webMigrations, file), "utf8");
    for (const stmt of text.split("--> statement-breakpoint")) if (stmt.trim()) await db.execute(sql.raw(stmt));
  }
  const app = Fastify({ logger: false });
  registerPadWaitlistRoutes(app, db);
  await app.ready();
  const marker = `d1pad${Date.now()}`;
  // Stored with a non-UTC offset and sub-millisecond digits on purpose.
  const createdText = "2026-10-30 09:15:42.123456+02";
  const requestedText = "2026-10-31 18:00:00.5-05";
  try {
    await db.execute(sql`
      INSERT INTO pad_waitlist_signups (id, tenant_id, email, email_norm, country, preferred_color, plan, created_at)
      VALUES (${`${marker}-a`}, 't-public', ${`${marker}-a@example.com`}, ${`${marker}-a@example.com`}, 'US', 'aivo-violet', 'deposit', ${createdText}::timestamptz),
             (${`${marker}-b`}, 't-public', ${`${marker}-b@example.com`}, ${`${marker}-b@example.com`}, 'US', 'aivo-aqua', 'free', ${createdText}::timestamptz)`);
    await db.execute(sql`
      INSERT INTO pad_reservations (id, tenant_id, code, signup_id, email, email_norm, amount_cents, status)
      VALUES (${`${marker}-rsv`}, 't-public', ${`RSV-${marker}`}, ${`${marker}-a`}, ${`${marker}-a@example.com`}, ${`${marker}-a@example.com`}, 10000, 'refund_pending')`);
    await db.execute(sql`
      INSERT INTO pad_deposit_refunds (id, tenant_id, reservation_id, amount_cents, currency, gateway, payment_ref, status, requested_via, requested_at)
      VALUES (${`${marker}-rf`}, 't-public', ${`${marker}-rsv`}, 10000, 'USD', 'stripe', 'pi_test', 'pending', 'operator', ${requestedText}::timestamptz)`);

    const res = await app.inject({
      method: "GET",
      url: `/api/admin-svc/pad-waitlist?q=${marker}`,
      headers: await bearer({ sub: "d1000000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN" }),
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.rows.length, 2);
    capture("d1-pad-waitlist.200", res);
    const a = body.rows.find((r: any) => r.id === `${marker}-a`);
    const b = body.rows.find((r: any) => r.id === `${marker}-b`);
    assert.equal(a.createdAt, "2026-10-30T07:15:42.123Z");
    assert.equal(b.createdAt, "2026-10-30T07:15:42.123Z");
    assert.ok(a.refund, "the refund operation is joined");
    assert.equal(a.refund.requestedAt, "2026-10-31T23:00:00.500Z");
    assert.equal(a.refund.confirmedAt, null);
    assert.equal(b.refund, null);
    assert.match(body.readAt, ISO);
    for (const r of body.rows) assert.match(r.createdAt, ISO);
  } finally {
    await db.execute(sql`DELETE FROM pad_deposit_refunds WHERE id = ${`${marker}-rf`}`);
    await db.execute(sql`DELETE FROM pad_reservations WHERE id = ${`${marker}-rsv`}`);
    await db.execute(sql`DELETE FROM pad_waitlist_signups WHERE id LIKE ${`${marker}%`}`);
    await app.close();
    await closeDb(db);
  }
});
