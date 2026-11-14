/**
 * Delegated-admin RBAC v2 — grant management API + route-level NEGATIVE
 * authorization tests (DB-backed; skips when DATABASE_URL is unset, same as
 * the other identity-svc integration suites).
 *
 * Proves, against the real routes + real Postgres:
 *   - flag ON: a role lacking a permission with NO grant → 403;
 *     with a valid scoped grant → 200; after revocation → 403 using the
 *     SAME session token; expired grant → 403; cross-scope (school X grant
 *     used on school Y) → 403; school-scoped grant never satisfies a
 *     district-wide check → 403.
 *   - flag OFF: legacy coarse role gating preserved (positive + negative).
 *   - grant API: escalation blocked (grantor must hold the permission at an
 *     equal-or-wider scope), permission validated against the registry
 *     (wildcard not grantable), revocation idempotent with reason, revoked
 *     history retained in GET, every mutation appends admin_audit_log.
 *
 * The ADMIN_ENTERPRISE flag object resolves env at import time; tests flip
 * enforcement by mutating ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 (the
 * routes read the property at call time) and ALWAYS restore it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP_DB = !process.env.DATABASE_URL;

const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    tenants,
    users,
    schools,
    schoolAdminAssignments,
    delegatedAdminGrants,
    adminAuditLog,
    districtAdminInvites,
  } = await import("@aivo/db");
  const { signJWT, ADMIN_ENTERPRISE } = await import("@aivo/security");
  const { registerAdminGrantRoutes } = await import("../src/routes/admin-grants.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");
  const { registerUserRoleRoutes } = await import("../src/routes/user-roles.js");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictInvitationRoutes } = await import(
    "../src/routes/district-invitations.js"
  );

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerAdminGrantRoutes(app);
  await registerSchoolRoutes(app);
  await registerUserRoleRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Grants Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [otherTenant] = await db
    .insert(tenants)
    .values({ name: `Grants Other ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [schoolX] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `School X ${stamp}` } as any)
    .returning();
  const [schoolY] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `School Y ${stamp}` } as any)
    .returning();
  const [foreignSchool] = await db
    .insert(schools)
    .values({ tenantId: otherTenant.id, name: `Foreign School ${stamp}` } as any)
    .returning();

  const mkUser = async (role: string, opts: { schoolId?: string; tenantId?: string | null } = {}) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `grants-${role.toLowerCase()}-${stamp}-${crypto.randomBytes(2).toString("hex")}@aivo.test`,
        name: `${role} ${stamp}`,
        role,
        tenantId: opts.tenantId === undefined ? tenant.id : opts.tenantId,
        schoolId: opts.schoolId ?? null,
        passwordHash: HASH,
      } as any)
      .returning();
    return u;
  };

  const districtAdmin = await mkUser("DISTRICT_ADMIN");
  // SPED_LEAD: legacy pin on school X + a durable assignment for school Y so
  // the ROLE gate admits them to both schools; permissions decide the rest.
  const sped = await mkUser("SPED_LEAD", { schoolId: schoolX.id });
  await db.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: sped.id,
    schoolId: schoolY.id,
    role: "SPED_LEAD",
    assignedBy: districtAdmin.id,
  } as any);
  const teacher = await mkUser("TEACHER", { schoolId: schoolX.id });
  const support = await mkUser("SUPPORT", { tenantId: null });
  const parent = await mkUser("PARENT");

  const token = async (user: any, extra: Record<string, unknown> = {}) =>
    signJWT({
      sub: user.id,
      role: user.role,
      email: user.email,
      tenantId: user.tenantId ?? undefined,
      schoolId: user.schoolId ?? undefined,
      ...extra,
    } as any);

  const authHeaders = async (user: any, extra: Record<string, unknown> = {}) => ({
    authorization: `Bearer ${await token(user, extra)}`,
    "content-type": "application/json",
  });

  return {
    app,
    db,
    ADMIN_ENTERPRISE,
    tenant,
    otherTenant,
    schoolX,
    schoolY,
    foreignSchool,
    districtAdmin,
    sped,
    teacher,
    support,
    parent,
    authHeaders,
    tables: { delegatedAdminGrants, adminAuditLog, districtAdminInvites, users },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

type Ctx = Awaited<ReturnType<typeof bootstrap>>;

async function withFlag<T>(ctx: Ctx, on: boolean, fn: () => Promise<T>): Promise<T> {
  const prev = ctx.ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2;
  ctx.ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 = on;
  try {
    return await fn();
  } finally {
    ctx.ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 = prev;
  }
}

async function createGrant(
  ctx: Ctx,
  actor: any,
  body: Record<string, unknown>,
  extraClaims: Record<string, unknown> = {},
) {
  return ctx.app.inject({
    method: "POST",
    url: "/api/admin/grants",
    headers: await ctx.authHeaders(actor, extraClaims),
    payload: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// Route enforcement: school scope (flag ON) — deny, allow, revoke, expire,
// cross-scope — then legacy behavior with the flag OFF.
// ---------------------------------------------------------------------------

test(
  "school routes, flag ON: no grant → 403; school-X grant → 200 on X, 403 on Y; revocation immediate; expiry honored; flag OFF legacy preserved",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, sped, districtAdmin, schoolX, schoolY, authHeaders, tables } = ctx;
    try {
      // The SAME session token is reused across the whole scenario — grant
      // resolution must never stick to a session.
      const spedHeadersX = await authHeaders(sped);
      const spedHeadersY = { ...spedHeadersX };

      await withFlag(ctx, true, async () => {
        // (1) Role admitted (SPED_LEAD is on the school-admin gate) but the
        // SPED_LEAD matrix lacks staff:read and there is no grant → 403.
        const denied = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: spedHeadersX,
        });
        assert.equal(denied.statusCode, 403, denied.body);

        // (2) District admin delegates staff:read scoped to SCHOOL X ONLY.
        const created = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(created.statusCode, 201, created.body);
        const grantId = JSON.parse(created.body).grant.id;

        // ... the create is audited (actor, target, permission, scope).
        const { eq } = await import("drizzle-orm");
        const auditRows = await db
          .select()
          .from(tables.adminAuditLog)
          .where(eq(tables.adminAuditLog.resourceId, grantId));
        assert.equal(auditRows.length, 1, "grant create appends exactly one audit row");
        assert.equal(auditRows[0].action, "PERMISSION_GRANTED");
        assert.equal(auditRows[0].actorId, districtAdmin.id);
        assert.equal(auditRows[0].onBehalfOfId, sped.id);
        assert.equal((auditRows[0].details as any).permission, "staff:read");
        assert.equal((auditRows[0].details as any).scopeId, schoolX.id);

        // (3) Same token, same route → now 200 for school X.
        const allowed = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: spedHeadersX,
        });
        assert.equal(allowed.statusCode, 200, allowed.body);

        // (4) CROSS-SCOPE: school Y (role gate admits via the durable
        // assignment) but the grant covers X only → 403.
        const crossScope = await app.inject({
          method: "GET",
          url: `/api/school/teachers?schoolId=${schoolY.id}`,
          headers: spedHeadersY,
        });
        assert.equal(crossScope.statusCode, 403, "school X grant must not authorize school Y");

        // (5) Revoke → SAME session token is 403 on the very next request.
        const revoke = await app.inject({
          method: "DELETE",
          url: `/api/admin/grants/${grantId}`,
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({ reason: "delegation window over" }),
        });
        assert.equal(revoke.statusCode, 200, revoke.body);
        assert.equal(JSON.parse(revoke.body).revoked, true);

        const afterRevoke = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: spedHeadersX,
        });
        assert.equal(afterRevoke.statusCode, 403, "revocation must take effect immediately");

        // ... the revoke is audited with the reason.
        const revokeAudits = await db
          .select()
          .from(tables.adminAuditLog)
          .where(eq(tables.adminAuditLog.resourceId, grantId));
        const revokeRow = revokeAudits.find((r: any) => r.action === "PERMISSION_GRANT_REVOKED");
        assert.ok(revokeRow, "revocation appends an audit row");
        assert.equal((revokeRow!.details as any).reason, "delegation window over");

        // (6) EXPIRED grant → 403. Seeded directly (the API refuses to mint
        // already-expired grants).
        await db.insert(tables.delegatedAdminGrants).values({
          tenantId: ctx.tenant.id,
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
          grantedBy: districtAdmin.id,
          expiresAt: new Date(Date.now() - 60_000),
        } as any);
        const expired = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: spedHeadersX,
        });
        assert.equal(expired.statusCode, 403, "an expired grant authorizes nothing");
      });

      // (7) Flag OFF — legacy coarse role gating, both directions:
      await withFlag(ctx, false, async () => {
        // positive: SPED_LEAD passes the role gate and the permission layer
        // is inert (today's behavior).
        const legacyOk = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: spedHeadersX,
        });
        assert.equal(legacyOk.statusCode, 200, legacyOk.body);

        // negative: a TEACHER is still rejected by the coarse role gate.
        const legacyDenied = await app.inject({
          method: "GET",
          url: "/api/school/teachers",
          headers: await authHeaders(ctx.teacher),
        });
        assert.equal(legacyDenied.statusCode, 403);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Route enforcement: district scope (flag ON) — reduced token bag, grant
// union, and school-scoped-grant-cannot-widen.
// ---------------------------------------------------------------------------

test(
  "district routes, flag ON: reduced token bag → 403; district-scoped grant → 200; school-scoped grant never widens to district; flag OFF legacy preserved",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, schoolX, authHeaders } = ctx;
    try {
      // A DISTRICT_ADMIN whose token permission bag was narrowed to
      // school:read only (the bag wins over the matrix when present).
      const narrowClaims = { permissions: ["school:read"] };

      await withFlag(ctx, true, async () => {
        const denied = await app.inject({
          method: "GET",
          url: "/api/district/invitations",
          headers: await authHeaders(districtAdmin, narrowClaims),
        });
        assert.equal(denied.statusCode, 403, denied.body);

        // A SCHOOL-scoped district:read grant must NOT satisfy the
        // district-wide check...
        const schoolScoped = await createGrant(ctx, districtAdmin, {
          userId: districtAdmin.id,
          permission: "district:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(schoolScoped.statusCode, 201, schoolScoped.body);
        const stillDenied = await app.inject({
          method: "GET",
          url: "/api/district/invitations",
          headers: await authHeaders(districtAdmin, narrowClaims),
        });
        assert.equal(
          stillDenied.statusCode,
          403,
          "a school-pinned grant must not authorize a district-wide read",
        );

        // ...but a DISTRICT-scoped grant does.
        const districtScoped = await createGrant(ctx, districtAdmin, {
          userId: districtAdmin.id,
          permission: "district:read",
          scopeType: "district",
        });
        assert.equal(districtScoped.statusCode, 201, districtScoped.body);
        const allowed = await app.inject({
          method: "GET",
          url: "/api/district/invitations",
          headers: await authHeaders(districtAdmin, narrowClaims),
        });
        assert.equal(allowed.statusCode, 200, allowed.body);
      });

      await withFlag(ctx, false, async () => {
        // flag OFF positive: the same narrowed token sails through (legacy
        // gating is role-based only).
        const legacyOk = await app.inject({
          method: "GET",
          url: "/api/district/invitations",
          headers: await authHeaders(districtAdmin, narrowClaims),
        });
        assert.equal(legacyOk.statusCode, 200, legacyOk.body);

        // flag OFF negative: a SPED_LEAD still cannot reach district routes.
        const legacyDenied = await app.inject({
          method: "GET",
          url: "/api/district/invitations",
          headers: await authHeaders(sped),
        });
        assert.equal(legacyDenied.statusCode, 403);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Grant API: escalation blocked, validation, idempotent revoke, history.
// ---------------------------------------------------------------------------

test(
  "grant API: grantor without the permission cannot grant (escalation blocked, incl. narrower-scope holders)",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, support, sped, schoolX } = ctx;
    try {
      await withFlag(ctx, true, async () => {
        // SUPPORT (platform staff) holds user:read but NOT school:write.
        const supportAttempt = await createGrant(ctx, support, {
          userId: sped.id,
          permission: "school:write",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(supportAttempt.statusCode, 403, supportAttempt.body);

        // DISTRICT_ADMIN's matrix lacks staff:provision → cannot delegate it.
        const adminAttempt = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:provision",
          scopeType: "district",
        });
        assert.equal(adminAttempt.statusCode, 403, adminAttempt.body);

        // A grantor whose ONLY authority is a school-X-scoped grant cannot
        // mint a DISTRICT-wide grant of that permission (narrow ⊄ wide)...
        const seeded = await createGrant(ctx, districtAdmin, {
          userId: districtAdmin.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(seeded.statusCode, 201, seeded.body);
        const narrowClaims = { permissions: ["school:read"] };
        const widen = await createGrant(
          ctx,
          districtAdmin,
          { userId: sped.id, permission: "staff:read", scopeType: "district" },
          narrowClaims,
        );
        assert.equal(widen.statusCode, 403, "narrower holder must not mint wider grants");

        // ...but CAN re-delegate at the equal (school X) scope.
        const equalScope = await createGrant(
          ctx,
          districtAdmin,
          { userId: sped.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id },
          narrowClaims,
        );
        assert.equal(equalScope.statusCode, 201, equalScope.body);

        // The wildcard is never grantable, even by a PLATFORM-grade actor.
        const wildcard = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "*",
          scopeType: "district",
        });
        assert.equal(wildcard.statusCode, 400);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: validation — unknown permission, bad scope type, foreign school, past expiry, duplicate active grant, teacher guard",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, teacher, foreignSchool, schoolX } = ctx;
    try {
      await withFlag(ctx, true, async () => {
        const unknown = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "not:a-permission",
          scopeType: "district",
        });
        assert.equal(unknown.statusCode, 400);

        const badScope = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "galaxy",
        });
        assert.equal(badScope.statusCode, 400);

        // school scope pointing at ANOTHER tenant's school → 404, no grant.
        const foreign = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: foreignSchool.id,
        });
        assert.equal(foreign.statusCode, 404);

        const pastExpiry = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        });
        assert.equal(pastExpiry.statusCode, 400);

        // duplicate ACTIVE grant → 409 (unique active tuple).
        const first = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(first.statusCode, 201, first.body);
        const dup = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(dup.statusCode, 409);

        // the grant management API itself is RBAC'd: a TEACHER can't touch it.
        const teacherAttempt = await createGrant(ctx, teacher, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(teacherAttempt.statusCode, 403);
        const teacherList = await ctx.app.inject({
          method: "GET",
          url: "/api/admin/grants",
          headers: await ctx.authHeaders(teacher),
        });
        assert.equal(teacherList.statusCode, 403);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: revoke requires a reason, is idempotent, re-grant works, and history (incl. revoked) is listed",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, schoolX, authHeaders } = ctx;
    try {
      await withFlag(ctx, true, async () => {
        const created = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(created.statusCode, 201, created.body);
        const grantId = JSON.parse(created.body).grant.id;

        // reason is mandatory on the FIRST revoke.
        const noReason = await app.inject({
          method: "DELETE",
          url: `/api/admin/grants/${grantId}`,
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({}),
        });
        assert.equal(noReason.statusCode, 400);

        const revoke = await app.inject({
          method: "DELETE",
          url: `/api/admin/grants/${grantId}`,
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({ reason: "least privilege review" }),
        });
        assert.equal(revoke.statusCode, 200, revoke.body);
        assert.equal(JSON.parse(revoke.body).alreadyRevoked, false);

        // idempotent second revoke → 200, no tombstone rewrite, no reason needed.
        const again = await app.inject({
          method: "DELETE",
          url: `/api/admin/grants/${grantId}`,
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({}),
        });
        assert.equal(again.statusCode, 200, again.body);
        assert.equal(JSON.parse(again.body).alreadyRevoked, true);
        assert.equal(JSON.parse(again.body).grant.revokeReason, "least privilege review");

        // revoked history retained + re-grant allowed after revocation.
        const regrant = await createGrant(ctx, districtAdmin, {
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
        });
        assert.equal(regrant.statusCode, 201, regrant.body);

        const list = await app.inject({
          method: "GET",
          url: `/api/admin/grants?userId=${sped.id}&scope=school:${schoolX.id}`,
          headers: await authHeaders(districtAdmin),
        });
        assert.equal(list.statusCode, 200, list.body);
        const grants = JSON.parse(list.body).grants;
        assert.equal(grants.length, 2, "revoked history row + active re-grant");
        const revokedRow = grants.find((g: any) => g.id === grantId);
        assert.equal(revokedRow.status, "revoked");
        assert.equal(revokedRow.revokeReason, "least privilege review");
        assert.equal(revokedRow.revokedBy, districtAdmin.id);
        assert.ok(grants.some((g: any) => g.status === "active"));

        // unknown grant id → 404; malformed id → 400.
        const missing = await app.inject({
          method: "DELETE",
          url: "/api/admin/grants/00000000-0000-4000-8000-000000000000",
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({ reason: "x" }),
        });
        assert.equal(missing.statusCode, 404);
        const malformed = await app.inject({
          method: "DELETE",
          url: "/api/admin/grants/not-a-uuid",
          headers: await authHeaders(districtAdmin),
          payload: JSON.stringify({ reason: "x" }),
        });
        assert.equal(malformed.statusCode, 400);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: tenancy — a district admin cannot manage another tenant's users or read their grant history",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, otherTenant } = ctx;
    try {
      const { users } = await import("@aivo/db");
      const [foreignUser] = await db
        .insert(users)
        .values({
          email: `grants-foreign-${Date.now()}@aivo.test`,
          name: "Foreign Admin",
          role: "SCHOOL_ADMIN",
          tenantId: otherTenant.id,
          passwordHash: HASH,
        } as any)
        .returning();

      await withFlag(ctx, true, async () => {
        const crossTenant = await createGrant(ctx, districtAdmin, {
          userId: foreignUser.id,
          permission: "school:read",
          scopeType: "district",
        });
        assert.equal(crossTenant.statusCode, 403, "cross-tenant grant creation must be refused");

        // Listing is pinned to the caller's tenant — ?tenantId is ignored
        // for non-platform roles.
        const list = await app.inject({
          method: "GET",
          url: `/api/admin/grants?tenantId=${otherTenant.id}`,
          headers: await ctx.authHeaders(districtAdmin),
        });
        assert.equal(list.statusCode, 200);
        assert.equal(JSON.parse(list.body).tenantId, ctx.tenant.id);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// user-roles route: RoleGrant now resolves through the grant union too.
// ---------------------------------------------------------------------------

test(
  "user-roles, flag ON: actor without role:grant → 403; district-scoped role:grant delegation → 201; flag OFF legacy grant path preserved",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, parent, authHeaders } = ctx;
    try {
      // Token bag narrowed: user:read only — no role:grant.
      const narrowClaims = { permissions: ["user:read"] };

      await withFlag(ctx, true, async () => {
        const denied = await app.inject({
          method: "POST",
          url: `/api/admin/users/${parent.id}/roles`,
          headers: await authHeaders(districtAdmin, narrowClaims),
          payload: JSON.stringify({ role: "THERAPIST" }),
        });
        assert.equal(denied.statusCode, 403, denied.body);

        // Delegate role:grant at district scope, then the same narrowed
        // token may grant roles.
        const delegation = await createGrant(ctx, districtAdmin, {
          userId: districtAdmin.id,
          permission: "role:grant",
          scopeType: "district",
        });
        assert.equal(delegation.statusCode, 201, delegation.body);

        const allowed = await app.inject({
          method: "POST",
          url: `/api/admin/users/${parent.id}/roles`,
          headers: await authHeaders(districtAdmin, narrowClaims),
          payload: JSON.stringify({ role: "THERAPIST" }),
        });
        assert.equal(allowed.statusCode, 201, allowed.body);
      });

      await withFlag(ctx, false, async () => {
        // Legacy path: role-based check only (no permission bag involved).
        const legacy = await app.inject({
          method: "POST",
          url: `/api/admin/users/${parent.id}/roles`,
          headers: await authHeaders(districtAdmin, narrowClaims),
          payload: JSON.stringify({ role: "CAREGIVER" }),
        });
        assert.equal(legacy.statusCode, 201, legacy.body);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

// ---------------------------------------------------------------------------
// Grant authority invariants: platform staff are never grant subjects,
// revocation needs the permission at the grant's scope, creation and
// revocation are atomic with their audit row, and concurrent requests are
// decided one at a time.
// ---------------------------------------------------------------------------

async function grantRows(ctx: Ctx, userId: string) {
  const { eq } = await import("drizzle-orm");
  return ctx.db
    .select()
    .from(ctx.tables.delegatedAdminGrants)
    .where(eq(ctx.tables.delegatedAdminGrants.userId, userId));
}

async function grantAudit(ctx: Ctx, grantId: string, action: string) {
  const { and, eq } = await import("drizzle-orm");
  return ctx.db
    .select()
    .from(ctx.tables.adminAuditLog)
    .where(and(eq(ctx.tables.adminAuditLog.resourceId, grantId), eq(ctx.tables.adminAuditLog.action, action)));
}

async function revokeGrant(ctx: Ctx, actor: any, grantId: string, reason: string, claims: Record<string, unknown> = {}) {
  return ctx.app.inject({
    method: "DELETE",
    url: `/api/admin/grants/${grantId}`,
    headers: await ctx.authHeaders(actor, claims),
    payload: JSON.stringify({ reason }),
  });
}

test(
  "grant API: platform staff are never grant subjects, whoever asks",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, tenant, tables } = ctx;
    try {
      const mkStaff = async (role: string) => {
        const [u] = await db
          .insert(tables.users)
          .values({
            email: `grants-staff-${role.toLowerCase()}-${crypto.randomBytes(4).toString("hex")}@aivo.test`,
            name: `Staff ${role}`,
            role,
            tenantId: tenant.id,
            passwordHash: HASH,
          } as any)
          .returning();
        return u;
      };
      const platformAdmin = await mkStaff("PLATFORM_ADMIN");

      for (const role of ["SUPPORT", "FINANCE", "SECURITY", "PLATFORM_ADMIN"]) {
        const staff = await mkStaff(role);
        for (const actor of [districtAdmin, platformAdmin]) {
          const res = await createGrant(ctx, actor, {
            userId: staff.id,
            permission: "school:read",
            scopeType: "district",
          });
          assert.equal(res.statusCode, 409, `${role} by ${actor.role}: ${res.body}`);
          assert.equal(JSON.parse(res.body).code, "managed_operator_lifecycle_required");
        }
        assert.equal((await grantRows(ctx, staff.id)).length, 0, `${role}: no grant row`);
      }

      // A customer admin in the same tenant is still grantable.
      const ok = await createGrant(ctx, platformAdmin, {
        userId: ctx.sped.id,
        permission: "school:read",
        scopeType: "district",
      });
      assert.equal(ok.statusCode, 201, ok.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: revoke needs the permission at the grant's scope — a narrower holder or a non-holder is refused and nothing changes",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, teacher, schoolX, schoolY } = ctx;
    try {
      await withFlag(ctx, true, async () => {
        const mk = async (userId: string, scope: Record<string, unknown>) => {
          const res = await createGrant(ctx, districtAdmin, { userId, permission: "staff:read", ...scope });
          assert.equal(res.statusCode, 201, res.body);
          return JSON.parse(res.body).grant;
        };
        // The narrowed actor's ONLY authority over staff:read is a school-X grant.
        await mk(districtAdmin.id, { scopeType: "school", scopeId: schoolX.id });
        const atX = await mk(sped.id, { scopeType: "school", scopeId: schoolX.id });
        const atY = await mk(sped.id, { scopeType: "school", scopeId: schoolY.id });
        const districtWide = await mk(teacher.id, { scopeType: "district" });
        const narrow = { permissions: ["school:read"] };

        for (const [grant, label] of [
          [atY, "another school"],
          [districtWide, "the whole district"],
        ] as const) {
          const refused = await revokeGrant(ctx, districtAdmin, grant.id, "not mine to take", narrow);
          assert.equal(refused.statusCode, 403, `${label}: ${refused.body}`);
          const [row] = (await grantRows(ctx, grant.userId)).filter((g: any) => g.id === grant.id);
          assert.equal(row.revokedAt, null, `${label}: still active`);
          assert.equal((await grantAudit(ctx, grant.id, "PERMISSION_GRANT_REVOKED")).length, 0);
        }

        // An actor who does not hold the permission at all: tenant management
        // alone no longer revokes.
        const nonHolder = await revokeGrant(ctx, districtAdmin, atY.id, "no authority", {
          permissions: ["user:read"],
        });
        assert.equal(nonHolder.statusCode, 403, nonHolder.body);

        // Equal scope is allowed.
        const allowed = await revokeGrant(ctx, districtAdmin, atX.id, "school X is mine", narrow);
        assert.equal(allowed.statusCode, 200, allowed.body);
        assert.equal(JSON.parse(allowed.body).alreadyRevoked, false);

        // The full static matrix still revokes anything in the tenant.
        const full = await revokeGrant(ctx, districtAdmin, districtWide.id, "district admin cleanup");
        assert.equal(full.statusCode, 200, full.body);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: concurrent identical grants yield one 201 and 409s; concurrent revokes write one tombstone and one audit row",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, schoolY } = ctx;
    const { sql } = await import("drizzle-orm");
    try {
      // Open the pool's connections first so the requests really overlap.
      await Promise.all(Array.from({ length: 6 }, () => db.execute(sql`select pg_sleep(0.05)`)));
      const body = { userId: sped.id, permission: "staff:read", scopeType: "school", scopeId: schoolY.id };
      const created = await Promise.all(Array.from({ length: 6 }, () => createGrant(ctx, districtAdmin, body)));
      const codes = created.map((r) => r.statusCode).sort();
      assert.deepEqual(codes, [201, 409, 409, 409, 409, 409], JSON.stringify(created.map((r) => r.body)));
      const rows = (await grantRows(ctx, sped.id)).filter((g: any) => g.scopeId === schoolY.id);
      assert.equal(rows.length, 1, "one grant row");
      assert.equal((await grantAudit(ctx, rows[0].id, "PERMISSION_GRANTED")).length, 1);

      const revoked = await Promise.all(
        Array.from({ length: 6 }, () => revokeGrant(ctx, districtAdmin, rows[0].id, "concurrent cleanup")),
      );
      assert.ok(revoked.every((r) => r.statusCode === 200), JSON.stringify(revoked.map((r) => r.body)));
      const first = revoked.filter((r) => JSON.parse(r.body).alreadyRevoked === false);
      assert.equal(first.length, 1, "exactly one request performed the revocation");
      assert.equal((await grantAudit(ctx, rows[0].id, "PERMISSION_GRANT_REVOKED")).length, 1, "one audit row");

      const repeat = await revokeGrant(ctx, districtAdmin, rows[0].id, "again");
      assert.equal(repeat.statusCode, 200);
      assert.equal(JSON.parse(repeat.body).alreadyRevoked, true);
      assert.equal((await grantAudit(ctx, rows[0].id, "PERMISSION_GRANT_REVOKED")).length, 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: an audit-append failure leaves no grant row and no revocation tombstone",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, schoolX } = ctx;
    try {
      // admin_audit_log.actor_email is varchar(255): an over-long actor email
      // makes the append itself fail, with no mocking.
      const unauditable = { email: `${"g".repeat(300)}@aivo.test` };
      const body = { userId: sped.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id };

      const failed = await createGrant(ctx, districtAdmin, body, unauditable);
      assert.equal(failed.statusCode, 500, failed.body);
      assert.equal((await grantRows(ctx, sped.id)).length, 0, "the grant was rolled back with its audit row");

      const created = await createGrant(ctx, districtAdmin, body);
      assert.equal(created.statusCode, 201, created.body);
      const grantId = JSON.parse(created.body).grant.id;

      const failedRevoke = await revokeGrant(ctx, districtAdmin, grantId, "unaudited", unauditable);
      assert.equal(failedRevoke.statusCode, 500, failedRevoke.body);
      const [row] = await grantRows(ctx, sped.id);
      assert.equal(row.revokedAt, null, "the tombstone was rolled back");
      assert.equal(row.revokeReason, null);
      assert.equal((await grantAudit(ctx, grantId, "PERMISSION_GRANT_REVOKED")).length, 0);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: an expired, un-revoked grant is a 409 with its id (not a constraint error); revoking it frees the capability",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, tenant, schoolX, tables } = ctx;
    try {
      const [expired] = await db
        .insert(tables.delegatedAdminGrants)
        .values({
          tenantId: tenant.id,
          userId: sped.id,
          permission: "staff:read",
          scopeType: "school",
          scopeId: schoolX.id,
          grantedBy: districtAdmin.id,
          expiresAt: new Date(Date.now() - 60_000),
        } as any)
        .returning();
      const body = { userId: sped.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id };

      const blocked = await createGrant(ctx, districtAdmin, body);
      assert.equal(blocked.statusCode, 409, blocked.body);
      assert.equal(JSON.parse(blocked.body).code, "expired_grant_not_revoked");
      assert.equal(JSON.parse(blocked.body).grantId, expired.id);
      assert.equal((await grantRows(ctx, sped.id)).length, 1);

      const cleared = await revokeGrant(ctx, districtAdmin, expired.id, "expired; clearing for re-grant");
      assert.equal(cleared.statusCode, 200, cleared.body);
      const regrant = await createGrant(ctx, districtAdmin, body);
      assert.equal(regrant.statusCode, 201, regrant.body);
    } finally {
      await teardown(app, db);
    }
  },
);

/**
 * Run `request` while another transaction holds the subject's user row lock,
 * and let that transaction change the row before it commits. The request has
 * passed every unlocked pre-check against the OLD row and is parked on the
 * row lock when the change lands: only a decision re-made under the lock can
 * refuse it. `pg_blocking_pids` proves the request is waiting on THIS
 * transaction before the change is written.
 */
