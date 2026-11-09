/**
 * RT-08 — POST /api/admin/internal/sales/tenants (DB-backed):
 *   - service identity required, and only admin-svc may call it;
 *   - creates a B2B tenant with the district.created audit and a hashed
 *     first-admin invite (the comms send fails here: the invite is still
 *     persisted and reported as delivery "failed");
 *   - idempotent on the order id: a replay returns the same tenant and
 *     never creates a second tenant or invite;
 *   - a first-admin email that already has an account is a typed 409 and
 *     writes nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

test("RT-08 sales tenant creation: service-only, idempotent per order, typed conflicts", { skip: SKIP }, async () => {
  process.env.INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "rt08-identity-token";
  process.env.COMMS_SVC_URL = "http://127.0.0.1:9";
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, districtAdminInvites, adminAuditLog, users } = await import("@aivo/db");
  const { internalServiceHeaders } = await import("@aivo/security");
  const { and, eq, sql } = await import("drizzle-orm");
  const { registerInternalSalesTenantRoutes } = await import("../src/routes/internal-sales-tenants.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerInternalSalesTenantRoutes(app, db);
  await app.ready();
  try {
    const url = "/api/admin/internal/sales/tenants";
    // The requesting operator is a real user (the invite's invited_by FKs users).
    const [operator] = await db
      .insert(users)
      .values({ email: `rt08-op-${Date.now()}@aivo.dev`, name: "Sam Seller", role: "SALES" } as any)
      .returning();
    const orderId = crypto.randomUUID();
    const payload = {
      orderId,
      orderReference: "SO-TEST00001",
      name: `Lakeside Unified ${Date.now()}`,
      type: "B2B_DISTRICT",
      firstAdmin: { name: "Lee Admin", email: `lee-${Date.now()}@lakeside.example` },
      requestedBy: { sub: operator.id, email: operator.email, role: "SALES" },
    };

    const anon = await app.inject({ method: "POST", url, payload });
    assert.equal(anon.statusCode, 401);
    const wrongCaller = await app.inject({
      method: "POST",
      url,
      payload,
      headers: internalServiceHeaders({ serviceName: "family-svc", audience: "identity-svc" }),
    });
    assert.equal(wrongCaller.statusCode, 403);
    assert.equal(wrongCaller.json().code, "service_not_allowed");

    const headers = internalServiceHeaders({ serviceName: "admin-svc", audience: "identity-svc" });
    const first = await app.inject({ method: "POST", url, payload, headers });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().created, true);
    assert.equal(first.json().tenant.type, "B2B_DISTRICT");
    assert.equal(first.json().invite.delivery, "failed", "comms is unreachable in this test; the invite is still persisted");
    const tenantId = first.json().tenant.id;

    const again = await app.inject({ method: "POST", url, payload, headers });
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().created, false);
    assert.equal(again.json().tenant.id, tenantId);
    assert.equal(again.json().invite.delivery, "existing");

    const created = await db.select().from(tenants).where(sql`${tenants.settings}->>'salesOrderId' = ${orderId}`);
    assert.equal(created.length, 1);
    assert.equal((created[0].settings as any).plan, "enterprise");
    const invites = await db.select().from(districtAdminInvites).where(eq(districtAdminInvites.tenantId, tenantId));
    assert.equal(invites.length, 1);
    const audits = await db
      .select()
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.tenantId, tenantId), eq(adminAuditLog.action, "district.created")));
    assert.equal(audits.length, 1);
    assert.equal(audits[0].actorId, payload.requestedBy.sub);

    // An admin email that already has an account: 409, nothing written.
    const [existingUser] = await db
      .insert(users)
      .values({ email: `taken-${Date.now()}@lakeside.example`, name: "Taken", role: "PARENT" } as any)
      .returning();
    const taken = await app.inject({
      method: "POST",
      url,
      payload: { ...payload, orderId: crypto.randomUUID(), firstAdmin: { name: "X", email: existingUser.email } },
      headers,
    });
    assert.equal(taken.statusCode, 409);
    assert.equal(taken.json().code, "email_in_use");

    const bad = await app.inject({ method: "POST", url, payload: { ...payload, firstAdmin: {} }, headers });
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().code, "invalid_first_admin");
  } finally {
    await app.close();
    await closeDb(db);
  }
});
