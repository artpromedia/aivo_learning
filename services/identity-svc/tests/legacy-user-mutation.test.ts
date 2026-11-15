/**
 * Legacy `/api/admin/users/:id` mutation aliases (PUT, DELETE, reactivate,
 * reset-password) and POST /api/admin/create-team-member — allow / deny
 * regression against the real routes and real Postgres.
 *
 * Pins:
 *   - customer accounts can still be renamed, re-emailed, deactivated,
 *     reactivated and have their password reset;
 *   - a platform-staff target is refused on every verb (409
 *     managed_operator_lifecycle_required) and nothing about it changes;
 *   - a role or tenant move is refused (409
 *     governed_identity_change_required), unknown fields are refused;
 *   - deactivate, reactivate, admin password reset and an email change delete
 *     the account's sessions; an email change clears emailVerified; an admin
 *     reset forces a password change;
 *   - PUT returns a safe projection (no passwordHash);
 *   - an audit-append failure rolls the mutation and the session revocation
 *     back;
 *   - reactivation is step-up gated;
 *   - the aliases serialize on the user row: concurrent deactivations make
 *     one change, and a write parked behind a promotion to platform staff is
 *     decided on the row it finally gets;
 *   - create-team-member never mints platform staff.
 *
 * Skips without DATABASE_URL, like the other identity-svc DB suites.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const dbm = await import("@aivo/db");
  const drizzle = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { registerAdminRoutes } = await import("../src/routes/admin");

  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAdminRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `Legacy Mutation Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (role: string, opts: { tenantId?: string | null } = {}) => {
    const [u] = await db
      .insert(dbm.users)
      .values({
        email: `legacy-${role.toLowerCase()}-${stamp}-${crypto.randomBytes(2).toString("hex")}@aivo.test`,
        name: `${role} ${stamp}`,
        role,
        tenantId: opts.tenantId === undefined ? tenant.id : opts.tenantId,
        passwordHash: HASH,
        emailVerified: true,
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
  const readUser = async (id: string) =>
    (await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, id)))[0];
  const auditFor = async (resourceId: string, action: string) =>
    db
      .select()
      .from(dbm.adminAuditLog)
      .where(
        drizzle.and(
          drizzle.eq(dbm.adminAuditLog.resourceId, resourceId),
          drizzle.eq(dbm.adminAuditLog.action, action),
        ),
      );

  const operator = await mkUser("PLATFORM_ADMIN", { tenantId: null });
  // Bearer only: Fastify refuses an empty body under a JSON content type, and
  // inject() sets the content type itself when a payload object is passed.
  const headers = async (claims: Record<string, unknown> = {}) => ({
    authorization: `Bearer ${await signJWT({
      sub: operator.id,
      role: "PLATFORM_ADMIN",
      email: operator.email,
      ...claims,
    } as any)}`,
  });

  return { app, db, dbm, tenant, operator, mkUser, mkSession, sessionCount, readUser, auditFor, headers };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "PUT alias: customer rename keeps sessions; email change lowercases, clears emailVerified, revokes sessions; safe DTO",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    try {
      const teacher = await mkUser("TEACHER");
      await mkSession(teacher.id);

      const rename = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${teacher.id}`,
        headers: await headers(),
        payload: { name: "  Renamed Teacher  " },
      });
      assert.equal(rename.statusCode, 200, rename.body);
      assert.equal(rename.json().user.name, "Renamed Teacher");
      assert.equal(await sessionCount(teacher.id), 1, "a rename is not an authority change");

      // Re-submitting an address stored in mixed case only normalizes it:
      // not a new sign-in address, so nothing is unverified or signed out.
      const drizzle = await import("drizzle-orm");
      const mixed = `Mixed-${crypto.randomBytes(4).toString("hex")}@Aivo.Test`;
      await db.update(ctx.dbm.users).set({ email: mixed }).where(drizzle.eq(ctx.dbm.users.id, teacher.id));
      const normalize = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${teacher.id}`,
        headers: await headers(),
        payload: { email: mixed },
      });
      assert.equal(normalize.statusCode, 200, normalize.body);
      assert.equal(normalize.json().user.email, mixed.toLowerCase());
      assert.equal(normalize.json().user.emailVerified, true);
      assert.equal(await sessionCount(teacher.id), 1, "case normalization is not an email change");

      const newEmail = `Moved-${crypto.randomBytes(4).toString("hex")}@Aivo.Test`;
      const reEmail = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${teacher.id}`,
        headers: await headers(),
        payload: { email: newEmail },
      });
      assert.equal(reEmail.statusCode, 200, reEmail.body);
      const dto = reEmail.json().user;
      assert.equal(dto.email, newEmail.toLowerCase());
      assert.equal(dto.emailVerified, false);
      assert.equal("passwordHash" in dto, false, "the row is never returned");
      assert.deepEqual(
        Object.keys(dto).sort(),
        ["avatarUrl", "deactivatedAt", "email", "emailVerified", "id", "name", "role", "tenantId", "updatedAt"],
      );

      const after = await readUser(teacher.id);
      assert.equal(after.email, newEmail.toLowerCase());
      assert.equal(after.emailVerified, false);
      assert.equal(after.role, "TEACHER");
      assert.equal(await sessionCount(teacher.id), 0, "sessions under the old address are revoked");

      const audits = await auditFor(teacher.id, "user.updated");
      assert.equal(audits.length, 3);
      const emailAudit = audits.find((a: any) => a.details?.sessionsRevoked === 1);
      assert.deepEqual(emailAudit.details.changed, ["email", "emailVerified"]);
      assert.equal(emailAudit.actorId, ctx.operator.id);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "PUT alias: role / tenant moves are refused 409; unknown, empty and malformed fields are refused 400; nothing changes",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    try {
      const teacher = await mkUser("TEACHER");
      await mkSession(teacher.id);
      const [otherTenant] = await db
        .insert(dbm.tenants)
        .values({ name: `Legacy Mutation Other ${Date.now()}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const put = async (body: Record<string, unknown>) =>
        app.inject({
          method: "PUT",
          url: `/api/admin/users/${teacher.id}`,
          headers: await headers(),
          payload: body,
        });

      for (const body of [
        { role: "PLATFORM_ADMIN" },
        { role: "DISTRICT_ADMIN" },
        { tenantId: otherTenant.id },
        { name: "Legit", role: "SUPPORT" },
        { tenantId: null },
      ]) {
        const res = await put(body);
        assert.equal(res.statusCode, 409, `${JSON.stringify(body)} → ${res.body}`);
        assert.equal(res.json().code, "governed_identity_change_required");
      }

      const cases: Array<[Record<string, unknown>, string]> = [
        [{ passwordHash: "x" }, "unsupported_user_field"],
        [{ name: "Ok", deactivatedAt: null }, "unsupported_user_field"],
        [{ mustChangePassword: false }, "unsupported_user_field"],
        [{}, "empty_user_patch"],
        [{ name: "   " }, "invalid_name"],
        [{ name: 7 }, "invalid_name"],
        [{ email: "not-an-email" }, "invalid_email"],
        [{ avatarUrl: 3 }, "invalid_avatar_url"],
      ];
      for (const [body, code] of cases) {
        const res = await put(body);
        assert.equal(res.statusCode, 400, `${JSON.stringify(body)} → ${res.body}`);
        assert.equal(res.json().code, code);
      }

      const after = await readUser(teacher.id);
      assert.equal(after.role, "TEACHER");
      assert.equal(after.tenantId, teacher.tenantId);
      assert.equal(after.name, teacher.name);
      assert.equal(after.email, teacher.email);
      assert.equal(after.passwordHash, HASH);
      assert.equal(await sessionCount(teacher.id), 1);
      assert.equal((await auditFor(teacher.id, "user.updated")).length, 0, "a refusal writes no audit row");

      const missing = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${crypto.randomUUID()}`,
        headers: await headers(),
        payload: { name: "Nobody" },
      });
      assert.equal(missing.statusCode, 404, missing.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "platform-staff targets are refused on PUT, DELETE, reactivate and reset-password; the account is untouched",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, mkUser, mkSession, sessionCount, readUser, headers } = ctx;
    const drizzle = await import("drizzle-orm");
    try {
      for (const role of ["SUPPORT", "FINANCE", "SECURITY", "PLATFORM_ADMIN"]) {
        const staff = await mkUser(role, { tenantId: null });
        await mkSession(staff.id);
        const suspended = await mkUser(role, { tenantId: null });
        await db
          .update(dbm.users)
          .set({ deactivatedAt: new Date() })
          .where(drizzle.eq(dbm.users.id, suspended.id));

        const attempts = [
          await app.inject({
            method: "PUT",
            url: `/api/admin/users/${staff.id}`,
            headers: await headers(),
            payload: { email: `takeover-${crypto.randomBytes(3).toString("hex")}@aivo.test` },
          }),
          await app.inject({
            method: "DELETE",
            url: `/api/admin/users/${staff.id}`,
            headers: await headers(),
          }),
          await app.inject({
            method: "POST",
            url: `/api/admin/users/${suspended.id}/reactivate`,
            headers: await headers(),
          }),
          await app.inject({
            method: "POST",
            url: `/api/admin/users/${staff.id}/reset-password`,
            headers: await headers(),
          }),
        ];
        for (const res of attempts) {
          assert.equal(res.statusCode, 409, `${role}: ${res.body}`);
          assert.equal(res.json().code, "managed_operator_lifecycle_required");
          assert.equal("temporaryPassword" in res.json(), false);
        }

        const after = await readUser(staff.id);
        assert.equal(after.email, staff.email, `${role}: never re-emailed`);
        assert.equal(after.passwordHash, HASH, `${role}: password untouched`);
        assert.equal(after.mustChangePassword, false);
        assert.equal(after.deactivatedAt, null, `${role}: never deactivated`);
        assert.equal(await sessionCount(staff.id), 1, `${role}: sessions untouched`);
        assert.ok((await readUser(suspended.id)).deactivatedAt, `${role}: never reactivated`);
      }
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "DELETE / reactivate alias: deactivation and reactivation revoke sessions and audit; repeats, self and unknown ids are refused",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, operator, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    try {
      const caregiver = await mkUser("CAREGIVER");
      await mkSession(caregiver.id);
      await mkSession(caregiver.id);

      const off = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${caregiver.id}`,
        headers: await headers(),
      });
      assert.equal(off.statusCode, 200, off.body);
      assert.deepEqual(Object.keys(off.json().user).sort(), ["deactivatedAt", "id"]);
      assert.ok((await readUser(caregiver.id)).deactivatedAt);
      assert.equal(await sessionCount(caregiver.id), 0, "deactivation revokes every session");
      const [offAudit] = await auditFor(caregiver.id, "user.deactivated");
      assert.equal(offAudit.details.sessionsRevoked, 2);

      const again = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${caregiver.id}`,
        headers: await headers(),
      });
      assert.equal(again.statusCode, 400, again.body);
      assert.equal(again.json().code, "user_already_deactivated");

      // A session row that somehow outlived the deactivation never survives
      // the reactivation either.
      await mkSession(caregiver.id);
      const on = await app.inject({
        method: "POST",
        url: `/api/admin/users/${caregiver.id}/reactivate`,
        headers: await headers(),
      });
      assert.equal(on.statusCode, 200, on.body);
      assert.equal((await readUser(caregiver.id)).deactivatedAt, null);
      assert.equal(await sessionCount(caregiver.id), 0);
      assert.equal((await auditFor(caregiver.id, "user.reactivated")).length, 1);

      const onAgain = await app.inject({
        method: "POST",
        url: `/api/admin/users/${caregiver.id}/reactivate`,
        headers: await headers(),
      });
      assert.equal(onAgain.statusCode, 400, onAgain.body);
      assert.equal(onAgain.json().code, "user_not_deactivated");

      const self = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${operator.id}`,
        headers: await headers(),
      });
      assert.equal(self.statusCode, 400, self.body);
      assert.equal(self.json().code, "cannot_deactivate_self");
      assert.equal((await readUser(operator.id)).deactivatedAt, null);

      const missing = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${crypto.randomUUID()}`,
        headers: await headers(),
      });
      assert.equal(missing.statusCode, 404, missing.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "reset-password alias: forces a password change, revokes sessions, audits without the secret",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    const argon2 = (await import("argon2")).default;
    try {
      const admin = await mkUser("DISTRICT_ADMIN");
      await mkSession(admin.id);
      const before = Date.now();

      const res = await app.inject({
        method: "POST",
        url: `/api/admin/users/${admin.id}/reset-password`,
        headers: await headers(),
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.deepEqual(Object.keys(body).sort(), ["email", "temporaryPassword"]);
      assert.equal(body.email, admin.email);

      const after = await readUser(admin.id);
      assert.notEqual(after.passwordHash, HASH);
      assert.ok(await argon2.verify(after.passwordHash, body.temporaryPassword));
      assert.equal(after.mustChangePassword, true, "a temporary password must be replaced");
      assert.ok(new Date(after.passwordChangedAt).getTime() >= before - 1000);
      assert.equal(await sessionCount(admin.id), 0, "an admin reset revokes every session");

      const [audit] = await auditFor(admin.id, "user.password_reset_by_admin");
      assert.equal(audit.details.sessionsRevoked, 1);
      const serialized = JSON.stringify(audit.details);
      assert.equal(serialized.includes(body.temporaryPassword), false);
      assert.equal(serialized.includes("argon2"), false);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "an audit-append failure rolls back the mutation and the session revocation",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    try {
      const teacher = await mkUser("TEACHER");
      await mkSession(teacher.id);
      // admin_audit_log.actor_email is varchar(255): an over-long actor email
      // makes the append itself fail, with no mocking.
      const unauditable = await headers({ email: `${"a".repeat(300)}@aivo.test` });

      const off = await app.inject({
        method: "DELETE",
        url: `/api/admin/users/${teacher.id}`,
        headers: unauditable,
      });
      assert.equal(off.statusCode, 500, off.body);
      assert.equal((await readUser(teacher.id)).deactivatedAt, null, "deactivation rolled back");
      assert.equal(await sessionCount(teacher.id), 1, "session revocation rolled back");

      const reset = await app.inject({
        method: "POST",
        url: `/api/admin/users/${teacher.id}/reset-password`,
        headers: unauditable,
      });
      assert.equal(reset.statusCode, 500, reset.body);
      assert.equal("temporaryPassword" in reset.json(), false, "no unaudited credential is handed out");
      const after = await readUser(teacher.id);
      assert.equal(after.passwordHash, HASH, "password reset rolled back");
      assert.equal(after.mustChangePassword, false);
      assert.equal(await sessionCount(teacher.id), 1);

      const update = await app.inject({
        method: "PUT",
        url: `/api/admin/users/${teacher.id}`,
        headers: unauditable,
        payload: { email: `rolled-${crypto.randomBytes(3).toString("hex")}@aivo.test` },
      });
      assert.equal(update.statusCode, 500, update.body);
      assert.equal((await readUser(teacher.id)).email, teacher.email, "email change rolled back");
      assert.equal((await readUser(teacher.id)).emailVerified, true);

      for (const action of ["user.deactivated", "user.password_reset_by_admin", "user.updated"]) {
        assert.equal((await auditFor(teacher.id, action)).length, 0);
      }
    } finally {
      await teardown(app, db);
    }
  },
);

test("reactivate alias requires a fresh step-up grant once step-up is enforced", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db, dbm, mkUser, readUser, headers } = ctx;
  const drizzle = await import("drizzle-orm");
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  try {
    const teacher = await mkUser("TEACHER");
    await db.update(dbm.users).set({ deactivatedAt: new Date() }).where(drizzle.eq(dbm.users.id, teacher.id));

    process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
    const gated = await app.inject({
      method: "POST",
      url: `/api/admin/users/${teacher.id}/reactivate`,
      headers: await headers(),
    });
    assert.equal(gated.statusCode, 403, gated.body);
    assert.equal(gated.json().code, "STEP_UP_REQUIRED");
    assert.equal(gated.json().scope, "role:change");
    assert.ok((await readUser(teacher.id)).deactivatedAt, "still deactivated without the grant");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
    await teardown(app, db);
  }
});

test(
  "create-team-member never mints platform staff; customer roles are still created",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, tenant, headers } = ctx;
    const drizzle = await import("drizzle-orm");
    try {
      const suffix = crypto.randomBytes(4).toString("hex");
      for (const role of ["PLATFORM_ADMIN", "SUPPORT", "SALES", "MARKETING", "CUSTOMER_CARE", "FINANCE", "DEVOPS"]) {
        const email = `minted-${role.toLowerCase()}-${suffix}@aivo.test`;
        const res = await app.inject({
          method: "POST",
          url: "/api/admin/create-team-member",
          headers: await headers(),
          payload: { name: `Minted ${role}`, email, role },
        });
        // X25: platform roles are no longer in the route's schema enum, so
        // the request is refused at validation, before the handler runs.
        assert.equal(res.statusCode, 400, `${role}: ${res.body}`);
        assert.match(res.json().message ?? "", /role/, `${role}: names the rejected field`);
        assert.equal("temporaryPassword" in res.json(), false);
        const rows = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.email, email));
        assert.equal(rows.length, 0, `${role}: no account created`);
      }

      const teacherEmail = `minted-teacher-${suffix}@aivo.test`;
      const ok = await app.inject({
        method: "POST",
        url: "/api/admin/create-team-member",
        headers: await headers(),
        payload: { name: "Minted Teacher", email: teacherEmail, role: "TEACHER", tenantId: tenant.id },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(ok.json().user.role, "TEACHER");
      assert.equal(ok.json().user.tenantId, tenant.id);

      const noTenant = await app.inject({
        method: "POST",
        url: "/api/admin/create-team-member",
        headers: await headers(),
        payload: { name: "No Tenant", email: `minted-nt-${suffix}@aivo.test`, role: "TEACHER" },
      });
      assert.equal(noTenant.statusCode, 400, noTenant.body);

      // X25: the account and its audit row commit together. admin_audit_log
      // ip_address is varchar(45): an over-long forwarded address makes the
      // append fail, with no mocking.
      const unauditedEmail = `minted-unaudited-${suffix}@aivo.test`;
      // The route answers the 500 itself and Fastify runs with `logger: false`
      // here, so the failure counter is where operators see it.
      const { exportMetrics } = await import("@aivo/observability");
      const createFailures = () =>
        exportMetrics()
          .split("\n")
          .filter((l) => l.startsWith("identity_admin_team_member_create_failed_total{"))
          .reduce((sum, l) => sum + Number(l.slice(l.lastIndexOf(" ") + 1)), 0);
      const failuresBefore = createFailures();
      const unaudited = await app.inject({
        method: "POST",
        url: "/api/admin/create-team-member",
        headers: { ...(await headers()), "x-forwarded-for": "f".repeat(80) },
        payload: { name: "Unaudited", email: unauditedEmail, role: "TEACHER", tenantId: tenant.id },
      });
      assert.equal(unaudited.statusCode, 500, unaudited.body);
      assert.equal(/insert into|Failed query|admin_audit_log/i.test(unaudited.body), false, "no query text");
      assert.equal("temporaryPassword" in unaudited.json(), false);
      const unauditedRows = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.email, unauditedEmail));
      assert.equal(unauditedRows.length, 0, "no account without its audit row");
      assert.equal(createFailures(), failuresBefore + 1, "the rolled-back create is reported to operators");
      const created = await db
        .select()
        .from(dbm.adminAuditLog)
        .where(drizzle.and(drizzle.eq(dbm.adminAuditLog.action, "user.created_by_admin"), drizzle.eq(dbm.adminAuditLog.resourceId, ok.json().user.id)));
      assert.equal(created.length, 1, "the created account has its audit row");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "the aliases serialize on the user row: concurrent deactivations make one change; a write parked behind a promotion to staff is refused",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, dbm, mkUser, mkSession, sessionCount, readUser, auditFor, headers } = ctx;
    const { eq, sql } = await import("drizzle-orm");
    try {
      // Open the pool's connections first so the requests really overlap.
      await Promise.all(Array.from({ length: 6 }, () => db.execute(sql`select pg_sleep(0.05)`)));
      const teacher = await mkUser("TEACHER");
      await mkSession(teacher.id);
      const results = await Promise.all(
        Array.from({ length: 6 }, async () =>
          app.inject({ method: "DELETE", url: `/api/admin/users/${teacher.id}`, headers: await headers() }),
        ),
      );
      assert.deepEqual(
        results.map((r) => r.statusCode).sort(),
        [200, 400, 400, 400, 400, 400],
        JSON.stringify(results.map((r) => r.body)),
      );
      assert.equal((await auditFor(teacher.id, "user.deactivated")).length, 1, "one deactivation, one audit row");
      assert.equal(await sessionCount(teacher.id), 0);

      // A customer account is promoted to platform staff by another writer
      // that holds its row; the alias request is parked on that lock
      // (pg_blocking_pids proves it) and must decide on the row it finally
      // gets, not on the one that existed when it arrived.
      const caregiver = await mkUser("CAREGIVER");
      await mkSession(caregiver.id);
      const { pending } = await db.transaction(async (tx: any) => {
        const pidRows: any = await tx.execute(sql`select pg_backend_pid() as pid`);
        const holder = Number((Array.isArray(pidRows) ? pidRows[0] : pidRows.rows[0]).pid);
        await tx.select({ id: dbm.users.id }).from(dbm.users).where(eq(dbm.users.id, caregiver.id)).for("update");
        const parked = app.inject({
          method: "POST",
          url: `/api/admin/users/${caregiver.id}/reset-password`,
          headers: await headers(),
        });
        for (let attempt = 0; ; attempt += 1) {
          const rows: any = await db.execute(
            sql`select count(*)::int as n from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`,
          );
          if (Number((Array.isArray(rows) ? rows[0] : rows.rows[0]).n) > 0) break;
          if (attempt > 200) throw new Error("the alias never waited for the user row lock");
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        await tx.update(dbm.users).set({ role: "SUPPORT" }).where(eq(dbm.users.id, caregiver.id));
        // Wrapped so the transaction commits instead of awaiting the request.
        return { pending: parked };
      });
      const late = await pending;
      assert.equal(late.statusCode, 409, late.body);
      assert.equal(late.json().code, "managed_operator_lifecycle_required");
      assert.equal("temporaryPassword" in late.json(), false);
      const after = await readUser(caregiver.id);
      assert.equal(after.passwordHash, HASH, "a staff password is never reset through the alias");
      assert.equal(after.mustChangePassword, false);
      assert.equal(await sessionCount(caregiver.id), 1);
      assert.equal((await auditFor(caregiver.id, "user.password_reset_by_admin")).length, 0);
    } finally {
      await teardown(app, db);
    }
  },
);
