/**
 * Additional-role management (/api/admin/users/:userId/roles) — allow / deny
 * regression against the real routes and real Postgres.
 *
 * Pins:
 *   - a grant or revoke that changes the role set deletes the account's
 *     sessions and writes exactly one audit row, in one transaction; a
 *     repeat grant and a revoke of a role that is not held write nothing;
 *   - an account whose primary role is a platform operator role is refused
 *     as a target on POST and on DELETE (409
 *     managed_operator_lifecycle_required); a platform operator role is
 *     never granted as an additional role; one a customer account already
 *     holds can still be revoked;
 *   - the existing authorization (tenancy, RBAC) answers first and is
 *     unchanged;
 *   - an audit-append failure rolls the user_roles write and the session
 *     revocation back;
 *   - a grant or revoke parked on the user row lock is re-decided against the
 *     row as it is once the lock is granted (a concurrent promotion to
 *     platform staff or tenant move refuses it, 409 user_changed).
 *
 * The RBAC v2 paths are exercised by flipping
 * ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 (read at call time) and always
 * restoring it. Skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const drizzle = await import("drizzle-orm");
  const { signJWT, ADMIN_ENTERPRISE } = await import("@aivo/security");
  const { registerUserRoleRoutes } = await import("../src/routes/user-roles.js");

  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerUserRoleRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const mkTenant = async (label: string) => {
    const [t] = await db
      .insert(dbm.tenants)
      .values({ name: `${label} ${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    return t;
  };
  const tenant = await mkTenant("User Roles Tenant");
  const otherTenant = await mkTenant("User Roles Other");

  const mkUser = async (role: string, opts: { tenantId?: string | null } = {}) => {
    const [u] = await db
      .insert(dbm.users)
      .values({
        email: `roles-${role.toLowerCase()}-${stamp}-${crypto.randomBytes(2).toString("hex")}@aivo.test`,
        name: `${role} ${stamp}`,
        role,
        tenantId: opts.tenantId === undefined ? tenant.id : opts.tenantId,
        passwordHash: HASH,
      } as any)
      .returning();
    return u;
  };
  const mkSession = async (userId: string) => {
    await db.insert(dbm.sessions).values({
      userId,
      refreshToken: crypto.randomBytes(24).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
  };
  const sessionCount = async (userId: string) =>
    (await db.select().from(dbm.sessions).where(drizzle.eq(dbm.sessions.userId, userId))).length;
  const extraRoles = async (userId: string): Promise<string[]> =>
    (await db.select().from(dbm.userRoles).where(drizzle.eq(dbm.userRoles.userId, userId)))
      .map((r: any) => r.role)
      .sort();
  const auditCount = async (userId: string, action: string) =>
    (
      await db
        .select()
        .from(dbm.adminAuditLog)
        .where(
          drizzle.and(
            drizzle.eq(dbm.adminAuditLog.resourceId, userId),
            drizzle.eq(dbm.adminAuditLog.action, action),
          ),
        )
    ).length;

  const bearer = async (actor: any, claims: Record<string, unknown> = {}) => ({
    authorization: `Bearer ${await signJWT({
      sub: actor.id,
      role: actor.role,
      email: actor.email,
      tenantId: actor.tenantId ?? undefined,
      ...claims,
    } as any)}`,
  });
  const grant = async (actor: any, userId: string, role: string, claims: Record<string, unknown> = {}) =>
    app.inject({
      method: "POST",
      url: `/api/admin/users/${userId}/roles`,
      headers: await bearer(actor, claims),
      payload: { role },
    });
  const revoke = async (actor: any, userId: string, role: string, claims: Record<string, unknown> = {}) =>
    app.inject({
      method: "DELETE",
      url: `/api/admin/users/${userId}/roles/${role}`,
      headers: await bearer(actor, claims),
    });
  const withRbacV2 = async <T>(on: boolean, fn: () => Promise<T>): Promise<T> => {
    const prev = ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2;
    ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 = on;
    try {
      return await fn();
    } finally {
      ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 = prev;
    }
  };

  const districtAdmin = await mkUser("DISTRICT_ADMIN");
  const platformAdmin = await mkUser("PLATFORM_ADMIN", { tenantId: null });

  return {
    app,
    db,
    dbm,
    tenant,
    otherTenant,
    districtAdmin,
    platformAdmin,
    mkUser,
    mkSession,
    sessionCount,
    extraRoles,
    auditCount,
    grant,
    revoke,
    withRbacV2,
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "grant / revoke: a real change revokes sessions and audits once; a repeat grant and a revoke of an unheld role write nothing",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, mkUser, mkSession, sessionCount, extraRoles, auditCount, grant, revoke } = ctx;
    try {
      await ctx.withRbacV2(false, async () => {
        const parent = await mkUser("PARENT");
        await mkSession(parent.id);
        await mkSession(parent.id);

        const granted = await grant(districtAdmin, parent.id, "therapist");
        assert.equal(granted.statusCode, 201, granted.body);
        assert.deepEqual(granted.json(), { userId: parent.id, role: "THERAPIST", granted: true });
        assert.deepEqual(await extraRoles(parent.id), ["THERAPIST"]);
        assert.equal(await sessionCount(parent.id), 0, "tokens with the old availableRoles are revoked");
        assert.equal(await auditCount(parent.id, "ROLE_GRANTED"), 1);

        // Repeat: idempotent, and NOT a change — a fresh session survives.
        await mkSession(parent.id);
        const repeat = await grant(districtAdmin, parent.id, "THERAPIST");
        assert.equal(repeat.statusCode, 201, repeat.body);
        assert.deepEqual(await extraRoles(parent.id), ["THERAPIST"]);
        assert.equal(await sessionCount(parent.id), 1, "a no-op grant logs nobody out");
        assert.equal(await auditCount(parent.id, "ROLE_GRANTED"), 1, "a no-op grant is not audited as a grant");

        // Revoking a role that is not held: nothing to revoke, nothing audited.
        const unheld = await revoke(districtAdmin, parent.id, "CAREGIVER");
        assert.equal(unheld.statusCode, 200, unheld.body);
        assert.equal(await sessionCount(parent.id), 1);
        assert.equal(await auditCount(parent.id, "ROLE_REVOKED"), 0, "a no-op revoke used to write ROLE_REVOKED");

        const revoked = await revoke(districtAdmin, parent.id, "THERAPIST");
        assert.equal(revoked.statusCode, 200, revoked.body);
        assert.deepEqual(revoked.json(), { userId: parent.id, role: "THERAPIST", revoked: true });
        assert.deepEqual(await extraRoles(parent.id), []);
        assert.equal(await sessionCount(parent.id), 0, "tokens still carrying the role are revoked");
        assert.equal(await auditCount(parent.id, "ROLE_REVOKED"), 1);

        // The primary role is still not grantable as an extra.
        const primary = await grant(districtAdmin, parent.id, "PARENT");
        assert.equal(primary.statusCode, 409, primary.body);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "platform staff are never a grant or revoke target; existing authorization answers first",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, tenant, otherTenant, districtAdmin, platformAdmin } = ctx;
    const { mkUser, mkSession, sessionCount, extraRoles, auditCount, grant, revoke } = ctx;
    try {
      await ctx.withRbacV2(false, async () => {
        for (const role of ["SUPPORT", "FINANCE", "SECURITY", "PLATFORM_ADMIN"]) {
          // A staff account that carries this tenant's id, holding a stray
          // extra role from before this rule.
          const staff = await mkUser(role);
          await mkSession(staff.id);
          await db.insert(dbm.userRoles).values({ userId: staff.id, tenantId: tenant.id, role: "CAREGIVER" } as any);

          for (const actor of [districtAdmin, platformAdmin]) {
            const granted = await grant(actor, staff.id, "TEACHER");
            assert.equal(granted.statusCode, 409, `${role} grant by ${actor.role}: ${granted.body}`);
            assert.equal(granted.json().code, "managed_operator_lifecycle_required");
            const revoked = await revoke(actor, staff.id, "CAREGIVER");
            assert.equal(revoked.statusCode, 409, `${role} revoke by ${actor.role}: ${revoked.body}`);
            assert.equal(revoked.json().code, "managed_operator_lifecycle_required");
          }
          assert.deepEqual(await extraRoles(staff.id), ["CAREGIVER"], `${role}: role set untouched`);
          assert.equal(await sessionCount(staff.id), 1, `${role}: sessions untouched`);
          assert.equal(await auditCount(staff.id, "ROLE_GRANTED"), 0);
          assert.equal(await auditCount(staff.id, "ROLE_REVOKED"), 0);
        }

        // Authorization still answers first: an admin who may not manage the
        // account gets 403, never the 409 that would reveal a staff account.
        const foreignStaff = await mkUser("SUPPORT", { tenantId: otherTenant.id });
        const tenantless = await mkUser("SUPPORT", { tenantId: null });
        for (const target of [foreignStaff, tenantless]) {
          assert.equal((await grant(districtAdmin, target.id, "TEACHER")).statusCode, 403);
          assert.equal((await revoke(districtAdmin, target.id, "TEACHER")).statusCode, 403);
        }
        const foreignParent = await mkUser("PARENT", { tenantId: otherTenant.id });
        assert.equal((await grant(districtAdmin, foreignParent.id, "TEACHER")).statusCode, 403);
        const teacher = await mkUser("TEACHER");
        const parent = await mkUser("PARENT");
        assert.equal((await grant(teacher, parent.id, "CAREGIVER")).statusCode, 403, "not an admin role");
        assert.deepEqual(await extraRoles(parent.id), []);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "a platform operator role is never granted as an additional role; one a customer account holds can still be revoked",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, tenant, platformAdmin, districtAdmin } = ctx;
    const { mkUser, mkSession, sessionCount, extraRoles, auditCount, grant, revoke } = ctx;
    try {
      await ctx.withRbacV2(true, async () => {
        const teacher = await mkUser("TEACHER");
        await mkSession(teacher.id);

        // PLATFORM_ADMIN passes every authorization check under RBAC v2 —
        // the refusal is the rule itself, not a missing permission.
        for (const role of ["SUPPORT", "MARKETING", "SALES", "DEVOPS", "ENGINEERING", "SECURITY"]) {
          const res = await grant(platformAdmin, teacher.id, role);
          assert.equal(res.statusCode, 409, `${role}: ${res.body}`);
          assert.equal(res.json().code, "managed_operator_lifecycle_required");
        }
        // Operator roles that were never in the grantable set stay a 400.
        for (const role of ["PLATFORM_ADMIN", "FINANCE", "CUSTOMER_CARE"]) {
          assert.equal((await grant(platformAdmin, teacher.id, role)).statusCode, 400, role);
        }
        // A district admin was never authorized to hand these out.
        assert.equal((await grant(districtAdmin, teacher.id, "SUPPORT")).statusCode, 403);
        assert.deepEqual(await extraRoles(teacher.id), []);
        assert.equal(await sessionCount(teacher.id), 1);

        // A customer role is still grantable by the platform admin.
        const ok = await grant(platformAdmin, teacher.id, "CAREGIVER");
        assert.equal(ok.statusCode, 201, ok.body);

        // Cleanup path: a platform role a customer account already holds
        // (granted before this rule) can be taken away.
        await db.insert(dbm.userRoles).values({ userId: teacher.id, tenantId: tenant.id, role: "SUPPORT" } as any);
        await mkSession(teacher.id);
        const cleaned = await revoke(platformAdmin, teacher.id, "SUPPORT");
        assert.equal(cleaned.statusCode, 200, cleaned.body);
        assert.deepEqual(await extraRoles(teacher.id), ["CAREGIVER"]);
        assert.equal(await sessionCount(teacher.id), 0);
        assert.equal(await auditCount(teacher.id, "ROLE_REVOKED"), 1);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "an audit-append failure rolls back the role change and the session revocation; concurrent grants write one row",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, districtAdmin, mkUser, mkSession, sessionCount, extraRoles, auditCount, grant, revoke } = ctx;
    const { sql } = await import("drizzle-orm");
    try {
      await ctx.withRbacV2(false, async () => {
        // admin_audit_log.actor_email is varchar(255): an over-long actor
        // email makes the append itself fail, with no mocking.
        const unauditable = { email: `${"r".repeat(300)}@aivo.test` };
        const parent = await mkUser("PARENT");
        await mkSession(parent.id);

        const failedGrant = await grant(districtAdmin, parent.id, "THERAPIST", unauditable);
        assert.equal(failedGrant.statusCode, 500, failedGrant.body);
        assert.deepEqual(await extraRoles(parent.id), [], "the user_roles insert was rolled back");
        assert.equal(await sessionCount(parent.id), 1, "the session revocation was rolled back");

        assert.equal((await grant(districtAdmin, parent.id, "THERAPIST")).statusCode, 201);
        await mkSession(parent.id);
        const failedRevoke = await revoke(districtAdmin, parent.id, "THERAPIST", unauditable);
        assert.equal(failedRevoke.statusCode, 500, failedRevoke.body);
        assert.deepEqual(await extraRoles(parent.id), ["THERAPIST"], "the role is still held");
        assert.equal(await sessionCount(parent.id), 1);
        assert.equal(await auditCount(parent.id, "ROLE_REVOKED"), 0);

        // Concurrent identical grants: one row, one audit row.
        await Promise.all(Array.from({ length: 6 }, () => db.execute(sql`select pg_sleep(0.05)`)));
        const other = await mkUser("PARENT");
        const results = await Promise.all(
          Array.from({ length: 6 }, () => grant(districtAdmin, other.id, "CAREGIVER")),
        );
        assert.ok(results.every((r) => r.statusCode === 201), JSON.stringify(results.map((r) => r.body)));
        assert.deepEqual(await extraRoles(other.id), ["CAREGIVER"]);
        assert.equal(await auditCount(other.id, "ROLE_GRANTED"), 1);
      });
    } finally {
      await teardown(app, db);
    }
  },
);

/**
 * Run `request` while another transaction holds the user's row lock, and let
 * that transaction change the row before it commits. The request has passed
 * every unlocked pre-check against the OLD row and is parked on the row lock
 * when the change lands: only a decision re-made under the lock can refuse
 * it. `pg_blocking_pids` proves the request is waiting on THIS transaction
 * before the change is written.
 */
