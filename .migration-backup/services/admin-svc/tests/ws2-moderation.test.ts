/**
 * Addendum C6 (WS2) — moderation list.
 *
 *  - keyset cursor pages (createdAt and flagConfidence sorts) are disjoint
 *    and exhaustive; `q` searches reason/content/type/tutor/model;
 *  - `totals` are global (whole log, every status) and do not move with the
 *    page or the filters; `total` counts the filter;
 *  - legacy page/perPage still works;
 *  - typed 403 (capability_required), 422 on bad sort/status/cursor/limit,
 *    503 when the store is down.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const OPERATOR = { sub: "c6b10000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-mod@aivo.dev" };

async function buildApp(db: unknown) {
  const { registerModerationRoutes } = await import("../src/routes/moderation.js");
  const app = Fastify({ logger: false });
  registerModerationRoutes(app, db);
  await app.ready();
  return app;
}

test("moderation: typed 403, 422s and fail-closed 503", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/moderation",
      headers: await bearer({ sub: OPERATOR.sub, role: "FINANCE" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("moderation.403", denied);

    const auth = await bearer(OPERATOR);
    for (const [qs, code] of [
      ["sort=random", "invalid_sort"],
      ["status=MAYBE", "invalid_status"],
      ["cursor=garbage", "invalid_cursor"],
      ["limit=0", "invalid_limit"],
      ["limit=201", "invalid_limit"],
      ["tenantId=x", "invalid_tenant_id"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: `/api/admin-svc/moderation?${qs}`, headers: auth });
      assert.equal(res.statusCode, 422, qs);
      assert.equal(res.json().code, code, qs);
    }
    const down = await app.inject({ method: "GET", url: "/api/admin-svc/moderation", headers: auth });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("moderation.503", down);
  } finally {
    await app.close();
  }
});

test("moderation: cursor + q + sort, global totals independent of page", { skip: !url }, async () => {
  const { createDb, closeDb, contentModerationLog } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2mod${Date.now()}`;
  try {
    const base = Date.now() - 3_600_000;
    const statuses = ["PENDING", "PENDING", "APPROVED", "REJECTED", "ESCALATED", "PENDING", "LOW_CONFIDENCE"];
    await db.insert(contentModerationLog).values(
      statuses.map((status, i) => ({
        contentType: "tutor_reply",
        content: `content ${i}`,
        flagReason: `${marker}-${i % 2 === 0 ? "pii" : "tone"}`,
        // Two rows share a confidence and a millisecond: the keyset must
        // still order them totally.
        flagConfidence: i < 2 ? "0.500" : String((0.1 * (i + 1)).toFixed(3)),
        tutorSku: "ws2-tutor",
        status,
        createdAt: new Date(base + (i < 2 ? 0 : i) * 1000),
      })) as never,
    );

    const auth = await bearer(OPERATOR);
    const get = (qs: string) =>
      app.inject({ method: "GET", url: `/api/admin-svc/moderation?q=${marker}&${qs}`, headers: auth });

    const before = await app.inject({ method: "GET", url: "/api/admin-svc/moderation?limit=1", headers: auth });
    const globalTotals = before.json().totals;
    assert.equal(globalTotals.scope, "global");
    assert.ok(globalTotals.all >= 7);

    for (const sort of ["createdAt:desc", "createdAt:asc", "flagConfidence:desc", "flagConfidence:asc"]) {
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const res = await get(`sort=${sort}&limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
        assert.equal(res.statusCode, 200, sort);
        const b = res.json();
        assert.equal(b.total, 7, "total counts the filter, not the page");
        assert.deepEqual(b.totals, globalTotals, "global totals do not move with page or filter");
        seen.push(...b.items.map((r: any) => r.id));
        if (pages === 0 && sort === "flagConfidence:desc") capture("moderation.200", res);
        cursor = b.nextCursor;
        pages += 1;
      } while (cursor && pages < 10);
      assert.equal(pages, 3, sort);
      assert.equal(seen.length, 7, `${sort}: exhaustive`);
      assert.equal(new Set(seen).size, 7, `${sort}: disjoint`);
      if (sort === "flagConfidence:desc") {
        const res = await get("sort=flagConfidence:desc&limit=7");
        const conf = res.json().items.map((r: any) => Number(r.flagConfidence));
        assert.deepEqual(conf, [...conf].sort((a, b) => b - a), "ordered by confidence");
      }
    }

    // q narrows (reason contains "-tone"), status filter narrows further.
    const tone = await app.inject({ method: "GET", url: `/api/admin-svc/moderation?q=${marker}-tone&limit=50`, headers: auth });
    assert.equal(tone.json().total, 3);
    const pendingPii = await app.inject({
      method: "GET",
      url: `/api/admin-svc/moderation?q=${marker}-pii&status=PENDING&limit=50`,
      headers: auth,
    });
    assert.equal(pendingPii.json().total, 1);

    // A cursor minted for one sort is refused under another.
    const first = await get("sort=createdAt:desc&limit=2");
    const wrongSort = await get(`sort=flagConfidence:desc&cursor=${encodeURIComponent(first.json().nextCursor)}`);
    assert.equal(wrongSort.statusCode, 422);

    // Legacy offset mode keeps working (and also exposes nextCursor).
    const legacy = await get("page=2&perPage=3");
    assert.equal(legacy.statusCode, 200);
    assert.equal(legacy.json().page, 2);
    assert.equal(legacy.json().perPage, 3);
    assert.equal(legacy.json().items.length, 3);
    assert.equal(legacy.json().total, 7);
  } finally {
    await db.delete(contentModerationLog).where(like(contentModerationLog.flagReason, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});
