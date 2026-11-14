/**
 * Sprint 6: SCIM 2.0 endpoint tests — bearer auth, filter parser, role
 * rejection. The DB-backed cases skip when DATABASE_URL is missing.
 */
import { test } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerScimRoutes } = await import("../src/routes/scim");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerScimRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function issueToken(
  db: any,
  tenantId: string,
  lifecycle: { scope?: string; expiresAt?: Date | null; scheduledRevokeAt?: Date | null } = {},
): Promise<string> {
  const { scimTokens } = await import("@aivo/db");
  const plain = `scim_${crypto.randomBytes(24).toString("base64url")}`;
  const tokenHash = crypto.createHash("sha256").update(plain).digest("hex");
  await db.insert(scimTokens).values({
    tenantId,
    tokenHash,
    name: "test-token",
    prefix: plain.slice(0, 10),
    createdBy: null,
    ...lifecycle,
  } as any);
  return plain;
}

async function newTenant(db: any, label: string) {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `${label} ${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return tenant;
}

test("SCIM Users: rejects missing bearer token", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/scim/v2/Users" });
    assert.equal(res.statusCode, 401);
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: rejects bogus bearer token", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/scim/v2/Users",
      headers: { Authorization: "Bearer scim_does-not-exist" },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: list returns SCIM ListResponse with valid token", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { tenants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [tenant] = await db
      .insert(tenants)
      .values({
        name: `SCIM Test ${Date.now()}`,
        type: "B2B_DISTRICT",
      } as any)
      .returning();
    const token = await issueToken(db, tenant.id);
    const res = await app.inject({
      method: "GET",
      url: "/scim/v2/Users?count=10",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as any;
    assert.ok(Array.isArray(body.schemas));
    assert.ok(body.schemas.some((s: string) => s.includes("ListResponse")));
    assert.ok(typeof body.totalResults === "number");
    assert.ok(Array.isArray(body.Resources));

    const { scimTokens } = await import("@aivo/db");
    await db.delete(scimTokens).where(eq(scimTokens.tenantId, tenant.id));
    await db.delete(tenants).where(eq(tenants.id, tenant.id));
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: rejects PLATFORM_ADMIN provisioning attempts", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const { tenants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [tenant] = await db
      .insert(tenants)
      .values({
        name: `SCIM Reject ${Date.now()}`,
        type: "B2B_DISTRICT",
      } as any)
      .returning();
    const token = await issueToken(db, tenant.id);
    const res = await app.inject({
      method: "POST",
      url: "/scim/v2/Users",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/scim+json" },
      payload: {
        schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
        userName: `bad-${Date.now()}@example.org`,
        emails: [{ value: `bad-${Date.now()}@example.org`, type: "work", primary: true }],
        active: true,
        // The aivoRole attribute is the AIVO-specific extension that maps to the user role.
        aivoRole: "PLATFORM_ADMIN",
      },
    });
    assert.equal(res.statusCode, 403, "PLATFORM_ADMIN must never be SCIM-provisioned");

    const { scimTokens } = await import("@aivo/db");
    await db.delete(scimTokens).where(eq(scimTokens.tenantId, tenant.id));
    await db.delete(tenants).where(eq(tenants.id, tenant.id));
  } finally {
    await teardown(app, db);
  }
});

// ---------------------------------------------------------------------------
// The bearer door: token lifecycle (expiry, scheduled revocation of a
// rotated-out token) and scope are enforced HERE — admin-svc only sweeps
// lapsed tokens lazily when an admin lists them.
// ---------------------------------------------------------------------------

test("scimTokenLapsed / scimScopeAllows: pure decisions fail closed", async () => {
  const { scimTokenLapsed, scimScopeAllows, scimResourceOf } = await import("../src/routes/scim");
  const now = Date.UTC(2026, 0, 15);
  assert.equal(scimTokenLapsed({}, now), false);
  assert.equal(scimTokenLapsed({ expiresAt: null, scheduledRevokeAt: null }, now), false);
  assert.equal(scimTokenLapsed({ expiresAt: new Date(now + 1000) }, now), false);
  assert.equal(scimTokenLapsed({ expiresAt: new Date(now) }, now), true, "the deadline itself is past");
  assert.equal(scimTokenLapsed({ expiresAt: new Date(now - 1) }, now), true);
  assert.equal(scimTokenLapsed({ scheduledRevokeAt: new Date(now - 1) }, now), true);
  assert.equal(
    scimTokenLapsed({ expiresAt: new Date(now + 1000), scheduledRevokeAt: new Date(now - 1) }, now),
    true,
    "either deadline kills the token",
  );
  assert.equal(scimTokenLapsed({ expiresAt: "not-a-date" }, now), true, "an unreadable deadline is past");

  assert.equal(scimResourceOf("/scim/v2/Users/abc?filter=x"), "Users");
  assert.equal(scimResourceOf("/scim/v2/Groups/:id"), "Groups");
  assert.equal(scimResourceOf("/scim/v2"), "");

  assert.equal(scimScopeAllows("both", "Users"), true);
  assert.equal(scimScopeAllows("both", "Groups"), true);
  assert.equal(scimScopeAllows("users", "Users"), true);
  assert.equal(scimScopeAllows("users", "Groups"), false);
  assert.equal(scimScopeAllows("groups", "Groups"), true);
  assert.equal(scimScopeAllows("groups", "Users"), false);
  for (const unknown of ["", "admin", "USERS", "*", null, undefined]) {
    assert.equal(scimScopeAllows(unknown, "Users"), false, `scope ${String(unknown)} authorizes nothing`);
    assert.equal(scimScopeAllows(unknown, "Groups"), false);
  }
});

test("SCIM door: an expired or scheduled-revoked token is refused 401; a live one is admitted", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Lifecycle");
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 3_600_000);
    const get = (token: string, url = "/scim/v2/Users?count=1") =>
      app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

    const expired = await issueToken(db, tenant.id, { expiresAt: past });
    for (const url of ["/scim/v2/Users?count=1", "/scim/v2/Groups"]) {
      const res = await get(expired, url);
      assert.equal(res.statusCode, 401, `${url}: ${res.body}`);
    }

    // The predecessor of a rotation: valid until scheduledRevokeAt, dead after.
    const rotatedOut = await issueToken(db, tenant.id, { scheduledRevokeAt: past, expiresAt: future });
    assert.equal((await get(rotatedOut)).statusCode, 401);

    const overlapping = await issueToken(db, tenant.id, { scheduledRevokeAt: future, expiresAt: future });
    assert.equal((await get(overlapping)).statusCode, 200, "the rotation overlap window still works");

    const live = await issueToken(db, tenant.id, { expiresAt: future });
    assert.equal((await get(live)).statusCode, 200);

    // A lapsed token cannot write either, and nothing is created.
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const email = `lapsed-${Date.now()}@scim.test`;
    const write = await app.inject({
      method: "POST",
      url: "/scim/v2/Users",
      headers: { authorization: `Bearer ${expired}`, "content-type": "application/scim+json" },
      payload: { schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"], userName: email, aivoRole: "TEACHER" },
    });
    assert.equal(write.statusCode, 401, write.body);
    assert.equal((await db.select().from(users).where(eq(users.email, email))).length, 0);
  } finally {
    await teardown(app, db);
  }
});

test("SCIM door: token scope binds the resource — users-only never reaches Groups, groups-only never reaches Users", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Scope");
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const status = async (token: string, method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) =>
      (
        await app.inject({
          method,
          url,
          headers: {
            authorization: `Bearer ${token}`,
            ...(payload ? { "content-type": "application/scim+json" } : {}),
          },
          ...(payload ? { payload: payload as any } : {}),
        })
      ).statusCode;

    const usersOnly = await issueToken(db, tenant.id, { scope: "users" });
    const groupsOnly = await issueToken(db, tenant.id, { scope: "groups" });
    const both = await issueToken(db, tenant.id, { scope: "both" });
    const unknown = await issueToken(db, tenant.id, { scope: "admin" });

    assert.equal(await status(usersOnly, "GET", "/scim/v2/Users?count=1"), 200);
    assert.equal(await status(usersOnly, "GET", "/scim/v2/Groups"), 403);
    assert.equal(await status(usersOnly, "GET", "/scim/v2/Groups/TEACHER"), 403);
    assert.equal(
      await status(usersOnly, "POST", "/scim/v2/Groups", { displayName: "Class: Nowhere / Nothing" }),
      403,
    );

    assert.equal(await status(groupsOnly, "GET", "/scim/v2/Groups"), 200);
    assert.equal(await status(groupsOnly, "GET", "/scim/v2/Users?count=1"), 403);
    assert.equal(await status(groupsOnly, "GET", `/scim/v2/Users/${crypto.randomUUID()}`), 403);
    // The router percent-decodes the path; the scope decision follows the
    // route that would run, not the raw bytes.
    assert.equal(await status(groupsOnly, "GET", "/scim/v2/%55sers?count=1"), 403);
    const email = `scope-${Date.now()}@scim.test`;
    assert.equal(
      await status(groupsOnly, "POST", "/scim/v2/Users", {
        schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
        userName: email,
        aivoRole: "DISTRICT_ADMIN",
      }),
      403,
    );
    assert.equal(
      (await db.select().from(users).where(eq(users.email, email))).length,
      0,
      "a groups-only token provisions no user",
    );
    assert.equal(await status(groupsOnly, "DELETE", `/scim/v2/Users/${crypto.randomUUID()}`), 403);

    assert.equal(await status(both, "GET", "/scim/v2/Users?count=1"), 200);
    assert.equal(await status(both, "GET", "/scim/v2/Groups"), 200);

    assert.equal(await status(unknown, "GET", "/scim/v2/Users?count=1"), 403, "an unknown scope authorizes nothing");
    assert.equal(await status(unknown, "GET", "/scim/v2/Groups"), 403);
  } finally {
    await teardown(app, db);
  }
});

test("SCIM door: discovery stays public; an encoded path cannot skip the bearer check", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    for (const url of ["/scim/v2/ServiceProviderConfig", "/scim/v2/Schemas", "/scim/v2/ResourceTypes"]) {
      const res = await app.inject({ method: "GET", url });
      assert.equal(res.statusCode, 200, `${url} is public per RFC 7644 §4`);
    }
    // `%73` is "s": the router matches /scim/v2/Users, so the door must too.
    for (const url of ["/%73cim/v2/Users", "/%73cim/v2/Groups", "/scim/v2/%55sers"]) {
      const res = await app.inject({ method: "GET", url });
      assert.equal(res.statusCode, 401, `${url}: ${res.body}`);
    }
    const bogus = await app.inject({
      method: "GET",
      url: "/%73cim/v2/Users",
      headers: { authorization: "Bearer scim_does-not-exist" },
    });
    assert.equal(bogus.statusCode, 401, bogus.body);
  } finally {
    await teardown(app, db);
  }
});

// ---------------------------------------------------------------------------
// User writes: every platform role is refused, an authority change revokes
// the account's sessions, the audit row commits with the mutation, and POST
// never adopts an account through its externalId.
// ---------------------------------------------------------------------------

async function scimFixtures(db: any, tenantId: string) {
  const { users, sessions, adminAuditLog } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const mkUser = async (role: string, extra: Record<string, unknown> = {}) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        email: `${role.toLowerCase()}-${stamp}-${crypto.randomBytes(2).toString("hex")}@scim.test`,
        name: `${role} ${stamp}`,
        role,
        emailVerified: true,
        ...extra,
      } as any)
      .returning();
    return u;
  };
  const mkSession = async (userId: string) => {
    await db.insert(sessions).values({
      userId,
      refreshToken: crypto.randomBytes(24).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
  };
  const sessionCount = async (userId: string) =>
    (await db.select().from(sessions).where(eq(sessions.userId, userId))).length;
  const readUser = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
  const auditCount = async (resourceId: string, action: string) =>
    (
      await db
        .select()
        .from(adminAuditLog)
        .where(and(eq(adminAuditLog.resourceId, resourceId), eq(adminAuditLog.action, action)))
    ).length;
  return { stamp, mkUser, mkSession, sessionCount, readUser, auditCount };
}

const scimHeaders = (token: string, extra: Record<string, string> = {}) => ({
  authorization: `Bearer ${token}`,
  "content-type": "application/scim+json",
  ...extra,
});
const PATCH_OP = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
const USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
const ENTERPRISE = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";

test("SCIM Users: every platform role is refused as a PUT / PATCH / DELETE target and as an assigned role", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Staff Refusal");
    const token = await issueToken(db, tenant.id);
    const { mkUser, mkSession, sessionCount, readUser } = await scimFixtures(db, tenant.id);

    // A platform account that carries this tenant's id is still not the IdP's.
    for (const role of ["SUPPORT", "FINANCE", "SECURITY", "CUSTOMER_CARE", "PLATFORM_ADMIN"]) {
      const staff = await mkUser(role);
      await mkSession(staff.id);
      const attempts = [
        await app.inject({
          method: "PUT",
          url: `/scim/v2/Users/${staff.id}`,
          headers: scimHeaders(token),
          payload: { schemas: [USER_SCHEMA], userName: `owned-${staff.email}`, active: false, aivoRole: "TEACHER" },
        }),
        await app.inject({
          method: "PATCH",
          url: `/scim/v2/Users/${staff.id}`,
          headers: scimHeaders(token),
          payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", value: { active: false } }] },
        }),
        await app.inject({
          method: "PATCH",
          url: `/scim/v2/Users/${staff.id}`,
          headers: scimHeaders(token),
          payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", path: "userName", value: `owned-${staff.email}` }] },
        }),
        await app.inject({
          method: "DELETE",
          url: `/scim/v2/Users/${staff.id}`,
          headers: { authorization: `Bearer ${token}` },
        }),
      ];
      for (const res of attempts) assert.equal(res.statusCode, 403, `${role}: ${res.statusCode} ${res.body}`);
      const after = await readUser(staff.id);
      assert.equal(after.role, role);
      assert.equal(after.email, staff.email, `${role}: never re-emailed`);
      assert.equal(after.deactivatedAt, null, `${role}: never deactivated`);
      assert.equal(await sessionCount(staff.id), 1, `${role}: sessions untouched`);
    }

    // No platform role can be assigned to a provisionable account either.
    const teacher = await mkUser("TEACHER");
    for (const role of ["SUPPORT", "SALES", "ENGINEERING", "SECURITY", "PLATFORM_ADMIN"]) {
      const viaPut = await app.inject({
        method: "PUT",
        url: `/scim/v2/Users/${teacher.id}`,
        headers: scimHeaders(token),
        payload: { schemas: [USER_SCHEMA], userName: teacher.email, aivoRole: role },
      });
      assert.equal(viaPut.statusCode, 403, `PUT ${role}: ${viaPut.body}`);
      for (const path of ["aivoRole", `${ENTERPRISE}:department`]) {
        const viaPatch = await app.inject({
          method: "PATCH",
          url: `/scim/v2/Users/${teacher.id}`,
          headers: scimHeaders(token),
          payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", path, value: role }] },
        });
        assert.equal(viaPatch.statusCode, 403, `PATCH ${path} ${role}: ${viaPatch.body}`);
      }
      const viaPost = await app.inject({
        method: "POST",
        url: "/scim/v2/Users",
        headers: scimHeaders(token),
        payload: { schemas: [USER_SCHEMA], userName: `mint-${role.toLowerCase()}-${Date.now()}@scim.test`, aivoRole: role },
      });
      assert.equal(viaPost.statusCode, 403, `POST ${role}: ${viaPost.body}`);
    }
    assert.equal((await readUser(teacher.id)).role, "TEACHER");

    // IX04 is unchanged: a child's account is never re-roled into staff.
    const learner = await mkUser("LEARNER", { email: null });
    const reRole = await app.inject({
      method: "PATCH",
      url: `/scim/v2/Users/${learner.id}`,
      headers: scimHeaders(token),
      payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", path: "aivoRole", value: "TEACHER" }] },
    });
    assert.equal(reRole.statusCode, 400, reRole.body);
    assert.match(reRole.body, /mutability/);
    assert.equal((await readUser(learner.id)).role, "LEARNER");
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: deactivation, role change and email change revoke sessions and audit; a rename does not", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Sessions");
    const token = await issueToken(db, tenant.id);
    const { mkUser, mkSession, sessionCount, readUser, auditCount } = await scimFixtures(db, tenant.id);
    const patch = (id: string, Operations: unknown[]) =>
      app.inject({
        method: "PATCH",
        url: `/scim/v2/Users/${id}`,
        headers: scimHeaders(token),
        payload: { schemas: [PATCH_OP], Operations } as any,
      });

    const teacher = await mkUser("TEACHER");
    await mkSession(teacher.id);

    // Allowed and not an authority change: sessions stay.
    const rename = await patch(teacher.id, [{ op: "replace", path: "displayName", value: "Renamed By IdP" }]);
    assert.equal(rename.statusCode, 200, rename.body);
    assert.equal((rename.json() as any).displayName, "Renamed By IdP");
    assert.equal(await sessionCount(teacher.id), 1, "a rename logs nobody out");
    const noop = await patch(teacher.id, [{ op: "replace", value: { active: true } }]);
    assert.equal(noop.statusCode, 200, noop.body);
    assert.equal(await sessionCount(teacher.id), 1, "re-asserting active on an active account is not a change");

    // An address stored in mixed case being normalized is not an email change.
    const { users: usersTable } = await import("@aivo/db");
    const { eq: eqOp } = await import("drizzle-orm");
    const mixed = `Mixed-${crypto.randomBytes(3).toString("hex")}@Scim.Test`;
    await db.update(usersTable).set({ email: mixed }).where(eqOp(usersTable.id, teacher.id));
    const normalize = await patch(teacher.id, [{ op: "replace", path: "userName", value: mixed }]);
    assert.equal(normalize.statusCode, 200, normalize.body);
    assert.equal((await readUser(teacher.id)).email, mixed.toLowerCase());
    assert.equal((await readUser(teacher.id)).emailVerified, true);
    assert.equal(await sessionCount(teacher.id), 1, "case normalization logs nobody out");

    // Role change.
    const promote = await patch(teacher.id, [{ op: "replace", path: "aivoRole", value: "DISTRICT_ADMIN" }]);
    assert.equal(promote.statusCode, 200, promote.body);
    assert.equal((await readUser(teacher.id)).role, "DISTRICT_ADMIN");
    assert.equal(await sessionCount(teacher.id), 0, "a role change revokes sessions");

    // Email change through PUT.
    await mkSession(teacher.id);
    const newEmail = `moved-${crypto.randomBytes(3).toString("hex")}@scim.test`;
    const put = await app.inject({
      method: "PUT",
      url: `/scim/v2/Users/${teacher.id}`,
      headers: scimHeaders(token),
      payload: { schemas: [USER_SCHEMA], userName: newEmail, active: true },
    });
    assert.equal(put.statusCode, 200, put.body);
    const moved = await readUser(teacher.id);
    assert.equal(moved.email, newEmail);
    assert.equal(moved.emailVerified, false, "a new address is unverified");
    assert.equal(await sessionCount(teacher.id), 0, "an email change revokes sessions");

    // Deactivation through PATCH (Okta shape).
    await mkSession(teacher.id);
    const off = await patch(teacher.id, [{ op: "replace", value: { active: false } }]);
    assert.equal(off.statusCode, 200, off.body);
    assert.equal((off.json() as any).active, false);
    assert.equal(await sessionCount(teacher.id), 0, "deactivation revokes sessions");

    // Deactivation through DELETE.
    const therapist = await mkUser("THERAPIST");
    await mkSession(therapist.id);
    await mkSession(therapist.id);
    const del = await app.inject({
      method: "DELETE",
      url: `/scim/v2/Users/${therapist.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(del.statusCode, 204, del.body);
    assert.ok((await readUser(therapist.id)).deactivatedAt);
    assert.equal(await sessionCount(therapist.id), 0);

    assert.equal(await auditCount(teacher.id, "SCIM_USER_PATCHED"), 5);
    assert.equal(await auditCount(teacher.id, "SCIM_USER_REPLACED"), 1);
    assert.equal(await auditCount(therapist.id, "SCIM_USER_DEACTIVATED"), 1);
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: an audit-append failure rolls the user write and the session revocation back", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Audit Atomicity");
    const token = await issueToken(db, tenant.id);
    const { mkUser, mkSession, sessionCount, readUser, auditCount } = await scimFixtures(db, tenant.id);
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    // admin_audit_log.ip_address is varchar(45): an over-long forwarded
    // address makes the append itself fail, with no mocking.
    const unauditable = { "x-forwarded-for": "f".repeat(80) };

    const teacher = await mkUser("TEACHER");
    await mkSession(teacher.id);

    const off = await app.inject({
      method: "PATCH",
      url: `/scim/v2/Users/${teacher.id}`,
      headers: scimHeaders(token, unauditable),
      payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", value: { active: false } }] },
    });
    assert.equal(off.statusCode, 500, off.body);
    assert.match(off.headers["content-type"] as string, /scim\+json/);
    assert.equal(/insert into|Failed query|admin_audit_log/i.test(off.body), false, "no query text reaches the IdP");
    assert.equal((await readUser(teacher.id)).deactivatedAt, null, "deactivation rolled back");
    assert.equal(await sessionCount(teacher.id), 1, "session revocation rolled back");

    const put = await app.inject({
      method: "PUT",
      url: `/scim/v2/Users/${teacher.id}`,
      headers: scimHeaders(token, unauditable),
      payload: { schemas: [USER_SCHEMA], userName: `rolled-${teacher.email}`, aivoRole: "DISTRICT_ADMIN" },
    });
    assert.equal(put.statusCode, 500, put.body);
    const afterPut = await readUser(teacher.id);
    assert.equal(afterPut.email, teacher.email);
    assert.equal(afterPut.role, "TEACHER");
    assert.equal(afterPut.emailVerified, true);

    const del = await app.inject({
      method: "DELETE",
      url: `/scim/v2/Users/${teacher.id}`,
      headers: { authorization: `Bearer ${token}`, ...unauditable },
    });
    assert.equal(del.statusCode, 500, del.body);
    assert.equal((await readUser(teacher.id)).deactivatedAt, null);
    assert.equal(await sessionCount(teacher.id), 1);

    const email = `unaudited-${Date.now()}@scim.test`;
    const post = await app.inject({
      method: "POST",
      url: "/scim/v2/Users",
      headers: scimHeaders(token, unauditable),
      payload: { schemas: [USER_SCHEMA], userName: email, aivoRole: "TEACHER" },
    });
    assert.equal(post.statusCode, 500, post.body);
    assert.equal((await db.select().from(users).where(eq(users.email, email))).length, 0, "no unaudited account");

    for (const action of ["SCIM_USER_PATCHED", "SCIM_USER_REPLACED", "SCIM_USER_DEACTIVATED"]) {
      assert.equal(await auditCount(teacher.id, action), 0);
    }
  } finally {
    await teardown(app, db);
  }
});