async function raceAgainstSubjectChange<T>(
  ctx: Ctx,
  userId: string,
  change: Record<string, unknown>,
  request: () => Promise<T>,
): Promise<T> {
  const { eq, sql } = await import("drizzle-orm");
  const { db, tables } = ctx;
  const { pending } = await db.transaction(async (tx: any) => {
    const pidRows: any = await tx.execute(sql`select pg_backend_pid() as pid`);
    const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
    await tx.select({ id: tables.users.id }).from(tables.users).where(eq(tables.users.id, userId)).for("update");
    const parked = request();
    for (let attempt = 0; ; attempt += 1) {
      const rows: any = await db.execute(
        sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
      );
      if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
      if (attempt > 200) throw new Error("the request never reached the subject row lock");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await tx.update(tables.users).set(change).where(eq(tables.users.id, userId));
    // Wrapped so the transaction commits instead of awaiting the request.
    return { pending: parked };
  });
  return pending;
}

test(
  "grant API: a create parked on the subject row lock is re-decided against the changed row",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, sped, teacher, parent, otherTenant, schoolX } = ctx;
    try {
      // Promoted to platform staff while the create waits: never a subject.
      const promotedBody = { userId: sped.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id };
      const promoted = await raceAgainstSubjectChange(ctx, sped.id, { role: "SUPPORT" }, () =>
        createGrant(ctx, districtAdmin, promotedBody),
      );
      assert.equal(promoted.statusCode, 409, promoted.body);
      assert.equal(JSON.parse(promoted.body).code, "managed_operator_lifecycle_required");
      assert.equal((await grantRows(ctx, sped.id)).length, 0, "no grant on what is now a staff account");

      // Moved to another tenant while the create waits: the tenancy the
      // checks authorized is gone.
      const movedBody = { userId: teacher.id, permission: "staff:read", scopeType: "district" };
      const moved = await raceAgainstSubjectChange(ctx, teacher.id, { tenantId: otherTenant.id }, () =>
        createGrant(ctx, districtAdmin, movedBody),
      );
      assert.equal(moved.statusCode, 409, moved.body);
      assert.equal(JSON.parse(moved.body).code, "user_changed");
      assert.equal((await grantRows(ctx, teacher.id)).length, 0, "no grant minted into the old tenant");

      // The same wait with NO authority change goes through, audited once.
      const steadyBody = { userId: parent.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id };
      const steady = await raceAgainstSubjectChange(ctx, parent.id, { name: "Renamed Meanwhile" }, () =>
        createGrant(ctx, districtAdmin, steadyBody),
      );
      assert.equal(steady.statusCode, 201, steady.body);
      const [row] = await grantRows(ctx, parent.id);
      assert.equal((await grantAudit(ctx, row.id, "PERMISSION_GRANTED")).length, 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "grant API: a create racing an uncommitted grant from a writer that skips the subject lock is a 409 naming the winner, not a 500",
  { skip: SKIP_DB },
  async () => {
    const ctx = await bootstrap();
    const { app, db, tenant, districtAdmin, parent, schoolX, tables } = ctx;
    const { eq, sql } = await import("drizzle-orm");
    try {
      const body = { userId: parent.id, permission: "staff:read", scopeType: "school", scopeId: schoolX.id };
      // A writer that never takes the subject row lock holds an UNCOMMITTED
      // conflicting grant. The route's unlocked pre-read cannot see it. Its
      // insert still holds a FOR KEY SHARE lock on the subject's users row
      // (the grant's foreign key), which conflicts with the route's FOR
      // UPDATE: the create waits, and its re-check under the lock sees the
      // committed winner. Without that re-check it would reach the partial
      // unique index and fail with 23505 (the old 500).
      const { pending, bypassId } = await db.transaction(async (tx: any) => {
        const pidRows: any = await tx.execute(sql`select pg_backend_pid() as pid`);
        const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
        const [bypass] = await tx
          .insert(tables.delegatedAdminGrants)
          .values({
            tenantId: tenant.id,
            userId: parent.id,
            permission: "staff:read",
            scopeType: "school",
            scopeId: schoolX.id,
            grantedBy: districtAdmin.id,
          } as any)
          .returning();
        const parked = createGrant(ctx, districtAdmin, body);
        for (let attempt = 0; ; attempt += 1) {
          const rows: any = await db.execute(
            sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
          );
          if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
          if (attempt > 200) throw new Error("the create never waited on the conflicting grant");
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        return { pending: parked, bypassId: bypass.id as string };
      });
      const res = await pending;
      assert.equal(res.statusCode, 409, res.body);
      assert.equal(JSON.parse(res.body).grantId, bypassId, "the 409 names the grant that won");
      const rows = await grantRows(ctx, parent.id);
      assert.deepEqual(
        rows.map((row: any) => row.id),
        [bypassId],
        "only the winning writer's grant exists",
      );
      // The loser's audit row rolled back with its insert.
      const audits = await db
        .select()
        .from(tables.adminAuditLog)
        .where(eq(tables.adminAuditLog.onBehalfOfId, parent.id));
      assert.equal(
        audits.filter((row: any) => row.action === "PERMISSION_GRANTED").length,
        0,
        "no PERMISSION_GRANTED row for a grant that was never created",
      );
    } finally {
      await teardown(app, db);
    }
  },
);
