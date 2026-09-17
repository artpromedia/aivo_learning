/**
 * /api/admin-svc/integrations — the canonical fleet read (CC-01, fixes R10).
 *
 * The old projection read only enterprise_sis_connections, guessed statuses
 * by substring, collapsed counts to one per vendor, and swallowed DB errors
 * into an empty (healthy-looking) list. These cases pin the replacement:
 *
 *   - true counts: 12 connections show 12, with per-status breakdown;
 *   - exact enum mapping: authorized/pending are NOT connected, and an
 *     unmappable status is "unknown" (unhealthy), never guessed;
 *   - the roll-up never reads connected while any row is disconnected
 *     (degraded), and "last successful sync" comes from completed/partial
 *     sync logs only;
 *   - a DB outage is a typed 503 — never an empty healthy fleet.
 *
 * Real-schema case skipped without DATABASE_URL (mirrors sibling suites).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP_DB = !process.env.DATABASE_URL;

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify();
  registerPlatformRoutes(app, db);
  await app.ready();
  const token = await signJWT({
    sub: "platform-admin-test",
    role: "PLATFORM_ADMIN",
    email: "platform-admin@aivo.dev",
  } as any);
  return { app, auth: `Bearer ${token}` };
}

test("a DB outage is a typed 503 — never an empty healthy fleet", async () => {
  const explodingDb = {
    select() {
      throw new Error("connection refused");
    },
  };
  const { app, auth } = await bootstrap(explodingDb);
  const res = await app.inject({ method: "GET", url: "/api/admin-svc/integrations", headers: { authorization: auth } });
  await app.close();
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().error, "fleet_unavailable");
});

test("real schema: exact counts, honest roll-ups, last SUCCESSFUL sync", { skip: SKIP_DB }, async () => {
  const dbmod = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const db = dbmod.createDb(process.env.DATABASE_URL!);
  const { tenants, integrationConnections, integrationSyncLogs, enterpriseSisConnections } = dbmod as any;

  const RUN = randomUUID().slice(0, 8);
  const [tenant] = await db.insert(tenants).values({ name: `Fleet ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const connectionIds: string[] = [];
  async function conn(connectorId: string, status: string) {
    const [row] = await db
      .insert(integrationConnections)
      .values({
        tenantId: tenant.id,
        connectorId,
        connectorName: connectorId,
        connectorType: "lms",
        status,
        config: {},
        credentials: {},
      })
      .returning();
    connectionIds.push(row.id);
    return row.id;
  }

  // Unique per-run connector ids: the endpoint is a GLOBAL read over a
  // shared test database, so exact-count assertions need their own provider.
  const GC = `gc-fleet-${RUN}`;
  const CANVAS = `canvas-fleet-${RUN}`;
  // 12 connections: 9 active, 2 disconnected, 1 error.
  for (let i = 0; i < 9; i++) await conn(GC, "active");
  await conn(GC, "disconnected");
  await conn(GC, "disconnected");
  const errored = await conn(GC, "error");
  // One connection that is merely authorized — NOT connected.
  await conn(CANVAS, "authorized");

  // Sync logs: a completed success and a later FAILED run — last successful
  // sync must be the completed one, not the newer failure.
  const successAt = new Date(Date.now() - 2 * 3600_000);
  await db.insert(integrationSyncLogs).values({
    connectionId: connectionIds[0],
    syncType: "instructional_delta",
    status: "completed",
    startedAt: new Date(successAt.getTime() - 60_000),
    completedAt: successAt,
  });
  await db.insert(integrationSyncLogs).values({
    connectionId: connectionIds[0],
    syncType: "instructional_delta",
    status: "failed",
    startedAt: new Date(),
    completedAt: new Date(),
  });
  void errored;

  // A SIS row with an unmappable status → unknown, never guessed healthy.
  const [sis] = await db
    .insert(enterpriseSisConnections)
    .values({ districtId: tenant.id, vendor: `mystery-${RUN}`, status: "reconfiguring" })
    .returning();

  const { app, auth } = await bootstrap(db);
  const res = await app.inject({ method: "GET", url: "/api/admin-svc/integrations", headers: { authorization: auth } });
  assert.equal(res.statusCode, 200);
  const { integrations } = res.json();

  const gc = integrations.find((r: any) => r.providerId === GC);
  assert.ok(gc, "synthetic provider row present");
  // TRUE counts: 12 connections show 12 (not 1-per-vendor).
  assert.equal(gc.connections, 12);
  assert.deepEqual(gc.statusCounts, { connected: 9, disconnected: 2, error: 1 });
  // Any error dominates the roll-up; disconnected never reads connected.
  assert.equal(gc.health, "error");
  // Last SUCCESSFUL sync = the completed run, not the newer failed one.
  assert.equal(new Date(gc.lastSuccessfulSync).getTime(), successAt.getTime());

  const canvas = integrations.find((r: any) => r.providerId === CANVAS);
  assert.equal(canvas.health, "disconnected"); // authorized ≠ connected
  assert.equal(canvas.status, "disconnected");

  const mystery = integrations.find((r: any) => r.providerId === `mystery-${RUN}`);
  assert.equal(mystery.health, "unknown"); // unmappable is unhealthy, never guessed

  await app.close();
  await db.delete(integrationSyncLogs).where(inArray(integrationSyncLogs.connectionId, connectionIds));
  await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenant.id));
  await db.delete(enterpriseSisConnections).where(eq(enterpriseSisConnections.id, sis.id));
  await db.delete(tenants).where(eq(tenants.id, tenant.id));
  await dbmod.closeDb(db);
});