test("SCIM Users: POST never adopts an account through its externalId; concurrent creates yield one account", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Collision");
    const token = await issueToken(db, tenant.id);
    const { stamp, mkUser, mkSession, sessionCount, readUser } = await scimFixtures(db, tenant.id);
    const { users } = await import("@aivo/db");
    const { and, eq, sql } = await import("drizzle-orm");
    const post = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/scim/v2/Users",
        headers: scimHeaders(token),
        payload: { schemas: [USER_SCHEMA], ...payload } as any,
      });

    // An existing (deactivated) district admin known to the IdP as `ext`.
    const ext = `ext-${stamp}`;
    const admin = await mkUser("DISTRICT_ADMIN", { externalId: ext, deactivatedAt: new Date() });
    await mkSession(admin.id);

    const takeover = await post({ userName: `takeover-${stamp}@scim.test`, externalId: ext, aivoRole: "DISTRICT_ADMIN" });
    assert.equal(takeover.statusCode, 409, takeover.body);
    assert.match(takeover.body, /uniqueness/);
    const after = await readUser(admin.id);
    assert.equal(after.email, admin.email, "never re-emailed through POST");
    assert.ok(after.deactivatedAt, "never reactivated through POST");
    assert.equal(await sessionCount(admin.id), 1);
    assert.equal(
      (await db.select().from(users).where(eq(users.email, `takeover-${stamp}@scim.test`))).length,
      0,
    );

    // Same email is still a uniqueness conflict (unchanged).
    const sameEmail = await post({ userName: admin.email, aivoRole: "TEACHER" });
    assert.equal(sameEmail.statusCode, 409, sameEmail.body);

    // A fresh identity is still created, and another tenant's externalId is
    // not a collision here.
    const other = await newTenant(db, "SCIM Collision Other");
    const otherToken = await issueToken(db, other.id);
    const elsewhere = await app.inject({
      method: "POST",
      url: "/scim/v2/Users",
      headers: scimHeaders(otherToken),
      payload: { schemas: [USER_SCHEMA], userName: `elsewhere-${stamp}@scim.test`, externalId: ext, aivoRole: "TEACHER" },
    });
    assert.equal(elsewhere.statusCode, 201, elsewhere.body);

    // Concurrent creates of one externalId under different emails.
    await Promise.all(Array.from({ length: 6 }, () => db.execute(sql`select pg_sleep(0.05)`)));
    const raceExt = `race-ext-${stamp}`;
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        post({ userName: `race-${i}-${stamp}@scim.test`, externalId: raceExt, aivoRole: "TEACHER" }),
      ),
    );
    const codes = results.map((r) => r.statusCode).sort();
    assert.deepEqual(codes, [201, 409, 409, 409, 409, 409], JSON.stringify(codes));
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.externalId, raceExt)));
    assert.equal(rows.length, 1, "one account per externalId");
  } finally {
    await teardown(app, db);
  }
});