async function raceAgainstRowChange<T>(
  ctx: { db: any; dbm: any },
  userId: string,
  change: Record<string, unknown>,
  request: () => Promise<T>,
): Promise<T> {
  const { eq, sql } = await import("drizzle-orm");
  const { db, dbm } = ctx;
  const { pending } = await db.transaction(async (tx: any) => {
    const pidRows: any = await tx.execute(sql`select pg_backend_pid() as pid`);
    const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
    await tx.select({ id: dbm.users.id }).from(dbm.users).where(eq(dbm.users.id, userId)).for("update");
    const parked = request();
    for (let attempt = 0; ; attempt += 1) {
      const rows: any = await db.execute(
        sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
      );
      if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
      if (attempt > 200) throw new Error("the request never reached the user row lock");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    await tx.update(dbm.users).set(change).where(eq(dbm.users.id, userId));
    // Wrapped so the transaction commits instead of awaiting the request.
    return { pending: parked };
  });
  return pending;
}

test(
  "a grant or revoke parked on the user row lock is re-decided against the changed row",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, tenant, otherTenant, districtAdmin } = ctx;
    const { mkUser, mkSession, sessionCount, extraRoles, auditCount, grant, revoke } = ctx;
    try {
      await ctx.withRbacV2(false, async () => {
        // Promoted to platform staff while the grant waits for the row: the
        // checks that authorized the request no longer describe the account.
        const promoted = await mkUser("PARENT");
        await mkSession(promoted.id);
        const lateGrant = await raceAgainstRowChange(ctx, promoted.id, { role: "SUPPORT" }, () =>
          grant(districtAdmin, promoted.id, "THERAPIST"),
        );
        assert.equal(lateGrant.statusCode, 409, lateGrant.body);
        assert.equal(lateGrant.json().code, "user_changed");
        assert.deepEqual(await extraRoles(promoted.id), [], "no additional role on what is now a staff account");
        assert.equal(await sessionCount(promoted.id), 1);
        assert.equal(await auditCount(promoted.id, "ROLE_GRANTED"), 0);

        // Moved to another tenant while a revoke waits: the actor no longer
        // manages the account.
        const moved = await mkUser("PARENT");
        await db.insert(dbm.userRoles).values({ userId: moved.id, tenantId: tenant.id, role: "CAREGIVER" } as any);
        await mkSession(moved.id);
        const lateRevoke = await raceAgainstRowChange(ctx, moved.id, { tenantId: otherTenant.id }, () =>
          revoke(districtAdmin, moved.id, "CAREGIVER"),
        );
        assert.equal(lateRevoke.statusCode, 409, lateRevoke.body);
        assert.equal(lateRevoke.json().code, "user_changed");
        assert.deepEqual(await extraRoles(moved.id), ["CAREGIVER"], "the role set is untouched");
        assert.equal(await sessionCount(moved.id), 1);
        assert.equal(await auditCount(moved.id, "ROLE_REVOKED"), 0);

        // The same wait with NO change to the account goes through.
        const steady = await mkUser("PARENT");
        const ok = await raceAgainstRowChange(ctx, steady.id, { name: "Renamed Meanwhile" }, () =>
          grant(districtAdmin, steady.id, "THERAPIST"),
        );
        assert.equal(ok.statusCode, 201, ok.body);
        assert.deepEqual(await extraRoles(steady.id), ["THERAPIST"]);
      });
    } finally {
      await teardown(app, db);
    }
  },
);
