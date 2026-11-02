/**
 * RT-08 — internal seat-pool provisioning for authorized sales orders
 * (DB-backed). POST /api/billing/internal/seat-pools/:tenantId/provision:
 *   - refuses a caller without a service identity (a human bearer included);
 *   - creates the pool with total = seats and the quoted per-seat price;
 *   - replays for the same order without touching the pool again;
 *   - claims an empty pool, refuses one that already has capacity (409);
 *   - writes the billing.seats.pool_provisioned audit row with the pool.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const TOKEN = "test-internal-service-token";

async function bootstrap() {
  process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerSalesSeatPoolRoutes } = await import("../src/routes/sales-seat-pool.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSalesSeatPoolRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function seedTenant(db: any): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Sales Pool ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return tenant.id as string;
}

async function serviceHeaders() {
  const { internalServiceHeaders } = await import("@aivo/security");
  return internalServiceHeaders({ serviceName: "admin-svc", audience: "billing-svc" });
}

test("RT-08 seat-pool provision: service-only, idempotent per order, refuses existing capacity", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { seatPools, auditEvents, closeDb } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  try {
    const tenantId = await seedTenant(db);
    const orderId = crypto.randomUUID();
    const url = `/api/billing/internal/seat-pools/${tenantId}/provision`;
    const payload = { orderId, orderReference: "SO-TEST0001", seats: 250, perSeatCents: 1000, planId: "enterprise" };

    // No service identity → 401, and a human bearer is not one.
    const anon = await app.inject({ method: "POST", url, payload });
    assert.equal(anon.statusCode, 401);
    assert.equal(anon.json().code, "service_identity_required");
    const { signJWT } = await import("@aivo/security");
    const human = await signJWT({ sub: crypto.randomUUID(), role: "PLATFORM_ADMIN" } as any);
    const asHuman = await app.inject({ method: "POST", url, payload, headers: { authorization: `Bearer ${human}` } });
    assert.equal(asHuman.statusCode, 401);

    const headers = await serviceHeaders();
    const first = await app.inject({ method: "POST", url, payload, headers });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().provisioned, true);
    assert.equal(first.json().pool.total, 250);
    assert.equal(first.json().pool.per_seat_cents, 1000);

    // Same order again: replay, the pool is untouched.
    const again = await app.inject({ method: "POST", url, payload, headers });
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().provisioned, false);
    assert.equal(again.json().pool.total, 250);

    // A different order on a pool that already has capacity is refused.
    const other = await app.inject({ method: "POST", url, payload: { ...payload, orderId: crypto.randomUUID() }, headers });
    assert.equal(other.statusCode, 409);
    assert.equal(other.json().code, "seat_pool_already_provisioned");
    assert.equal(other.json().total, 250);

    const pools = await db.select().from(seatPools).where(eq(seatPools.tenantId, tenantId));
    assert.equal(pools.length, 1);
    assert.deepEqual((pools[0].metadata as any).salesOrders, [orderId]);

    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.tenantId, tenantId), eq(auditEvents.eventType, "billing.seats.pool_provisioned")));
    assert.equal(audits.length, 1, "one audit row for one provision");

    // An empty pool (e.g. created lazily before any capacity) is claimed.
    const emptyTenant = await seedTenant(db);
    await db.insert(seatPools).values({ tenantId: emptyTenant, planId: "enterprise", total: 0, allocated: 0, used: 0 });
    const claimed = await app.inject({
      method: "POST",
      url: `/api/billing/internal/seat-pools/${emptyTenant}/provision`,
      payload: { ...payload, orderId: crypto.randomUUID() },
      headers,
    });
    assert.equal(claimed.statusCode, 200, claimed.body);
    assert.equal(claimed.json().pool.total, 250);

    // Expansion: add seats once per order, however often it is retried.
    const expansionOrder = crypto.randomUUID();
    const add = { ...payload, orderId: expansionOrder, seats: 50, mode: "add" };
    const added = await app.inject({ method: "POST", url, payload: add, headers });
    assert.equal(added.statusCode, 200, added.body);
    assert.equal(added.json().pool.total, 300);
    const addedAgain = await app.inject({ method: "POST", url, payload: add, headers });
    assert.equal(addedAgain.json().provisioned, false);
    assert.equal(addedAgain.json().pool.total, 300, "an expansion is never added twice");

    // Renewal: set the new term's seats, never below what is allocated.
    await db.update(seatPools).set({ allocated: 120 }).where(eq(seatPools.tenantId, tenantId));
    const tooLow = await app.inject({ method: "POST", url, payload: { ...payload, orderId: crypto.randomUUID(), seats: 100, mode: "set" }, headers });
    assert.equal(tooLow.statusCode, 409);
    assert.equal(tooLow.json().code, "seat_pool_below_allocated");
    const renewal = { ...payload, orderId: crypto.randomUUID(), seats: 200, mode: "set" };
    const renewed = await app.inject({ method: "POST", url, payload: renewal, headers });
    assert.equal(renewed.statusCode, 200, renewed.body);
    assert.equal(renewed.json().pool.total, 200);
    assert.equal((await app.inject({ method: "POST", url, payload: renewal, headers })).json().pool.total, 200);

    // add/set need an existing pool; an unknown mode is a 400.
    const noPoolTenant = await seedTenant(db);
    const noPool = await app.inject({
      method: "POST",
      url: `/api/billing/internal/seat-pools/${noPoolTenant}/provision`,
      payload: { ...payload, orderId: crypto.randomUUID(), mode: "add" },
      headers,
    });
    assert.equal(noPool.statusCode, 409);
    assert.equal(noPool.json().code, "seat_pool_not_found");
    const badMode = await app.inject({ method: "POST", url, payload: { ...payload, mode: "double" }, headers });
    assert.equal(badMode.statusCode, 400);
    assert.equal(badMode.json().code, "invalid_mode");

    // Validation and unknown tenant.
    const bad = await app.inject({ method: "POST", url, payload: { ...payload, seats: 0 }, headers });
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().code, "invalid_seats");
    const missing = await app.inject({
      method: "POST",
      url: `/api/billing/internal/seat-pools/${crypto.randomUUID()}/provision`,
      payload,
      headers,
    });
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json().code, "tenant_not_found");
  } finally {
    await app.close();
    await closeDb(db);
  }
});