/**
 * Run `request` while another transaction holds the user's row lock, and let
 * that transaction change the row before it commits. The request has passed
 * the route's unlocked read of the OLD row and is parked on the row lock
 * when the change lands: only a refusal re-decided under the lock can stop
 * it. `pg_blocking_pids` proves the request is waiting on THIS transaction
 * before the change is written.
 */
async function raceAgainstRowChange<T>(
  db: any,
  userId: string,
  change: Record<string, unknown>,
  request: () => Promise<T>,
): Promise<T> {
  const { users } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { pending } = await db.transaction(async (tx: any) => {
    const pidRows: any = await tx.execute(sql`select pg_backend_pid() as pid`);
    const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    const parked = request();
    for (let attempt = 0; ; attempt += 1) {
      const rows: any = await db.execute(
        sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
      );
      if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
      if (attempt > 200) throw new Error("the request never reached the user row lock");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await tx.update(users).set(change).where(eq(users.id, userId));
    // Wrapped so the transaction commits instead of awaiting the request.
    return { pending: parked };
  });
  return pending;
}

test("SCIM Users: a write parked on the user row lock is re-decided against the changed row", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Locked Recheck");
    const token = await issueToken(db, tenant.id);
    const { mkUser, mkSession, sessionCount, readUser, auditCount } = await scimFixtures(db, tenant.id);
    const patch = (id: string, Operations: unknown[]) =>
      app.inject({
        method: "PATCH",
        url: `/scim/v2/Users/${id}`,
        headers: scimHeaders(token),
        payload: { schemas: [PATCH_OP], Operations } as any,
      });

    // Promoted to platform staff while the IdP's deactivation waits for the
    // row: the route read a TEACHER, the write must still refuse staff.
    const promoted = await mkUser("TEACHER");
    await mkSession(promoted.id);
    const lateOff = await raceAgainstRowChange(db, promoted.id, { role: "SUPPORT" }, () =>
      patch(promoted.id, [{ op: "replace", value: { active: false } }]),
    );
    assert.equal(lateOff.statusCode, 403, lateOff.body);
    const staff = await readUser(promoted.id);
    assert.equal(staff.role, "SUPPORT");
    assert.equal(staff.deactivatedAt, null, "staff are never deactivated by an IdP");
    assert.equal(await sessionCount(promoted.id), 1, "staff sessions untouched");
    assert.equal(await auditCount(promoted.id, "SCIM_USER_PATCHED"), 0);

    // Turned into a child's account while a re-role waits (IX04).
    const child = await mkUser("TEACHER");
    const lateRole = await raceAgainstRowChange(db, child.id, { role: "LEARNER" }, () =>
      patch(child.id, [{ op: "replace", path: "aivoRole", value: "DISTRICT_ADMIN" }]),
    );
    assert.equal(lateRole.statusCode, 400, lateRole.body);
    assert.match(lateRole.body, /mutability/);
    assert.equal((await readUser(child.id)).role, "LEARNER", "a child's account is never re-roled into staff");

    // Moved out of the token's tenant while a PUT waits: no longer a target.
    const other = await newTenant(db, "SCIM Locked Recheck Other");
    const moved = await mkUser("TEACHER");
    const latePut = await raceAgainstRowChange(db, moved.id, { tenantId: other.id }, () =>
      app.inject({
        method: "PUT",
        url: `/scim/v2/Users/${moved.id}`,
        headers: scimHeaders(token),
        payload: { schemas: [USER_SCHEMA], userName: `taken-${moved.email}`, active: false },
      }),
    );
    assert.equal(latePut.statusCode, 404, latePut.body);
    const elsewhere = await readUser(moved.id);
    assert.equal(elsewhere.email, moved.email, "another tenant's account is never written");
    assert.equal(elsewhere.deactivatedAt, null);

    // The same wait with NO authority change goes through.
    const steady = await mkUser("TEACHER");
    await mkSession(steady.id);
    const ok = await raceAgainstRowChange(db, steady.id, { name: "Renamed Meanwhile" }, () =>
      patch(steady.id, [{ op: "replace", value: { active: false } }]),
    );
    assert.equal(ok.statusCode, 200, ok.body);
    assert.ok((await readUser(steady.id)).deactivatedAt);
    assert.equal(await sessionCount(steady.id), 0);
  } finally {
    await teardown(app, db);
  }
});

