/**
 * AdminDataGrid cursor envelopes (packet A3) — audit-log keyset paging,
 * support-ticket keyset paging (+ back-compat `tickets` key), and the
 * identity-svc offset→cursor translation for learners/tenants.
 *
 * Pure tests (cursor codec, envelope translation, tab mapping) always run;
 * the route tests are DB-backed and skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

// ── Pure helpers (always run) ───────────────────────────────────────────────

test("cursor codec: roundtrip, opaque garbage decodes to null", async () => {
  const { encodeCursor, decodeCursor } = await import("../src/routes/audit.js");
  const cur = encodeCursor({ seq: 42, dir: "next" });
  assert.equal(typeof cur, "string");
  assert.deepEqual(decodeCursor(cur), { seq: 42, dir: "next" });
  assert.equal(decodeCursor("not-base64-json"), null);
  assert.equal(decodeCursor(""), null);
  assert.equal(decodeCursor(undefined), null);
  assert.equal(decodeCursor(Buffer.from("[1,2]").toString("base64url")), null);
});

test("identityPageToEnvelope: offset page → cursor envelope, honest totals", async () => {
  const { identityPageToEnvelope } = await import("../src/routes/platform.js");
  const { decodeCursor } = await import("../src/routes/audit.js");

  const rows = Array.from({ length: 50 }, (_, i) => ({ id: `l${i}` }));
  const env = identityPageToEnvelope({ learners: rows, total: 120, page: 2, pageSize: 50 }, "learners", 2, 50) as any;
  assert.equal(env.rows.length, 50);
  assert.equal(env.learners, env.rows, "pre-envelope key preserved");
  assert.equal(env.total, 120);
  assert.equal(env.offset, 51);
  assert.deepEqual(decodeCursor(env.nextCursor), { page: 3 });
  assert.deepEqual(decodeCursor(env.prevCursor), { page: 1 });
  assert.deepEqual(env.hiddenColumns, []);
  assert.deepEqual(env.missingSources, []);
  assert.ok(!Number.isNaN(Date.parse(env.asOf)), "asOf is a timestamp");

  // Last page: no next cursor; first page: no prev.
  const last = identityPageToEnvelope({ learners: rows.slice(0, 20), total: 120, page: 3, pageSize: 50 }, "learners", 3, 50) as any;
  assert.equal(last.nextCursor, null);
  const first = identityPageToEnvelope({ tenants: [], total: 0, page: 1, pageSize: 50 }, "tenants", 1, 50) as any;
  assert.equal(first.prevCursor, null);
  assert.equal(first.nextCursor, null);

  // Upstream without a total stays null — never a fabricated count.
  const noTotal = identityPageToEnvelope({ tenants: rows }, "tenants", 1, 50) as any;
  assert.equal(noTotal.total, null);
  assert.ok(noTotal.nextCursor, "full page without total assumes more may follow");
});

test("support tab keys map to canonical statuses", async () => {
  const { tabToStatus } = await import("../src/routes/support.js");
  assert.equal(tabToStatus("Open"), "open");
  assert.equal(tabToStatus("In progress"), "in_progress");
  assert.equal(tabToStatus("Escalated"), "escalated");
  assert.equal(tabToStatus("Resolved"), "resolved");
  assert.equal(tabToStatus("All the things"), null);
  assert.equal(tabToStatus(""), null);
  assert.equal(tabToStatus(undefined), null);
});

// ── DB-backed route tests ───────────────────────────────────────────────────

async function bootstrapAudit() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerAuditRoutes } = await import("../src/routes/audit.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerAuditRoutes(app, db);
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000ae",
    role: "PLATFORM_ADMIN",
    email: "audit-envelope@aivo.dev",
  } as any);
  return { app, db, auth: { Authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("audit-log: cursor envelope pages forward and back by seq keyset", { skip: SKIP }, async () => {
  const { app, db, auth } = await bootstrapAudit();
  const { adminAuditLog, appendAudit } = await import("@aivo/db");
  const crypto = await import("node:crypto");
  const marker = `GRIDTEST_${Date.now()}`;
  try {
    for (let i = 0; i < 3; i += 1) {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: `${marker}_${i}`,
        actorId: crypto.randomUUID(),
        actorEmail: "grid@aivo.dev",
        actorRole: "PLATFORM_ADMIN",
        onBehalfOfId: null,
        resourceType: "grid_test",
        resourceId: `r${i}`,
        details: {},
        ipAddress: null,
        userAgent: null,
        tenantId: null,
      });
    }

    const page1 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log?q=${marker}&size=2`,
      headers: auth,
    });
    assert.equal(page1.statusCode, 200, page1.body);
    const b1 = page1.json() as any;
    assert.equal(b1.rows.length, 2);
    assert.equal(b1.total, 3);
    assert.equal(b1.offset, 1);
    assert.equal(b1.prevCursor, null);
    assert.ok(b1.nextCursor);
    assert.deepEqual(b1.hiddenColumns, []);
    assert.deepEqual(b1.missingSources, []);
    assert.ok(!Number.isNaN(Date.parse(b1.asOf)));
    // Newest first.
    assert.equal(b1.rows[0].action, `${marker}_2`);
    assert.equal(b1.rows[1].action, `${marker}_1`);

    const page2 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log?q=${marker}&size=2&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: auth,
    });
    const b2 = page2.json() as any;
    assert.equal(b2.rows.length, 1);
    assert.equal(b2.rows[0].action, `${marker}_0`);
    assert.equal(b2.offset, 3);
    assert.equal(b2.nextCursor, null, "last page");
    assert.ok(b2.prevCursor);

    const back = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log?q=${marker}&size=2&cursor=${encodeURIComponent(b2.prevCursor)}`,
      headers: auth,
    });
    const b3 = back.json() as any;
    assert.equal(b3.offset, 1);
    assert.deepEqual(
      b3.rows.map((r: any) => r.action),
      [`${marker}_2`, `${marker}_1`],
      "prev returns the prior page in display order",
    );
  } finally {
    await teardown(app, db);
  }
});

test("audit-log: sort=createdAt:asc flips display order, keyset still pages", { skip: SKIP }, async () => {
  const { app, db, auth } = await bootstrapAudit();
  const { adminAuditLog, appendAudit } = await import("@aivo/db");
  const crypto = await import("node:crypto");
  const marker = `GRIDASC_${Date.now()}`;
  try {
    for (let i = 0; i < 3; i += 1) {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: `${marker}_${i}`,
        actorId: crypto.randomUUID(),
        actorEmail: "grid@aivo.dev",
        actorRole: "PLATFORM_ADMIN",
        onBehalfOfId: null,
        resourceType: "grid_test",
        resourceId: `r${i}`,
        details: {},
        ipAddress: null,
        userAgent: null,
        tenantId: null,
      });
    }
    const page1 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log?q=${marker}&size=2&sort=createdAt:asc`,
      headers: auth,
    });
    const b1 = page1.json() as any;
    assert.deepEqual(b1.rows.map((r: any) => r.action), [`${marker}_0`, `${marker}_1`]);
    const page2 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log?q=${marker}&size=2&sort=createdAt:asc&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: auth,
    });
    const b2 = page2.json() as any;
    assert.deepEqual(b2.rows.map((r: any) => r.action), [`${marker}_2`]);
  } finally {
    await teardown(app, db);
  }
});

async function bootstrapSupport() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSupportRoutes } = await import("../src/routes/support.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSupportRoutes(app, db);
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000af",
    role: "PLATFORM_ADMIN",
    email: "support-envelope@aivo.dev",
  } as any);
  return { app, db, auth: { Authorization: `Bearer ${token}` } };
}

test("support tickets: envelope + back-compat tickets key, q search, tab filter, keyset paging", { skip: SKIP }, async () => {
  const { app, db, auth } = await bootstrapSupport();
  const marker = `Grid case ${Date.now()}`;
  try {
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin-svc/support/tickets",
        headers: auth,
        payload: { subject: `${marker} #${i}` },
      });
      assert.equal(res.statusCode, 201, res.body);
      ids.push(res.json().ticket.id);
    }

    const page1 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets?q=${encodeURIComponent(marker)}&size=2`,
      headers: auth,
    });
    assert.equal(page1.statusCode, 200, page1.body);
    const b1 = page1.json() as any;
    assert.equal(b1.rows.length, 2);
    assert.deepEqual(b1.tickets, b1.rows, "tickets key kept for pre-envelope readers");
    assert.equal(b1.total, 3);
    assert.equal(b1.offset, 1);
    assert.equal(b1.prevCursor, null);
    assert.ok(b1.nextCursor);
    assert.ok(!Number.isNaN(Date.parse(b1.asOf)));

    const page2 = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets?q=${encodeURIComponent(marker)}&size=2&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: auth,
    });
    const b2 = page2.json() as any;
    assert.equal(b2.rows.length, 1);
    assert.equal(b2.offset, 3);
    assert.equal(b2.nextCursor, null);
    assert.ok(b2.prevCursor);
    const seen = new Set([...b1.rows, ...b2.rows].map((r: any) => r.id));
    assert.deepEqual([...seen].sort(), [...ids].sort(), "pages tile the filtered set exactly");

    // Tab filter is a named server filter (display label → status).
    const resolvedTab = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets?q=${encodeURIComponent(marker)}&tab=${encodeURIComponent("In progress")}`,
      headers: auth,
    });
    assert.equal((resolvedTab.json() as any).total, 0, "no in-progress cases yet");
    const openTab = await app.inject({
      method: "GET",
      url: `/api/admin-svc/support/tickets?q=${encodeURIComponent(marker)}&tab=Open`,
      headers: auth,
    });
    assert.equal((openTab.json() as any).total, 3);
  } finally {
    await teardown(app, db);
  }
});

test("keysetEnvelope: cursor structure, offset arithmetic, sort-signature voiding", async () => {
  const { keysetEnvelope } = await import("../src/routes/platform.js");
  const { decodeCursor } = await import("../src/routes/audit.js");

  // Fluent-chain fake: row query (has .limit) returns the dataset slice the
  // comparator WOULD produce for a forward scan; count query returns total.
  // Comparator semantics belong to drizzle — this pins the hand-rolled parts:
  // cursor contents, page-start offsets, prev/next minting, signature checks.
  const data = Array.from({ length: 7 }, (_, i) => ({
    id: `id-${i}`, name: `Name ${i}`, createdAt: new Date(2026, 0, i + 1),
  }));
  let sliceStart = 0;
  const makeDb = () => ({
    select(projection?: unknown) {
      const isCount = projection && Object.keys(projection as object).includes("n");
      const chain: any = {
        from: () => chain,
        where: () => chain,
        orderBy: () => chain,
        limit: (n: number) => Promise.resolve(data.slice(sliceStart, sliceStart + n)),
        then: (resolve: (v: unknown) => void) =>
          resolve(isCount ? [{ n: data.length }] : data.slice(sliceStart)),
      };
      return chain;
    },
  });
  const spec = {
    sortable: { name: { fake: "name" }, created: { fake: "createdAt" } },
    idColumn: { fake: "id" },
    searchColumn: { fake: "name" },
  };

  // Page 1: no cursor → offset 1, next cursor carries the boundary + offset 4.
  const p1 = (await keysetEnvelope(makeDb(), {}, undefined, spec as any, { size: "3" })) as any;
  assert.equal(p1.offset, 1);
  assert.equal(p1.total, 7);
  assert.equal(p1.prevCursor, null);
  assert.equal(p1.rows.length, 3);
  const c1 = decodeCursor(p1.nextCursor) as any;
  assert.deepEqual(
    { v: c1.v, id: c1.id, d: c1.d, o: c1.o, s: c1.s },
    { v: "Name 2", id: "id-2", d: "n", o: 4, s: "name:asc" },
  );

  // Page 2 via the minted cursor: offset advances; prev cursor points back.
  sliceStart = 3;
  const p2 = (await keysetEnvelope(makeDb(), {}, undefined, spec as any, {
    size: "3", cursor: p1.nextCursor,
  })) as any;
  assert.equal(p2.offset, 4);
  const prev = decodeCursor(p2.prevCursor) as any;
  assert.equal(prev.d, "p");
  assert.equal(prev.o, 1);

  // A cursor minted under one sort is VOID under another (falls back to page 1).
  sliceStart = 0;
  const resorted = (await keysetEnvelope(makeDb(), {}, undefined, spec as any, {
    size: "3", cursor: p1.nextCursor, sort: "created:desc",
  })) as any;
  assert.equal(resorted.offset, 1);
  assert.equal(resorted.prevCursor, null);
});
