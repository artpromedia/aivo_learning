/**
 * Platform-admin subscription provisioning route tests (DB-backed).
 *
 * Proves POST /api/billing/admin/subscriptions/create:
 *   - requires a PLATFORM_ADMIN bearer (401 missing, 403 wrong role),
 *   - requires a satisfied step-up grant (401 `step_up_required` when the
 *     verifier rejects),
 *   - sets tenants.licensing_tier + seat_limit, inserts an ACTIVE subscription,
 *     and writes the `billing.subscription.created` audit on success,
 *   - 404s for an unknown tenant.
 *
 * Step-up crosses an HTTP boundary to identity-svc's `verify-internal`, so the
 * test stands up ONE tiny stub identity app (its verdict flipped per case) and
 * points IDENTITY_SVC_URL at it BEFORE importing the route — mirroring
 * production exactly. The route binds IDENTITY_SVC_URL at import time, so a
 * single shared stub + app is used for the whole file. Skips when DATABASE_URL
 * is unset (like the other billing-svc tests).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const INTERNAL_KEY = "test-internal-key";

let stubApp: any;
let stubState = { valid: true };
let app: any;
let db: any;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  // Shared stub identity verify-internal whose verdict each case flips.
  stubApp = Fastify();
  stubApp.post("/api/auth/step-up/verify-internal", async () =>
    stubState.valid ? { valid: true } : { valid: false, reason: "invalid-or-expired" },
  );
  await stubApp.listen({ port: 0, host: "127.0.0.1" });
  const addr = stubApp.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;

  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_KEY = INTERNAL_KEY;

  const { createDb } = await import("@aivo/db");
  const { registerAdminSubscriptionRoutes } = await import("../src/routes/admin-subscriptions.js");
  db = createDb(process.env.DATABASE_URL!);
  app = Fastify();
  registerAdminSubscriptionRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  const { closeDb } = await import("@aivo/db");
  await app?.close();
  await closeDb(db);
  await stubApp?.close();
});

async function seedTenant(): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Admin Sub ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      type: "B2B_DISTRICT",
    } as any)
    .returning();
  return tenant.id as string;
}

async function seedActor(role = "PLATFORM_ADMIN"): Promise<{ id: string; email: string }> {
  const { users } = await import("@aivo/db");
  const [user] = await db
    .insert(users)
    .values({
      email: `admin-sub-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@aivo.dev`,
      name: "Admin Sub Actor",
      role,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  return { id: user.id as string, email: user.email as string };
}

async function tokenFor(actor: { id: string; email: string }, role: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: actor.id, role, email: actor.email, tenantId: null, name: "Admin" } as any);
}

test("provision sets tier + seat_limit, inserts ACTIVE subscription, audits", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  stubState.valid = true;
  const { sql } = await import("drizzle-orm");
  const tenantId = await seedTenant();
  const actor = await seedActor();
  const token = await tokenFor(actor, "PLATFORM_ADMIN");

  const res = await app.inject({
    method: "POST",
    url: "/api/billing/admin/subscriptions/create",
    headers: { authorization: `Bearer ${token}`, "x-step-up-token": "stub" },
    payload: { tenantId, plan: "enterprise", seatLimit: 40, durationDays: 90 },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.ok, true);
  assert.equal(body.tier, "enterprise");
  assert.equal(body.seatLimit, 40);

  const trows: any = await db.execute(
    sql`SELECT licensing_tier, seat_limit FROM tenants WHERE id = ${tenantId}`,
  );
  const trow = (Array.isArray(trows) ? trows : trows.rows)[0];
  assert.equal(trow.licensing_tier, "enterprise");
  assert.equal(Number(trow.seat_limit), 40);

  const subRows: any = await db.execute(
    sql`SELECT status, plan FROM subscriptions WHERE tenant_id = ${tenantId}`,
  );
  const subs = Array.isArray(subRows) ? subRows : subRows.rows;
  assert.equal(subs.length, 1);
  assert.equal(subs[0].status, "ACTIVE");
  assert.equal(subs[0].plan, "enterprise");

  const auditRows: any = await db.execute(
    sql`SELECT event_type FROM audit_events WHERE tenant_id = ${tenantId} AND event_type = 'billing.subscription.created'`,
  );
  const audits = Array.isArray(auditRows) ? auditRows : auditRows.rows;
  assert.ok(audits.length >= 1, "billing.subscription.created audit present");
});

test("rejects missing bearer (401) and non-platform role (403)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  stubState.valid = true;
  const tenantId = await seedTenant();
  const actor = await seedActor("DISTRICT_ADMIN");

  const missing = await app.inject({
    method: "POST",
    url: "/api/billing/admin/subscriptions/create",
    payload: { tenantId, plan: "enterprise" },
  });
  assert.equal(missing.statusCode, 401);

  const districtToken = await tokenFor(actor, "DISTRICT_ADMIN");
  const forbidden = await app.inject({
    method: "POST",
    url: "/api/billing/admin/subscriptions/create",
    headers: { authorization: `Bearer ${districtToken}`, "x-step-up-token": "stub" },
    payload: { tenantId, plan: "enterprise" },
  });
  assert.equal(forbidden.statusCode, 403);
});

test("returns 401 step_up_required when the step-up verifier rejects", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  stubState.valid = false;
  const tenantId = await seedTenant();
  const actor = await seedActor();
  const token = await tokenFor(actor, "PLATFORM_ADMIN");

  const res = await app.inject({
    method: "POST",
    url: "/api/billing/admin/subscriptions/create",
    headers: { authorization: `Bearer ${token}` },
    payload: { tenantId, plan: "enterprise" },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(res.json().code, "step_up_required");
});

test("404 for an unknown tenant", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  stubState.valid = true;
  const actor = await seedActor();
  const token = await tokenFor(actor, "PLATFORM_ADMIN");
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/admin/subscriptions/create",
    headers: { authorization: `Bearer ${token}`, "x-step-up-token": "stub" },
    payload: { tenantId: "00000000-0000-0000-0000-0000000000ff", plan: "enterprise" },
  });
  assert.equal(res.statusCode, 404);
});
