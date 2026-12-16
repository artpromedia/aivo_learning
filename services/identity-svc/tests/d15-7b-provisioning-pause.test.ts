/**
 * D15 Choice 7b (B1.7b): interveners and school nurses are paused from new
 * provisioning until their screens exist, on EVERY path that provisions them:
 *   - the district invite (POST /api/district/staff/invite) — already paused;
 *   - the school invite (POST /api/school/teachers) — #607 review thread
 *     4949719241;
 *   - invitation acceptance (POST /api/auth/accept-invite), which creates the
 *     account.
 * Existing users and the sessions issued to them today are untouched: their
 * live tokens still answer, and they can still sign in by password.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42pause7b";
const PAUSED = ["INTERVENER", "SCHOOL_NURSE"] as const;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

let ctxPromise: Promise<Awaited<ReturnType<typeof bootstrap>>> | null = null;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const security = await import("@aivo/security");
  const { registerAuthRoutes, mintAccessToken } = await import("../src/routes/auth.js");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");
  const { resetInviteRateLimitsForTest } = await import("../src/lib/invite-rate-limit.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerUserRoutes(app);
  await registerSchoolRoutes(app);
  await app.ready();

  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `7b Pause ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(dbm.schools)
    .values({ tenantId: tenant.id, name: "Maple High" } as any)
    .returning();

  const mkUser = async (role: string) => {
    const [u] = await db
      .insert(dbm.users)
      .values({
        email: `p7b-${role.toLowerCase()}-${stamp()}@example.test`,
        name: `7b ${role}`,
        role,
        tenantId: tenant.id,
        schoolId: school.id,
        emailVerified: true,
        passwordHash: await argon2.hash(PASSWORD),
        passwordChangedAt: new Date(),
      } as any)
      .returning();
    return u;
  };
  const admin = await mkUser("SCHOOL_ADMIN");
  const adminToken = await security.signJWT({
    sub: admin.id,
    tenantId: tenant.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    name: admin.name,
    schoolId: school.id,
  });
  const nativeToken = async (u: any) => {
    const [s] = await db
      .insert(dbm.sessions)
      .values({
        userId: u.id,
        refreshToken: crypto.randomBytes(24).toString("hex"),
        expiresAt: new Date(Date.now() + 3_600_000),
      } as any)
      .returning();
    return mintAccessToken(db, u as any, "15m", { sid: s.id, amr: ["pwd"], acr: "aal1", authTime: new Date() });
  };
  const invitesFor = (email: string) =>
    db.select().from(dbm.districtAdminInvites).where(orm.eq(dbm.districtAdminInvites.email, email));
  const usersWith = (email: string) =>
    db.select({ id: dbm.users.id }).from(dbm.users).where(orm.eq(dbm.users.email, email));

  return {
    app, db, dbm, orm, tenant, school, admin, adminToken, mkUser, nativeToken, invitesFor, usersWith,
    resetLimits: () => resetInviteRateLimitsForTest(db),
  };
}

function ctx() {
  ctxPromise ??= bootstrap();
  return ctxPromise;
}

after(async () => {
  if (!ctxPromise) return;
  const c = await ctxPromise;
  // Only the mutable invite rows are removed; the audit ledger is append-only.
  await c.db.delete(c.dbm.districtAdminInvites).where(c.orm.eq(c.dbm.districtAdminInvites.tenantId, c.tenant.id));
  await c.app.close();
  await c.dbm.closeDb(c.db);
});

test("7b: a school admin cannot invite an intervener or a school nurse, in any spelling", { skip: SKIP }, async () => {
  const c = await ctx();
  for (const role of [...PAUSED, "intervener", " school_nurse "]) {
    await c.resetLimits();
    const email = `p7b-invite-${stamp()}@example.test`;
    const res = await c.app.inject({
      method: "POST",
      url: "/api/school/teachers",
      headers: { authorization: `Bearer ${c.adminToken}` },
      payload: { email, name: "Paused Role", role },
    });
    assert.equal(res.statusCode, 400, `${role}: ${res.body}`);
    assert.equal(res.json().code, "staff_role_paused");
    assert.equal((await c.invitesFor(email)).length, 0, `${role}: no invite row is written`);
  }
});

test("7b: the school invite still provisions the roles that are not paused", { skip: SKIP }, async () => {
  const c = await ctx();
  for (const role of ["TEACHER", "COUNSELOR", "PARAPROFESSIONAL"]) {
    await c.resetLimits();
    const email = `p7b-ok-${stamp()}@example.test`;
    const res = await c.app.inject({
      method: "POST",
      url: "/api/school/teachers",
      headers: { authorization: `Bearer ${c.adminToken}` },
      payload: { email, name: "Open Role", role },
    });
    assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
    assert.equal(res.json().invite.role, role);
  }
});

test("7b: an outstanding invitation for a paused role creates no account on acceptance", { skip: SKIP }, async () => {
  const c = await ctx();
  for (const role of PAUSED) {
    await c.resetLimits();
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const email = `p7b-accept-${stamp()}@example.test`;
    await c.db.insert(c.dbm.districtAdminInvites).values({
      tenantId: c.tenant.id,
      email,
      name: "Paused Invitee",
      role,
      schoolId: c.school.id,
      invitedBy: c.admin.id,
      tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
    } as any);
    const res = await c.app.inject({
      method: "POST",
      url: "/api/auth/accept-invite",
      payload: { token: rawToken, password: "Str0ng-Passw0rd!42accept" },
    });
    assert.equal(res.statusCode, 400, `${role}: ${res.body}`);
    assert.equal(res.json().code, "invite_role_paused");
    for (const word of ["learner", "school", "district", "tenant"]) {
      assert.ok(!res.body.toLowerCase().includes(word), `the refusal names no organisation field (${word})`);
    }
    assert.equal((await c.usersWith(email)).length, 0, `${role}: no account is created`);
    const [invite] = await c.invitesFor(email);
    assert.equal(invite.acceptedAt, null, `${role}: the invitation stays unaccepted`);
  }
});

test("7b: existing interveners and school nurses keep their sessions and their password sign-in", { skip: SKIP }, async () => {
  const c = await ctx();
  for (const role of PAUSED) {
    const user = await c.mkUser(role);
    // A session issued today still answers.
    const token = await c.nativeToken(user);
    const me = await c.app.inject({ method: "GET", url: "/api/users/me", headers: { authorization: `Bearer ${token}` } });
    assert.equal(me.statusCode, 200, `${role} live session: ${me.body}`);
    // And the account can still sign in by password.
    const login = await c.app.inject({ method: "POST", url: "/api/auth/login", payload: { email: user.email, password: PASSWORD } });
    assert.equal(login.statusCode, 200, `${role} password sign-in: ${login.body}`);
    assert.ok(typeof login.json().accessToken === "string");
  }
});
