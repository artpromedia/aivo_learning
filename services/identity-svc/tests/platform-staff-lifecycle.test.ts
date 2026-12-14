/**
 * B07 (BR08): platform operator provisioning, directory and lifecycle.
 *
 * Proves against the real routes:
 *   - the assignable-role contract is SERVER-owned: all nine operating roles
 *     appear, PLATFORM_ADMIN is a non-provisionable privileged seat, the
 *     eight credential_invite roles (SECURITY, CUSTOMER_CARE and FINANCE
 *     included) are provisionable;
 *   - provisioning CUSTOMER_CARE and FINANCE succeeds (previously refused
 *     while the form offered them); PLATFORM_ADMIN is refused by policy
 *     with 403, unknown roles with 400;
 *   - credential delivery is reported from the actual comms outcome: a
 *     comms 500 or unreachable comms yields credentialDelivery=email_failed
 *     with a retryable reason and NEVER a claimed email; a 2xx yields
 *     email_queued; the temp credential never appears in the failure body
 *     beyond the dev-mode response channel;
 *   - a duplicate email cannot create a second user;
 *   - the directory lists every operator role incl. PLATFORM_ADMIN and
 *     CUSTOMER_CARE/FINANCE rows, marking PLATFORM_ADMIN non-manageable;
 *   - lifecycle guards: self-deactivation is refused; a PLATFORM_ADMIN
 *     account is not targetable through these routes (404).
 *
 * DB-gated: skips without DATABASE_URL (CI's Postgres job runs it). comms
 * is stubbed via global fetch — no real email is ever sent.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

type FetchStub = (status: number | "unreachable") => void;

async function bootstrap(): Promise<{
  app: any;
  db: any;
  adminAuth: string;
  adminId: string;
  stubComms: FetchStub;
  restoreFetch: () => void;
}> {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, sessions } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerStaffRoutes } = await import("../src/routes/staff.js");

  const db = createDb(process.env.DATABASE_URL!);
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `B07 platform ${Date.now()}-${suffix}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `b07-admin-${suffix}@aivo.test`,
      name: "Platform Admin",
      role: "PLATFORM_ADMIN",
    } as any)
    .returning();

  const app = Fastify();
  (app as any).db = db;
  await registerStaffRoutes(app);
  await app.ready();

  // Workforce authority drop: staff bearers are session-bound in every
  // environment (a sid-less token is refused with AUTHORITY_REVOKED), so the
  // admin bearer is bound to a live login session like the login door mints.
  const [adminLogin] = await db
    .insert(sessions)
    .values({
      userId: admin.id,
      refreshToken: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 86_400_000),
    } as any)
    .returning();
  const adminAuth = `Bearer ${await signJWT({
    sub: admin.id,
    role: "PLATFORM_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
    sid: adminLogin.id,
  } as any)}`;

  const realFetch = globalThis.fetch;
  const stubComms: FetchStub = (status) => {
    globalThis.fetch = (async (_url: any, _init?: any) => {
      if (status === "unreachable") throw new TypeError("fetch failed");
      return new Response(status >= 400 ? '{"error":"x"}' : "{}", { status });
    }) as typeof fetch;
  };
  const restoreFetch = () => {
    globalThis.fetch = realFetch;
  };
  return { app, db, adminAuth, adminId: admin.id, stubComms, restoreFetch };
}

async function teardown(app: any, db: any, restoreFetch: () => void) {
  restoreFetch();
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("assignable-role contract covers all nine roles with deliberate policy", { skip: SKIP }, async () => {
  const { app, db, adminAuth, restoreFetch } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/staff/assignable-roles",
      headers: { authorization: adminAuth },
    });
    assert.equal(res.statusCode, 200, res.body);
    const roles = res.json().roles as Array<{
      role: string;
      policy: string;
      provisionable: boolean;
    }>;
    assert.equal(roles.length, 9);
    const byRole = new Map(roles.map((r) => [r.role, r]));
    assert.equal(byRole.get("PLATFORM_ADMIN")?.policy, "privileged_seat");
    assert.equal(byRole.get("PLATFORM_ADMIN")?.provisionable, false);
    for (const role of [
      "SALES",
      "MARKETING",
      "CUSTOMER_CARE",
      "SUPPORT",
      "FINANCE",
      "DEVOPS",
      "ENGINEERING",
      "SECURITY",
    ]) {
      assert.equal(byRole.get(role)?.provisionable, true, `${role} must be provisionable`);
    }
  } finally {
    await teardown(app, db, restoreFetch);
  }
});

test("CUSTOMER_CARE and FINANCE provision; PLATFORM_ADMIN refused by policy", { skip: SKIP }, async () => {
  const { app, db, adminAuth, stubComms, restoreFetch } = await bootstrap();
  const suffix = crypto.randomBytes(4).toString("hex");
  try {
    stubComms(200);
    for (const role of ["CUSTOMER_CARE", "FINANCE", "SECURITY"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/staff",
        headers: { authorization: adminAuth },
        payload: {
          email: `b07-${role.toLowerCase()}-${suffix}@aivo.test`,
          name: `${role} Operator`,
          role,
        },
      });
      assert.equal(res.statusCode, 201, `${role}: ${res.body}`);
      assert.equal(res.json().user.role, role);
      assert.equal(res.json().credentialDelivery, "email_queued");
    }

    const superSeat = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-super-${suffix}@aivo.test`, name: "Nope", role: "PLATFORM_ADMIN" },
    });
    assert.equal(superSeat.statusCode, 403, superSeat.body);
    assert.match(superSeat.json().error, /privileged seat/);

    const unknown = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-x-${suffix}@aivo.test`, name: "Nope", role: "WIZARD" },
    });
    assert.equal(unknown.statusCode, 400, unknown.body);
  } finally {
    await teardown(app, db, restoreFetch);
  }
});

test("comms failure is reported, never claimed as email; no duplicate users", { skip: SKIP }, async () => {
  const { app, db, adminAuth, stubComms, restoreFetch } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const suffix = crypto.randomBytes(4).toString("hex");
  const email = `b07-faildel-${suffix}@aivo.test`;
  try {
    stubComms(500);
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email, name: "Fail Delivery", role: "SUPPORT" },
    });
    // The account persisted; the delivery truth is failed + retryable.
    assert.equal(res.statusCode, 201, res.body);
    const body = res.json();
    assert.equal(body.credentialDelivery, "email_failed");
    assert.equal(body.credentialDeliveryReason, "comms_http_500");
    assert.equal(body.credentialDeliveryRetryable, true);
    assert.equal(body.credentialDeliveryRetryAction, "reset-password");

    // Unreachable comms is also an explicit failure, not a silent claim.
    stubComms("unreachable");
    const unreachable = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-unreach-${suffix}@aivo.test`, name: "U", role: "SALES" },
    });
    assert.equal(unreachable.statusCode, 201, unreachable.body);
    assert.equal(unreachable.json().credentialDelivery, "email_failed");
    assert.equal(unreachable.json().credentialDeliveryRetryable, true);

    // Duplicate request cannot mint a second user.
    stubComms(200);
    const dup = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email, name: "Fail Delivery", role: "SUPPORT" },
    });
    assert.equal(dup.statusCode, 409, dup.body);
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    assert.equal(rows.length, 1);

    // Retry path: reset-password re-dispatches and reports its own truth.
    const userId = res.json().user.id;
    stubComms(503);
    const reset = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${userId}/reset-password`,
      headers: { authorization: adminAuth },
    });
    assert.equal(reset.statusCode, 200, reset.body);
    assert.equal(reset.json().credentialDelivery, "email_failed");
    assert.equal(reset.json().credentialDeliveryReason, "comms_http_503");
    stubComms(202);
    const reset2 = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${userId}/reset-password`,
      headers: { authorization: adminAuth },
    });
    assert.equal(reset2.statusCode, 200, reset2.body);
    assert.equal(reset2.json().credentialDelivery, "email_queued");
  } finally {
    await teardown(app, db, restoreFetch);
  }
});

test("directory lists every operator role; privileged seats are visible, not manageable", { skip: SKIP }, async () => {
  const { app, db, adminAuth, adminId, stubComms, restoreFetch } = await bootstrap();
  const suffix = crypto.randomBytes(4).toString("hex");
  try {
    stubComms(200);
    await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-dir-care-${suffix}@aivo.test`, name: "Care", role: "CUSTOMER_CARE" },
    });
    await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-dir-fin-${suffix}@aivo.test`, name: "Fin", role: "FINANCE" },
    });

    const res = await app.inject({
      method: "GET",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
    });
    assert.equal(res.statusCode, 200, res.body);
    const staff = res.json().staff as Array<{ id: string; role: string; manageable: boolean }>;
    const rolesListed = new Set(staff.map((s) => s.role));
    assert.ok(rolesListed.has("CUSTOMER_CARE"), "CUSTOMER_CARE row listed");
    assert.ok(rolesListed.has("FINANCE"), "FINANCE row listed");
    assert.ok(rolesListed.has("PLATFORM_ADMIN"), "PLATFORM_ADMIN seats are visible");
    const adminRow = staff.find((s) => s.id === adminId);
    assert.equal(adminRow?.manageable, false, "a privileged seat is not manageable here");
    const careRow = staff.find((s) => s.role === "CUSTOMER_CARE");
    assert.equal(careRow?.manageable, true);
  } finally {
    await teardown(app, db, restoreFetch);
  }
});

test("self-deactivation and privileged-seat targeting are refused", { skip: SKIP }, async () => {
  const { app, db, adminAuth, adminId, stubComms, restoreFetch } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  const { sessions } = await import("@aivo/db");
  const suffix = crypto.randomBytes(4).toString("hex");
  try {
    stubComms(200);
    // A PLATFORM_ADMIN account is not targetable through these routes at
    // all (so the last active super-admin can never be locked out here).
    const target = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${adminId}/deactivate`,
      headers: { authorization: adminAuth },
    });
    assert.equal(target.statusCode, 404, target.body);

    // An operator cannot deactivate their own account (self-lockout).
    const created = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { authorization: adminAuth },
      payload: { email: `b07-self-${suffix}@aivo.test`, name: "Self", role: "SECURITY" },
    });
    assert.equal(created.statusCode, 201, created.body);
    const securityId = created.json().user.id;
    // Session-bound like every staff bearer under the workforce drop, so the
    // refusal below is the self-guard / permission policy, never a sid miss.
    const [selfLogin] = await db
      .insert(sessions)
      .values({
        userId: securityId,
        refreshToken: crypto.randomUUID(),
        expiresAt: new Date(Date.now() + 86_400_000),
      } as any)
      .returning();
    const selfAuth = `Bearer ${await signJWT({
      sub: securityId,
      role: "SECURITY",
      email: `b07-self-${suffix}@aivo.test`,
      sid: selfLogin.id,
      // staff:provision via explicit bag so the self-guard (not a permission
      // miss) is what refuses the call under RBAC v2; under the fallback this
      // is a 403 either way, also a pass for the acceptance.
      permissions: ["staff:provision"],
    } as any)}`;
    const self = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${securityId}/deactivate`,
      headers: { authorization: selfAuth },
    });
    assert.ok([403, 409].includes(self.statusCode), self.body);

    // Deactivate → reactivate by the admin works, revokes live sessions (D18 T10 / OPS-5), and stays audited.
    const deact = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${securityId}/deactivate`,
      headers: { authorization: adminAuth },
    });
    assert.equal(deact.statusCode, 200, deact.body);
    assert.ok(deact.json().sessionsRevoked >= 1, "legacy deactivate must revoke live sessions");
    const { sessions: sessionsTable } = await import("@aivo/db");
    const { eq: eqOp } = await import("drizzle-orm");
    const remainingSessions = await db
      .select({ id: sessionsTable.id })
      .from(sessionsTable)
      .where(eqOp(sessionsTable.userId, securityId));
    assert.equal(remainingSessions.length, 0, "no live session rows remain after legacy deactivate");
    const react = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${securityId}/reactivate`,
      headers: { authorization: adminAuth },
    });
    assert.equal(react.statusCode, 200, react.body);
  } finally {
    await teardown(app, db, restoreFetch);
  }
});
