import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "../../services/identity-svc/node_modules/fastify/fastify.js";
import { eq } from "../../imported-packages/db/node_modules/drizzle-orm/index.js";
import {
  createDb, users, sessions, tenants, scimTokens, userRoles, tenantMemberships,
  installPlatformAuthority,
  delegatedAdminGrants, adminAuditLog,
} from "../../imported-packages/db/src/index.ts";
import { signJWT, verifyJWT, Permission } from "../../imported-packages/security/src/index.ts";
import { registerScimRoutes } from "../../services/identity-svc/src/routes/scim.ts";
import { scimUserPatch } from "../../services/identity-svc/src/lib/scim-user-command.ts";
import { commitScimUserPatch } from "../../services/identity-svc/src/lib/scim-user-write.ts";
import { applyUserUpsert, applyUserDeactivate } from "../../services/identity-svc/src/services/roster-core.ts";
import { mutateLegacyCustomerUser } from "../../services/identity-svc/src/lib/legacy-user-mutation.ts";
import { registerAdminGrantRoutes } from "../../services/identity-svc/src/routes/admin-grants.ts";
import { loadActiveGrants, requestHasPermission } from "../../services/identity-svc/src/lib/permissions.ts";
import { platformRuntime, serviceDatabaseUrl } from "../platform-runtime.mjs";

Object.assign(process.env, platformRuntime());

