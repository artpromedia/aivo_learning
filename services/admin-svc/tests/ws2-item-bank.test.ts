/**
 * Addendum C6 (WS2) — GET /api/admin-svc/domain-items/summary.
 *
 *  - counts per lifecycle status (draft / in_review / approved / retired)
 *    overall and per task schema, from SQL over every row;
 *  - typed 403 (capability_required) without content.manage; 503 when the
 *    store is down. No payload or answer key in the body.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const OPERATOR = { sub: "c6d20000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-items@aivo.dev" };

async function buildApp(db: unknown) {
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");
  const app = Fastify({ logger: false });
  registerDomainItemRoutes(app, db);
  await app.ready();
  return app;
}

test("item bank summary: typed 403 and 503", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/domain-items/summary",
      headers: await bearer({ sub: OPERATOR.sub, role: "ENGINEERING" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("item-bank-summary.403", denied);
    const down = await app.inject({ method: "GET", url: "/api/admin-svc/domain-items/summary", headers: await bearer(OPERATOR) });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("item-bank-summary.503", down);
  } finally {
    await app.close();
  }
});

test("item bank summary: counts by status and schema", { skip: !url }, async () => {
  const { createDb, closeDb, domainItems } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2item${Date.now()}`;
  const schemaA = `${marker}-A@v1`;
  const schemaB = `${marker}-B@v1`;
  try {
    const rows = [
      [schemaA, "draft"],
      [schemaA, "draft"],
      [schemaA, "in_review"],
      [schemaA, "approved"],
      [schemaB, "approved"],
      [schemaB, "retired"],
    ];
    await db.insert(domainItems).values(
      rows.map(([schema, status], i) => ({
        itemKey: `${marker}.${i}`,
        schema,
        construct: "ws2",
        status,
        payload: { secret: "never in summary" },
        answerKey: { a: 1 },
      })) as never,
    );
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/domain-items/summary", headers: await bearer(OPERATOR) });
    assert.equal(res.statusCode, 200);
    const b = res.json();
    const a = b.bySchema.find((x: any) => x.schema === schemaA);
    const bb = b.bySchema.find((x: any) => x.schema === schemaB);
    assert.deepEqual(a, { schema: schemaA, draft: 2, in_review: 1, approved: 1, retired: 0 });
    assert.deepEqual(bb, { schema: schemaB, draft: 0, in_review: 0, approved: 1, retired: 1 });
    assert.ok(b.totals.draft >= 2 && b.totals.approved >= 2);
    assert.equal(b.totals.total, b.totals.draft + b.totals.in_review + b.totals.approved + b.totals.retired + b.totals.unrecognizedStatus);
    assert.equal(b.state, "available");
    assert.ok(b.readAt && b.sourceAsOf);
    assert.ok(!res.body.includes("never in summary"), "no payload content");
    capture("item-bank-summary.200", res);
  } finally {
    await db.delete(domainItems).where(like(domainItems.itemKey, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});
