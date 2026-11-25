/**
 * §16 — seat-enforcement console (DB-backed).
 *
 * GET /api/admin-svc/seats reports live per-tenant utilization (used = learner
 * count, the metric identity-svc enforces against). PATCH .../seat-limit adjusts
 * the cap behind tenant:write + a fresh step-up, audited. Skipped without
 * DATABASE_URL.
 */
import { after, test } from "node:test";
import assert from "node:assert";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

// T3: this run's tenants, by id → name. Reads find a fixture by its unique
// name (the route's server-side q filter) rather than hoping it lands on the
// first 1000-row page, and after() deletes every learner, user and tenant the
// run created. The seat-limit PATCH tenant is the one exception: its
// tenant.seat_limit_changed rows in the append-only admin_audit_log reference
// it, so that tenant row stays (its learners and users are still deleted).
// Fixtures seeded inside inOwnedSnapshot (below) roll back with it; their ids
// are recorded too, and their cleanup is a no-op.
const RUN = randomUUID();
let seq = 0;
const created = new Map<string, string>();

after(async () => {
  if (SKIP || created.size === 0) return;
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const ids = [...created.keys()];
    await db.execute(sql`DELETE FROM learners WHERE tenant_id IN ${ids}`);
    await db.execute(sql`DELETE FROM users WHERE tenant_id IN ${ids}`);
    await db.execute(sql`
      DELETE FROM tenants t WHERE t.id IN ${ids}
        AND NOT EXISTS (SELECT 1 FROM admin_audit_log a WHERE a.tenant_id = t.id)`);
  } finally {
    await closeDb(db);
  }
});

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  // Round 9: seat-limit step-up is verified via identity-svc verify-internal.
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify();
  registerPlatformRoutes(app, db);
  await app.ready();
  const admin = await signJWT({ sub: "00000000-0000-0000-0000-0000000000a1", role: "PLATFORM_ADMIN", email: "admin@aivo.dev" } as any);
  const stepUp = await signJWT({ sub: "00000000-0000-0000-0000-0000000000a1", purpose: "step-up", token_use: "step_up", scope: "config:update" } as any);
  return { app, admin: `Bearer ${admin}`, stepUp };
}

async function seedTenant(db: any, seatLimit: number | null): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const name = `0000-seat-${RUN}-${++seq}`;
  const [t] = await db
    .insert(tenants)
    .values({ name, type: "B2B_DISTRICT", seatLimit } as any)
    .returning();
  created.set(t.id as string, name);
  return t.id as string;
}