// Inject only an audit-insert failure, keeping actual SQL/savepoints for all
// business writes. No shared database trigger or real account is changed.
function rejectAuditWrites(handle: any): any {
  return new Proxy(handle, {
    get(target, key) {
      if (key === "transaction") return (work: any) => target.transaction((tx: any) => work(rejectAuditWrites(tx)));
      if (key === "insert") return (table: any) => {
        if (table === adminAuditLog) throw new Error("injected_audit_failure");
        return target.insert(table);
      };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

test("SCIM compiles all attributes before applying, refusing unsupported and malformed commands", () => {
  const enterprise = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";
  const patch = scimUserPatch([{ op: "Replace", value: {
    active: "False", userName: " NEW@EXAMPLE.TEST ", [enterprise]: { department: "TEACHER" },
  } }]);
  assert.ok(patch.deactivatedAt instanceof Date);
  assert.equal(patch.email, "new@example.test");
  assert.equal(patch.role, "TEACHER");
  for (const operations of [
    [], [{ op: "replace", path: "active", value: "no" }],
    [{ op: "replace", path: "unknown", value: true }],
    [{ op: "replace", value: { displayName: "Valid", aivoRole: "PLATFORM_ADMIN" } }],
    [{ op: "remove", path: "userName" }],
  ]) assert.throws(() => scimUserPatch(operations));
});

test("native session, workspace and additional-role authority use current DB state (rollback fixtures)", async () => {
  const db = createDb(serviceDatabaseUrl(process.env.DATABASE_URL));
  const rollback = new Error("rollback");
  try {
    await db.transaction(async tx => {
      installPlatformAuthority(tx as any);
      const [home, workspace] = await tx.insert(tenants).values([
        { name: "Authority fixture home" }, { name: "Authority fixture workspace" },
      ]).returning();
      const [user] = await tx.insert(users).values({
        name: "Authority fixture", tenantId: home.id, role: "TEACHER",
      }).returning();
      const [session] = await tx.insert(sessions).values({
        userId: user.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60000),
      }).returning();
      const [extra] = await tx.insert(userRoles).values([
        { userId: user.id, tenantId: home.id, role: "CAREGIVER" },
        { userId: user.id, tenantId: home.id, role: "SUPPORT" },
      ]).returning();
      const claims = { sub: user.id, sid: session.id, tenantId: home.id, role: user.role,
        availableRoles: ["TEACHER", "CAREGIVER", "SUPPORT", "PLATFORM_ADMIN"] };
      const token = await signJWT(claims);
      assert.deepEqual((await verifyJWT<any>(token)).availableRoles, ["TEACHER", "CAREGIVER"]);
      await tx.delete(userRoles).where(eq(userRoles.id, extra.id));
      assert.deepEqual((await verifyJWT<any>(token)).availableRoles, ["TEACHER"]);
      const [membership] = await tx.insert(tenantMemberships).values({
        userId: user.id, tenantId: workspace.id, role: "DISTRICT_ADMIN",
      }).returning();
      const workspaceToken = await signJWT({ ...claims, tenantId: workspace.id, role: "DISTRICT_ADMIN" });
      assert.equal((await verifyJWT<any>(workspaceToken)).tenantId, workspace.id);
      await tx.update(tenantMemberships).set({ status: "revoked" }).where(eq(tenantMemberships.id, membership.id));
      await assert.rejects(() => verifyJWT(workspaceToken), /membership.*revoked/);
      await tx.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
      await assert.rejects(() => verifyJWT(token), /revoked/);
      await tx.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      await tx.delete(sessions).where(eq(sessions.id, session.id));
      await assert.rejects(() => verifyJWT(token), /revoked/);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await (db as any).$client.end({ timeout: 2 });
  }
});

test("legacy customer mutation aliases reject staff and ungoverned identity moves; safe DTO and revocation", async () => {
  const db = createDb(serviceDatabaseUrl(process.env.DATABASE_URL));
  const rollback = new Error("rollback");
  try {
    await db.transaction(async tx => {
      installPlatformAuthority(tx as any);
      const [tenant] = await tx.insert(tenants).values({ name: "Legacy fixture" }).returning();
      const [actor, customer] = await tx.insert(users).values([
        { name: "Staff fixture", role: "PLATFORM_ADMIN" },
        { name: "Customer fixture", role: "TEACHER", tenantId: tenant.id,
          email: "legacy@example.test", emailVerified: true, passwordHash: "fixture-not-a-password" },
      ]).returning();
      const actorClaims = { sub: actor.id, role: actor.role };
      for (const action of ["update", "deactivate", "reactivate", "reset-password"] as const) {
        await assert.rejects(() => mutateLegacyCustomerUser(tx, {
          id: actor.id, actor: actorClaims, action, patch: { name: "Not authorized" },
        }), /managed_operator_lifecycle_required/);
      }
      for (const patch of [{ role: "SUPPORT" }, { tenantId: crypto.randomUUID() }, { passwordHash: "not-allowed" }]) {
        await assert.rejects(() => mutateLegacyCustomerUser(tx, {
          id: customer.id, actor: actorClaims, action: "update", patch,
        }), /governed_identity_change_required|unsupported_user_field/);
      }
      await assert.rejects(() => mutateLegacyCustomerUser(rejectAuditWrites(tx), {
        id: customer.id, actor: actorClaims, action: "update", patch: { name: "Must roll back" },
      }), /injected_audit_failure/);
      const [unchanged] = await tx.select().from(users).where(eq(users.id, customer.id));
      assert.equal(unchanged.name, customer.name);
      const [session] = await tx.insert(sessions).values({
        userId: customer.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60000),
      }).returning();
      const token = await signJWT({ sub: customer.id, role: customer.role, tenantId: tenant.id, sid: session.id });
      const changed = await mutateLegacyCustomerUser(tx, {
        id: customer.id, actor: actorClaims, action: "update", patch: { email: "next-legacy@example.test" },
      });
      assert.equal(changed.email, "next-legacy@example.test");
      assert.equal(changed.emailVerified, false);
      assert.equal(changed.passwordHash, undefined);
      assert.equal(changed.totpSecretEncrypted, undefined);
      await assert.rejects(() => verifyJWT(token), /revoked/);
      await mutateLegacyCustomerUser(tx, {
        id: customer.id, actor: actorClaims, action: "reset-password", patch: { passwordHash: "new-fixture-hash" },
      });
      const [reset] = await tx.select().from(users).where(eq(users.id, customer.id));
      assert.equal(reset.mustChangePassword, true);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await (db as any).$client.end({ timeout: 2 });
  }
});

test("delegated grant writes and revocations are audited atomically, with current-request enforcement", async () => {
  const db = createDb(serviceDatabaseUrl(process.env.DATABASE_URL));
  const rollback = new Error("rollback");
  try {
    await db.transaction(async tx => {
      installPlatformAuthority(tx as any);
      const [tenant] = await tx.insert(tenants).values({ name: "Grant fixture" }).returning();
      const [actor, customer] = await tx.insert(users).values([
        { name: "Grantor fixture", role: "PLATFORM_ADMIN" },
        { name: "Grantee fixture", role: "TEACHER", tenantId: tenant.id },
      ]).returning();
      const [session] = await tx.insert(sessions).values({
        userId: actor.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60000),
      }).returning();
      const token = await signJWT({ sub: actor.id, sid: session.id, role: actor.role, tenantId: null });
      const app = Fastify();
      app.decorate("db", tx);
      await registerAdminGrantRoutes(app as any);
      const headers = { authorization: `Bearer ${token}` };
      const command = { userId: customer.id, permission: Permission.TenantRead, scopeType: "tenant" };
      let grantId: string;
      try {
        let response = await app.inject({ method: "POST", url: "/api/admin/grants", headers, payload: command });
        assert.equal(response.statusCode, 201, response.body);
        grantId = response.json().grant.id;
        const customerClaims = { role: customer.role, tenantId: tenant.id, permissions: [] };
        assert.equal(requestHasPermission(customerClaims, Permission.TenantRead,
          await loadActiveGrants(tx, { userId: customer.id, tenantId: tenant.id })), true);
        response = await app.inject({ method: "POST", url: "/api/admin/grants", headers, payload: command });
        assert.equal(response.statusCode, 409);
        response = await app.inject({
          method: "DELETE", url: `/api/admin/grants/${grantId}`, headers, payload: { reason: "Fixture revocation" },
        });
        assert.equal(response.statusCode, 200, response.body);
        assert.equal(requestHasPermission(customerClaims, Permission.TenantRead,
          await loadActiveGrants(tx, { userId: customer.id, tenantId: tenant.id })), false);
        response = await app.inject({
          method: "DELETE", url: `/api/admin/grants/${grantId}`, headers, payload: { reason: "Fixture retry" },
        });
        assert.equal(response.json().alreadyRevoked, true);
      } finally { await app.close(); }
      const failureApp = Fastify();
      failureApp.decorate("db", rejectAuditWrites(tx));
      await registerAdminGrantRoutes(failureApp as any);
      try {
        const response = await failureApp.inject({ method: "POST", url: "/api/admin/grants", headers, payload: command });
        assert.equal(response.statusCode, 500);
        const grants = await tx.select().from(delegatedAdminGrants)
          .where(eq(delegatedAdminGrants.userId, customer.id));
        assert.equal(grants.length, 1);
        assert.ok(grants[0].revokedAt);
      } finally { await failureApp.close(); }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally { await (db as any).$client.end({ timeout: 2 }); }
});

test("SCIM user verbs enforce staff/child boundaries and invalidate native bearers; failed audit rolls back", async () => {
  const db = createDb(serviceDatabaseUrl(process.env.DATABASE_URL));
  const rollback = new Error("rollback");
  try {
    await db.transaction(async tx => {
      installPlatformAuthority(tx as any);
      const [tenant] = await tx.insert(tenants).values({ name: "SCIM fixture" }).returning();
      const secret = crypto.randomBytes(32).toString("hex");
      const [scimToken] = await tx.insert(scimTokens).values({
        tenantId: tenant.id, tokenHash: crypto.createHash("sha256").update(secret).digest("hex"),
        name: "SCIM fixture", prefix: "fixture",
      }).returning();
      const [staff, child, teacher] = await tx.insert(users).values([
        { tenantId: tenant.id, name: "Staff fixture", role: "SUPPORT", email: "staff@example.test" },
        { tenantId: tenant.id, name: "Child fixture", role: "LEARNER", email: "child@example.test" },
        { tenantId: tenant.id, name: "Teacher fixture", role: "TEACHER",
          email: "teacher@example.test", emailVerified: true },
      ]).returning();
      const [session] = await tx.insert(sessions).values({
        userId: teacher.id, refreshToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + 60000),
      }).returning();
      const token = await signJWT({ sub: teacher.id, sid: session.id, role: teacher.role, tenantId: tenant.id });
      const app = Fastify();
      app.decorate("db", tx);
      await registerScimRoutes(app as any);
      const headers = { authorization: `Bearer ${secret}`, "content-type": "application/scim+json" };
      try {
        for (const user of [staff, child]) {
          for (const method of ["PUT", "PATCH", "DELETE"] as const) {
            const response = await app.inject({
              method, url: `/scim/v2/Users/${user.id}`, headers,
              ...(method === "DELETE" ? {} : { payload: method === "PUT" ? { active: false }
                : { Operations: [{ op: "replace", path: "active", value: false }] } }),
            });
            assert.ok([403, 409].includes(response.statusCode), `${method}: ${response.body}`);
          }
          assert.equal((await applyUserUpsert(tx, { tenantId: tenant.id,
            email: user.email!, name: "Changed", role: "TEACHER",
            provisionedBy: "scim" })).ok, false);
          // A by-id deactivate is also protected in the common roster owner.
          assert.equal((await applyUserDeactivate(tx, { tenantId: tenant.id, userId: user.id })).ok, false);
        }
        let query = await app.inject({
          method: "GET", url: "/scim/v2/Users?filter=unknown%20eq%20%22x%22", headers,
        });
        assert.equal(query.statusCode, 400, query.body);
        assert.equal(query.json().scimType, "invalidFilter");
        query = await app.inject({
          method: "GET",
          url: `/scim/v2/Users?filter=${encodeURIComponent('userName eq "staff@example.test" or userName eq "child@example.test" and active eq false')}`,
          headers,
        });
        assert.equal(query.statusCode, 200, query.body);
        assert.equal(query.json().totalResults, 1, "AND binds before OR");
        assert.equal(query.json().Resources[0].id, staff.id);
        query = await app.inject({ method: "GET", url: "/scim/v2/Users?count=0", headers });
        assert.equal(query.statusCode, 200, query.body);
        assert.equal(query.json().totalResults, 3);
        assert.deepEqual(query.json().Resources, []);
        const auditFailure = new Error("audit fixture failure");
        await assert.rejects(() => commitScimUserPatch(tx, teacher as any, { email: "next@example.test" },
          async () => { throw auditFailure; }), error => error === auditFailure);
        const [unchanged] = await tx.select().from(users).where(eq(users.id, teacher.id));
        assert.equal(unchanged.email, teacher.email);
        assert.equal((await verifyJWT<any>(token)).sub, teacher.id);
        const response = await app.inject({
          method: "PATCH", url: `/scim/v2/Users/${teacher.id}`, headers,
          payload: { Operations: [{ op: "replace", value: { userName: "next@example.test", active: false } }] },
        });
        assert.equal(response.statusCode, 200, response.body);
        assert.equal(response.json().active, false);
        await assert.rejects(() => verifyJWT(token), /revoked/);
        const [changed] = await tx.select().from(users).where(eq(users.id, teacher.id));
        assert.equal(changed.emailVerified, false);
        assert.equal(response.json().passwordHash, undefined);
        await assert.rejects(() => commitScimUserPatch(tx, teacher as any, { name: "Stale" }, async () => {}), /changed/);
        const created = await app.inject({
          method: "POST", url: "/scim/v2/Users", headers,
          payload: { userName: "created@example.test", displayName: "Created fixture", aivoRole: "TEACHER" },
        });
        assert.equal(created.statusCode, 201, created.body);
        const createdId = created.json().id;
        const replaced = await app.inject({
          method: "PUT", url: `/scim/v2/Users/${createdId}`, headers,
          payload: { userName: "created@example.test", displayName: "Replaced fixture",
            "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User": { department: "THERAPIST" } },
        });
        assert.equal(replaced.statusCode, 200, replaced.body);
        assert.equal(replaced.json().aivoRole, "THERAPIST");
        const deleted = await app.inject({ method: "DELETE", url: `/scim/v2/Users/${createdId}`, headers });
        assert.equal(deleted.statusCode, 204, deleted.body);
        const [deactivated] = await tx.select().from(users).where(eq(users.id, createdId));
        assert.ok(deactivated.deactivatedAt);
        await tx.update(scimTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(scimTokens.id, scimToken.id));
        query = await app.inject({ method: "GET", url: "/scim/v2/Users", headers });
        assert.equal(query.statusCode, 401);
        await tx.update(scimTokens).set({ expiresAt: null, scope: "groups" }).where(eq(scimTokens.id, scimToken.id));
        query = await app.inject({ method: "GET", url: "/scim/v2/Users", headers });
        assert.equal(query.statusCode, 403);
      } finally {
        await app.close();
      }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await (db as any).$client.end({ timeout: 2 });
  }
});
