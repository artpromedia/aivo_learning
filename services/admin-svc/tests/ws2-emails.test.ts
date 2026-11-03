/**
 * Addendum C6 (WS2) — platform email grid template filter/sort and the
 * daily aggregate.
 *
 *  - `template=<alias>` / `template=none` filter; `sort=templateAlias:*`
 *    pages disjoint + exhaustive even with null aliases (coalesced keyset);
 *  - /settings/emails/daily: zero-filled UTC days, counts per status from
 *    SQL over every row in the window, echoed range, template filter;
 *  - typed 403 (capability_required); 422s; 503 when the store is down.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const OPERATOR = { sub: "c6a20000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-email@aivo.dev" };

async function buildApp(db: unknown) {
  const { registerSettingsRoutes } = await import("../src/routes/settings.js");
  const app = Fastify({ logger: false });
  registerSettingsRoutes(app, db);
  await app.ready();
  return app;
}

test("emails: typed 403, 422s, 503 (no db needed)", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/settings/emails/daily",
      headers: await bearer({ sub: OPERATOR.sub, role: "DISTRICT_ADMIN" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("emails-daily.403", denied);
    const auth = await bearer(OPERATOR);
    for (const [path, code] of [
      ["/api/admin-svc/settings/emails?template=bad%20alias", "invalid_template"],
      ["/api/admin-svc/settings/emails/daily?days=0", "invalid_days"],
      ["/api/admin-svc/settings/emails/daily?days=91", "invalid_days"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: path, headers: auth });
      assert.equal(res.statusCode, 422, path);
      assert.equal(res.json().code, code, path);
    }
    for (const path of ["/api/admin-svc/settings/emails", "/api/admin-svc/settings/emails/daily"]) {
      const res = await app.inject({ method: "GET", url: path, headers: auth });
      assert.equal(res.statusCode, 503, path);
      assert.equal(res.json().code, "temporarily_unavailable");
      if (path.endsWith("daily")) capture("emails-daily.503", res);
    }
  } finally {
    await app.close();
  }
});

test("emails: template filter + sort; daily aggregate", { skip: !url }, async () => {
  const { createDb, closeDb, emailOutbox } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2mail${Date.now()}`;
  const tplA = `${marker}_a`;
  const tplB = `${marker}_b`;
  try {
    const now = Date.now();
    const rows = [
      { alias: tplA, status: "sent", daysAgo: 0 },
      { alias: tplA, status: "failed", daysAgo: 0 },
      { alias: tplB, status: "sent", daysAgo: 1 },
      { alias: null, status: "sent", daysAgo: 1 },
      { alias: null, status: "dead_letter", daysAgo: 2 },
      { alias: tplB, status: "pending", daysAgo: 20 },
    ];
    await db.insert(emailOutbox).values(
      rows.map((r, i) => ({
        sendKind: r.alias ? "template" : "raw",
        toEmail: `${marker}-${i}@example.test`,
        templateAlias: r.alias,
        status: r.status,
        createdAt: new Date(now - r.daysAgo * 86_400_000),
      })) as never,
    );
    const auth = await bearer(OPERATOR);
    const get = (qs: string) =>
      app.inject({ method: "GET", url: `/api/admin-svc/settings/emails?q=${marker}&${qs}`, headers: auth });

    const a = await get(`template=${tplA}`);
    assert.equal(a.statusCode, 200);
    assert.equal(a.json().total, 2);
    assert.ok(a.json().rows.every((r: any) => r.templateAlias === tplA));
    assert.deepEqual(a.json().filters, { template: tplA });
    capture("emails.200", a);
    const none = await get("template=none");
    assert.equal(none.json().total, 2);
    assert.ok(none.json().rows.every((r: any) => r.templateAlias === null));

    for (const dir of ["asc", "desc"]) {
      const seen: any[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const res = await get(`sort=templateAlias:${dir}&size=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
        assert.equal(res.statusCode, 200);
        seen.push(...res.json().rows);
        cursor = res.json().nextCursor;
        pages += 1;
      } while (cursor && pages < 6);
      assert.equal(seen.length, 6, `${dir}: exhaustive`);
      assert.equal(new Set(seen.map((r) => r.id)).size, 6, `${dir}: disjoint`);
      const keys = seen.map((r) => r.templateAlias ?? "");
      const sorted = [...keys].sort();
      assert.deepEqual(keys, dir === "asc" ? sorted : sorted.reverse(), `${dir}: ordered by template`);
    }

    // Daily aggregate: per-template so other suites' rows cannot land in it.
    const daily = await app.inject({
      method: "GET",
      url: `/api/admin-svc/settings/emails/daily?days=3&template=${tplA}`,
      headers: auth,
    });
    assert.equal(daily.statusCode, 200);
    const d = daily.json();
    assert.equal(d.days.length, 3);
    assert.equal(d.range.days, 3);
    const today = new Date(now).toISOString().slice(0, 10);
    const last = d.days[d.days.length - 1];
    assert.equal(last.day, today);
    assert.equal(last.total, 2);
    assert.equal(last.byStatus.sent, 1);
    assert.equal(last.failed, 1);
    assert.equal(d.days[0].total, 0, "zero-filled");
    assert.ok(d.sourceAsOf);
    capture("emails-daily.200", daily);

    const b = await app.inject({ method: "GET", url: `/api/admin-svc/settings/emails/daily?days=30&template=${tplB}`, headers: auth });
    assert.equal(b.json().days.reduce((n: number, x: any) => n + x.total, 0), 2, "full window, not a sample");
  } finally {
    await db.delete(emailOutbox).where(like(emailOutbox.toEmail, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});