// ---------------------------------------------------------------------------
// A user write that fails for a reason that is not a refusal answers a
// generic 500 from inside the route, so the service's error handler (the
// only place such a failure was ever logged) never sees it — and Fastify
// runs with `logger: false` here, which makes `req.log` a silent no-op. The
// failure must still reach operators: one counted, PII-free report.
// ---------------------------------------------------------------------------

/** identity_scim_user_write_failed_total{operation,sqlstate} from the registry export. */
async function scimWriteFailures(operation: string, sqlstate: string): Promise<number> {
  const { exportMetrics } = await import("@aivo/observability");
  const line = exportMetrics()
    .split("\n")
    .find(
      (l) =>
        l.startsWith("identity_scim_user_write_failed_total{") &&
        l.includes(`operation="${operation}"`) &&
        l.includes(`sqlstate="${sqlstate}"`),
    );
  return line ? Number(line.slice(line.lastIndexOf(" ") + 1)) : 0;
}

test("SCIM Users: a failed (non-refused) user write is reported to operators, once per failure, with no statement text", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const tenant = await newTenant(db, "SCIM Failure Report");
    const token = await issueToken(db, tenant.id);
    const { mkUser } = await scimFixtures(db, tenant.id);
    // admin_audit_log.ip_address is varchar(45): the append fails with
    // SQLSTATE 22001 (string_data_right_truncation), with no mocking.
    const unauditable = { "x-forwarded-for": "f".repeat(80) };
    const teacher = await mkUser("TEACHER");

    const attempts: Array<[string, () => Promise<{ statusCode: number; body: string }>]> = [
      [
        "patch",
        () =>
          app.inject({
            method: "PATCH",
            url: `/scim/v2/Users/${teacher.id}`,
            headers: scimHeaders(token, unauditable),
            payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", value: { active: false } }] },
          }),
      ],
      [
        "replace",
        () =>
          app.inject({
            method: "PUT",
            url: `/scim/v2/Users/${teacher.id}`,
            headers: scimHeaders(token, unauditable),
            payload: { schemas: [USER_SCHEMA], userName: teacher.email, displayName: "Unaudited" },
          }),
      ],
      [
        "deactivate",
        () =>
          app.inject({
            method: "DELETE",
            url: `/scim/v2/Users/${teacher.id}`,
            headers: { authorization: `Bearer ${token}`, ...unauditable },
          }),
      ],
      [
        "create",
        () =>
          app.inject({
            method: "POST",
            url: "/scim/v2/Users",
            headers: scimHeaders(token, unauditable),
            payload: { schemas: [USER_SCHEMA], userName: `unreported-${Date.now()}@scim.test`, aivoRole: "TEACHER" },
          }),
      ],
    ];
    for (const [operation, send] of attempts) {
      const before = await scimWriteFailures(operation, "22001");
      const res = await send();
      assert.equal(res.statusCode, 500, `${operation}: ${res.body}`);
      assert.equal(await scimWriteFailures(operation, "22001"), before + 1, `${operation}: one report per failed write`);
    }

    // A refusal is an answer, not a failure: it is never counted.
    const staff = await mkUser("SUPPORT");
    const refusedBefore = (await import("@aivo/observability")).exportMetrics();
    const refused = await app.inject({
      method: "PATCH",
      url: `/scim/v2/Users/${staff.id}`,
      headers: scimHeaders(token),
      payload: { schemas: [PATCH_OP], Operations: [{ op: "replace", value: { active: false } }] },
    });
    assert.equal(refused.statusCode, 403, refused.body);
    const conflict = await app.inject({
      method: "POST",
      url: "/scim/v2/Users",
      headers: scimHeaders(token),
      payload: { schemas: [USER_SCHEMA], userName: teacher.email, aivoRole: "TEACHER" },
    });
    assert.equal(conflict.statusCode, 409, conflict.body);
    const failureLines = (text: string) =>
      text.split("\n").filter((l) => l.startsWith("identity_scim_user_write_failed_total{")).sort();
    assert.deepEqual(
      failureLines((await import("@aivo/observability")).exportMetrics()),
      failureLines(refusedBefore),
      "refusals do not move the failure counter",
    );
  } finally {
    await teardown(app, db);
  }
});