async function addLearner(db: any, tenantId: string): Promise<void> {
  const { users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [parent] = await db.insert(users).values({ tenantId, name: "P", role: "PARENT", email: `p-${stamp}@t.local` } as any).returning();
  const [lu] = await db.insert(users).values({ tenantId, name: "L", role: "LEARNER", email: `l-${stamp}@t.local` } as any).returning();
  await db.insert(learners).values({ tenantId, userId: lu.id, parentId: parent.id, name: "Learner" } as any);
}

// Whole-population figures (totals, the keyset walk) are measured inside ONE
// REPEATABLE READ transaction the test owns and then rolls back. The route
// runs against that transaction, so every read sees the same snapshot plus
// only this test's own inserts: other suites creating or deleting tenants in
// the shared database while this file runs cannot move the population
// between two reads. (A global before/after delta read under READ COMMITTED
// counted their tenants as this test's.)
class RollbackOwnedSnapshot extends Error {}
async function inOwnedSnapshot<T>(db: any, fn: (tx: any) => Promise<T>): Promise<T> {
  let out!: T;
  try {
    await db.transaction(
      async (tx: any) => {
        out = await fn(tx);
        throw new RollbackOwnedSnapshot();
      },
      { isolationLevel: "repeatable read" },
    );
  } catch (e) {
    if (!(e instanceof RollbackOwnedSnapshot)) throw e;
  }
  return out;
}

async function seatsFor(app: any, auth: string, tenantId: string) {
  const name = created.get(tenantId)!;
  const res = await app.inject({ method: "GET", url: `/api/admin-svc/seats?q=${encodeURIComponent(name)}`, headers: { authorization: auth } });
  assert.equal(res.statusCode, 200, res.body);
  return res.json().seats.find((s: any) => s.tenantId === tenantId);
}

test("seats report live utilization + status thresholds", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  try {
    const tenantId = await seedTenant(db, 2);
    await addLearner(db, tenantId);

    let row = await seatsFor(app, admin, tenantId);
    assert.equal(row.seatLimit, 2);
    assert.equal(row.used, 1);
    assert.equal(row.status, "ok");

    await addLearner(db, tenantId); // used = 2, cap 2 → at/near capacity
    row = await seatsFor(app, admin, tenantId);
    assert.equal(row.used, 2);
    assert.equal(row.status, "warn");

    await addLearner(db, tenantId); // used = 3 > cap 2 → over
    row = await seatsFor(app, admin, tenantId);
    assert.equal(row.used, 3);
    assert.equal(row.status, "over");
    assert.equal(row.utilizationPct, 150);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("seat-limit PATCH needs step-up, then adjusts the cap + audits", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin, stepUp } = await bootstrap(db);
  try {
    const tenantId = await seedTenant(db, 2);

    // Without a step-up token → 401 step_up_required.
    const noStep = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${tenantId}/seat-limit`,
      headers: { authorization: admin },
      payload: { seatLimit: 50 },
    });
    assert.equal(noStep.statusCode, 401);
    assert.equal(noStep.json().error, "step_up_required");

    // With a valid step-up token → applied.
    const ok = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${tenantId}/seat-limit`,
      headers: { authorization: admin, "x-step-up-token": stepUp },
      payload: { seatLimit: 50 },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().seatLimit, 50);

    const rows: any = await db.execute(sql`SELECT seat_limit FROM tenants WHERE id = ${tenantId}`);
    assert.equal(Number((Array.isArray(rows) ? rows : rows.rows)[0].seat_limit), 50);

    const audit: any = await db.execute(
      sql`SELECT details FROM admin_audit_log WHERE action = 'tenant.seat_limit_changed' AND resource_id = ${tenantId}`,
    );
    assert.ok((Array.isArray(audit) ? audit : audit.rows).length >= 1);

    // null clears the cap (unlimited).
    const unlimited = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${tenantId}/seat-limit`,
      headers: { authorization: admin, "x-step-up-token": stepUp },
      payload: { seatLimit: null },
    });
    assert.equal(unlimited.statusCode, 200);
    const rows2: any = await db.execute(sql`SELECT seat_limit FROM tenants WHERE id = ${tenantId}`);
    assert.equal((Array.isArray(rows2) ? rows2 : rows2.rows)[0].seat_limit, null);

    // invalid value → 400.
    const bad = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${tenantId}/seat-limit`,
      headers: { authorization: admin, "x-step-up-token": stepUp },
      payload: { seatLimit: -5 },
    });
    assert.equal(bad.statusCode, 400);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("seat totals are whole-population and use matched finite-cap utilization (PD-A09)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await inOwnedSnapshot(db, async (tx) => {
      const { app, admin } = await bootstrap(tx);
      try {
        const read = async (qs = "") => {
          const res = await app.inject({ method: "GET", url: `/api/admin-svc/seats${qs}`, headers: { authorization: admin } });
          assert.equal(res.statusCode, 200, res.body);
          return res.json();
        };
        const before = await read();
        const capped = await seedTenant(tx, 100);
        const uncapped = await seedTenant(tx, null);
        for (let i = 0; i < 2; i++) await addLearner(tx, capped);
        for (let i = 0; i < 3; i++) await addLearner(tx, uncapped);
        const after = await read();

        // Same snapshot both times: the delta is exactly this test's rows.
        assert.equal(after.totals.tenants - before.totals.tenants, 2);
        assert.equal(after.totals.capped.capacity - before.totals.capped.capacity, 100);
        assert.equal(after.totals.capped.used - before.totals.capped.used, 2);
        assert.equal(after.totals.uncapped.used - before.totals.uncapped.used, 3);
        assert.equal(after.totals.usedAll - before.totals.usedAll, 5);
        // Uncapped usage never enters the utilization numerator.
        const expected = after.totals.capped.capacity > 0
          ? Math.round((after.totals.capped.used / after.totals.capped.capacity) * 100)
          : null;
        assert.equal(after.totals.utilizationPct, expected);
        assert.equal(after.page.total, after.totals.tenants);
        assert.equal(after.page.truncated, after.seats.length < after.totals.tenants);

        // Not page-limited: a one-row page reports the same whole-population totals.
        const onePage = await read("?size=1");
        assert.equal(onePage.seats.length, 1);
        assert.equal(onePage.page.truncated, after.totals.tenants > 1);
        assert.deepEqual(onePage.totals, after.totals);
      } finally {
        await app.close();
      }
    });
  } finally {
    await closeDb(db);
  }
});

