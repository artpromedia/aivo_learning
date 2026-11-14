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