test("describeScimUserWriteFailure: picked fields only — never the driver's message, detail or parameters", async () => {
  const { describeScimUserWriteFailure } = await import("../src/lib/scim-user-write");
  // The shape a failed drizzle query throws: the wrapper's message quotes the
  // statement and its parameters; the driver error underneath carries the
  // SQLSTATE plus a `detail` that can quote the offending row.
  const driver = Object.assign(new Error('duplicate key value violates unique constraint "users_pkey"'), {
    name: "PostgresError",
    code: "23505",
    detail: "Key (email)=(someone.real@district.example) already exists.",
    table_name: "users",
    column_name: "email",
    constraint_name: "users_pkey",
    routine: "_bt_check_unique",
  });
  const wrapped = Object.assign(
    new Error('Failed query: insert into "users" ("email") values ($1)\nparams: someone.real@district.example'),
    { name: "DrizzleQueryError", cause: driver },
  );
  const fields = describeScimUserWriteFailure(wrapped);
  assert.deepEqual(fields, {
    errorName: "DrizzleQueryError",
    sqlstate: "23505",
    routine: "_bt_check_unique",
    table: "users",
    column: "email",
    constraint: "users_pkey",
  });
  assert.equal(/someone\.real|Failed query|insert into|already exists/.test(JSON.stringify(fields)), false);

  // A bare driver error, a non-database error and junk all stay bounded.
  assert.equal(describeScimUserWriteFailure(driver).sqlstate, "23505");
  assert.deepEqual(describeScimUserWriteFailure(new TypeError("x is not a function: secret@district.example")), {
    errorName: "TypeError",
    sqlstate: "none",
    routine: null,
    table: null,
    column: null,
    constraint: null,
  });
  for (const junk of [null, undefined, "boom", 7, { code: "not a sqlstate; drop table" }, { cause: "nope" }]) {
    const described = describeScimUserWriteFailure(junk);
    assert.equal(described.sqlstate, "none", `junk ${JSON.stringify(junk)}`);
    assert.equal(described.errorName, "Error");
  }
  // A wrapper class that keeps the generic `name` is reported by its class.
  class QueryWrapperError extends Error {}
  assert.equal(describeScimUserWriteFailure(new QueryWrapperError("Failed query: select 1")).errorName, "QueryWrapperError");
  // Identifier fields are schema names only: anything else is dropped.
  const hostile = describeScimUserWriteFailure({
    name: "PostgresError; a@b.example",
    code: "22001",
    table_name: "users; select",
    column_name: "e mail",
    constraint_name: "x".repeat(200),
    routine: 42,
  });
  assert.deepEqual(hostile, {
    errorName: "Error",
    sqlstate: "22001",
    routine: null,
    table: null,
    column: null,
    constraint: null,
  });
});