test("seats list pages every tenant by keyset cursor; tab and q filter server-side", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    // The walk must reach exactly `totals.tenants`: frozen in the owned snapshot
    // so a tenant another suite inserts behind the cursor (or deletes ahead of
    // it) mid-walk cannot make the counts disagree.
    await inOwnedSnapshot(db, async (tx) => {
      const { app, admin } = await bootstrap(tx);
      try {
        const get = async (qs: string) => {
          const res = await app.inject({ method: "GET", url: `/api/admin-svc/seats${qs}`, headers: { authorization: admin } });
          return res;
        };
        const over = await seedTenant(tx, 1);
        for (let i = 0; i < 2; i++) await addLearner(tx, over);
        await seedTenant(tx, 50);
        await seedTenant(tx, null);

        const seen = new Set<string>();
        let cursor: string | null = null;
        let pages = 0;
        let total = -1;
        do {
          const res = await get(`?size=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
          assert.equal(res.statusCode, 200, res.body);
          const body = res.json();
          assert.ok(body.rows.length <= 2);
          assert.deepEqual(body.rows, body.seats);
          for (const r of body.rows) {
            assert.ok(!seen.has(r.tenantId), "keyset pages never repeat a tenant");
            seen.add(r.tenantId);
          }
          assert.equal(body.page.truncated, body.nextCursor !== null);
          total = body.totals.tenants;
          cursor = body.nextCursor;
          pages += 1;
        } while (cursor && pages < 10_000);
        assert.equal(seen.size, total, "following nextCursor reaches the whole population");

        const p1 = (await get("?size=2")).json();
        assert.equal(p1.offset, 1);
        assert.equal(p1.prevCursor, null);
        const p2 = (await get(`?size=2&cursor=${encodeURIComponent(p1.nextCursor)}`)).json();
        assert.equal(p2.offset, 3);
        const back = (await get(`?size=2&cursor=${encodeURIComponent(p2.prevCursor)}`)).json();
        assert.equal(back.offset, 1);
        assert.deepEqual(back.rows.map((r: any) => r.tenantId), p1.rows.map((r: any) => r.tenantId));

        const overTab = (await get(`?tab=${encodeURIComponent("Over capacity")}&size=1000`)).json();
        assert.ok(overTab.rows.every((r: any) => r.status === "over"));
        assert.ok(overTab.rows.some((r: any) => r.tenantId === over));
        assert.equal(overTab.total, overTab.totals.overCap);

        const { tenants } = await import("@aivo/db");
        const { eq } = await import("drizzle-orm");
        const [row] = await tx.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, over));
        const byName = (await get(`?q=${encodeURIComponent(row.name)}`)).json();
        assert.deepEqual(byName.rows.map((r: any) => r.tenantId), [over]);

        assert.equal((await get("?size=0")).statusCode, 422);
        assert.equal((await get("?size=1001")).statusCode, 422);
        assert.equal((await get("?tab=Bogus")).statusCode, 422);
        assert.equal((await get("?cursor=not-a-cursor")).statusCode, 422);
      } finally {
        await app.close();
      }
    });
  } finally {
    await closeDb(db);
  }
});

test("billing accounts include seat-pool tenants billed without a subscription row", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  const poolOnly = await seedTenant(db, null);
  const realFetch = globalThis.fetch;
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN ??= "unit-test-token";
  globalThis.fetch = (async (input: any, init?: any) => {
    if (String(input).includes("/api/internal/reports/billing-accounts")) {
      const accounts = [{ tenantId: poolOnly, mrrCents: 3000, currency: "USD", interval: "month", seats: 3, basis: "seat_pool" }];
      return new Response(JSON.stringify({ accounts }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/billing/accounts", headers: { authorization: admin } });
    assert.equal(res.statusCode, 200, res.body);
    const row = res.json().accounts.find((a: any) => a.tenantId === poolOnly);
    assert.ok(row, "pool-only tenant is listed");
    assert.equal(row.mrr, 30);
    assert.equal(row.seats, 3);
    assert.equal(row.mrrBasis, "seat_pool");
    assert.equal(typeof row.tenantName, "string");
  } finally {
    globalThis.fetch = realFetch;
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    await app.close();
    await closeDb(db);
  }
});
