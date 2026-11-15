/**
 * Invite revokes are no-ops on a repeat (burn-down round four, lane Q).
 *
 * Every route that revokes a district_admin_invites row used to set
 * revoked_at unconditionally and write its audit row again on a repeat, so
 * the first revocation time was overwritten and the trail recorded a revoke
 * that did not happen; two concurrent revokes both wrote. Now (see
 * src/lib/invite-revoke.ts):
 *
 *   - a repeat revoke answers 200 { success: true, alreadyRevoked: true },
 *     keeps revoked_at and writes no audit row, activity row or receipt;
 *   - two concurrent revokes write exactly one of each.
 *
 * Routes: DELETE /api/district/parents/invites/:id (parents.ts), DELETE
 * /api/district/admins/invites/:id (district-admins.ts), POST
 * /api/district/invitations/:id/revoke (district-invitations.ts), DELETE
 * /api/school/teachers/invites/:id (school.ts), DELETE
 * /api/district/staff/invites/:id (district.ts). The platform revoke, POST
 * /api/admin/district-invites/:id/revoke (admin.ts), keeps its 409 answer to
 * a repeat; two concurrent ones still write one audit row.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let shared: Awaited<ReturnType<typeof build>> | null = null;

async function build() {
  const Fastify = (await import("fastify")).default;
  const s: any = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerParentRoutes } = await import("../src/routes/parents.js");
  const { registerDistrictAdminRoutes } = await import("../src/routes/district-admins.js");
  const { registerDistrictInvitationRoutes } = await import("../src/routes/district-invitations.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerParentRoutes(app);
  await registerDistrictAdminRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await registerDistrictRoutes(app);
  await registerSchoolRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [tenant] = await db
    .insert(s.tenants)
    .values({ name: `Revoke District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db.insert(s.schools).values({ tenantId: tenant.id, name: `Revoke Campus ${stamp}` } as any).returning();
  const [districtAdmin] = await db
    .insert(s.users)
    .values({ email: `revoke-da-${stamp}@aivo.test`, name: "Dana District", role: "DISTRICT_ADMIN", tenantId: tenant.id, passwordHash: "x" } as any)
    .returning();
  const [schoolAdmin] = await db
    .insert(s.users)
    .values({
      email: `revoke-sa-${stamp}@aivo.test`,
      name: "Sam School",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
      schoolId: school.id,
      passwordHash: "x",
    } as any)
    .returning();
  await db.insert(s.schoolAdminAssignments).values({ tenantId: tenant.id, userId: schoolAdmin.id, schoolId: school.id, role: "SCHOOL_ADMIN" } as any);
  const bearer = async (u: any, extra: Record<string, unknown> = {}) =>
    `Bearer ${await signJWT({ sub: u.id, role: u.role, email: u.email, name: u.name, tenantId: tenant.id, token_use: "access", ...extra } as any)}`;
  return {
    app,
    db,
    s,
    tenant,
    school,
    districtAdmin,
    districtAuth: await bearer(districtAdmin),
    schoolAuth: await bearer(schoolAdmin, { schoolId: school.id }),
    stamp,
  };
}

async function ctx() {
  if (!shared) shared = await build();
  return shared;
}

after(async () => {
  if (!shared) return;
  const { closeDb } = await import("@aivo/db");
  await shared.app.close();
  await closeDb(shared.db);
  shared = null;
});

let n = 0;
async function pendingInvite(c: Awaited<ReturnType<typeof build>>, role: string, schoolId: string | null = null) {
  const [row] = await c.db
    .insert(c.s.districtAdminInvites)
    .values({
      tenantId: c.tenant.id,
      email: `invitee-${c.stamp}-${++n}@aivo.test`,
      name: "Invitee",
      role,
      schoolId,
      invitedBy: c.districtAdmin.id,
      tokenHash: `revoke-test-${c.stamp}-${n}`,
      expiresAt: new Date(Date.now() + 86_400_000),
    } as any)
    .returning();
  return row;
}

interface RouteCase {
  name: string;
  role: string;
  school: boolean;
  method: "DELETE" | "POST";
  url: (id: string) => string;
  school_auth?: boolean;
  /** Audit actions this route writes, per table. */
  adminAction: string;
  activityAction: string | null;
  receipt: boolean;
}

const ROUTES: RouteCase[] = [
  {
    name: "parents.ts",
    role: "PARENT",
    school: false,
    method: "DELETE",
    url: (id) => `/api/district/parents/invites/${id}`,
    adminAction: "parent.invite_revoked",
    activityAction: "parent.invite_revoked",
    receipt: false,
  },
  {
    name: "district-admins.ts",
    role: "DISTRICT_ADMIN",
    school: false,
    method: "DELETE",
    url: (id) => `/api/district/admins/invites/${id}`,
    adminAction: "district_admin.invite_revoked",
    activityAction: "district_admin.invite_revoked",
    receipt: false,
  },
  {
    name: "district-invitations.ts",
    role: "TEACHER",
    school: false,
    method: "POST",
    url: (id) => `/api/district/invitations/${id}/revoke`,
    adminAction: "district.invitation_revoked",
    activityAction: "district.invitation_revoked",
    receipt: true,
  },
  {
    name: "district.ts",
    role: "THERAPIST",
    school: false,
    method: "DELETE",
    url: (id) => `/api/district/staff/invites/${id}`,
    adminAction: "staff.invite_revoked",
    activityAction: "staff.invite_revoked",
    receipt: true,
  },
  {
    name: "school.ts",
    role: "TEACHER",
    school: true,
    method: "DELETE",
    url: (id) => `/api/school/teachers/invites/${id}`,
    school_auth: true,
    adminAction: "teacher.invite_revoked",
    activityAction: null,
    receipt: true,
  },
];

async function revoke(c: Awaited<ReturnType<typeof build>>, r: RouteCase, id: string) {
  const res = await c.app.inject({
    method: r.method,
    url: r.url(id),
    headers: { authorization: r.school_auth ? c.schoolAuth : c.districtAuth },
    ...(r.method === "POST" ? { payload: {} } : {}),
  });
  return { status: res.statusCode, body: res.json() as any };
}

async function trail(c: Awaited<ReturnType<typeof build>>, r: RouteCase, id: string) {
  const { and, eq } = await import("drizzle-orm");
  const admin = await c.db
    .select()
    .from(c.s.adminAuditLog)
    .where(and(eq(c.s.adminAuditLog.resourceId, id), eq(c.s.adminAuditLog.action, r.adminAction)));
  const activity = r.activityAction
    ? await c.db
        .select()
        .from(c.s.districtActivityLog)
        .where(and(eq(c.s.districtActivityLog.resourceId, id), eq(c.s.districtActivityLog.action, r.activityAction)))
    : [];
  const receipts = await c.db.select().from(c.s.operationReceipts).where(eq(c.s.operationReceipts.resourceId, id));
  const [invite] = await c.db.select().from(c.s.districtAdminInvites).where(eq(c.s.districtAdminInvites.id, id));
  return { admin: admin.length, activity: activity.length, receipts: receipts.length, revokedAt: invite?.revokedAt as Date | null };
}

for (const r of ROUTES) {
  test(`${r.name}: a repeat revoke answers 200 alreadyRevoked, keeps revoked_at and writes no second row`, { skip: SKIP }, async () => {
    const c = await ctx();
    const invite = await pendingInvite(c, r.role, r.school ? c.school.id : null);

    const first = await revoke(c, r, invite.id);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.success, true);
    assert.notEqual(first.body.alreadyRevoked, true);
    const after1 = await trail(c, r, invite.id);
    assert.ok(after1.revokedAt, "revoked_at set");
    assert.equal(after1.admin, 1, "one admin_audit_log row");
    if (r.activityAction) assert.equal(after1.activity, 1, "one district_activity_log row");
    assert.equal(after1.receipts, r.receipt ? 1 : 0);

    await new Promise((res) => setTimeout(res, 15));
    const again = await revoke(c, r, invite.id);
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.deepEqual(again.body, { success: true, alreadyRevoked: true });
    const after2 = await trail(c, r, invite.id);
    assert.equal(after2.revokedAt?.getTime(), after1.revokedAt?.getTime(), "the first revocation time is kept");
    assert.equal(after2.admin, 1, "no second admin_audit_log row");
    assert.equal(after2.activity, after1.activity, "no second district_activity_log row");
    assert.equal(after2.receipts, after1.receipts, "no second receipt");
  });

  test(`${r.name}: two concurrent revokes write one audit row`, { skip: SKIP }, async () => {
    const c = await ctx();
    const invite = await pendingInvite(c, r.role, r.school ? c.school.id : null);
    const answers = await Promise.all([revoke(c, r, invite.id), revoke(c, r, invite.id)]);
    for (const a of answers) {
      assert.equal(a.status, 200, JSON.stringify(a.body));
      assert.equal(a.body.success, true);
    }
    assert.equal(answers.filter((a) => a.body.alreadyRevoked === true).length, 1, JSON.stringify(answers.map((a) => a.body)));
    const t = await trail(c, r, invite.id);
    assert.ok(t.revokedAt);
    assert.equal(t.admin, 1, "one admin_audit_log row");
    if (r.activityAction) assert.equal(t.activity, 1, "one district_activity_log row");
    assert.equal(t.receipts, r.receipt ? 1 : 0);
  });
}

test("an accepted invite is still refused 400 and nothing is written", { skip: SKIP }, async () => {
  const c = await ctx();
  const { eq } = await import("drizzle-orm");
  for (const r of ROUTES) {
    const invite = await pendingInvite(c, r.role, r.school ? c.school.id : null);
    await c.db.update(c.s.districtAdminInvites).set({ acceptedAt: new Date() }).where(eq(c.s.districtAdminInvites.id, invite.id));
    const res = await revoke(c, r, invite.id);
    assert.equal(res.status, 400, `${r.name}: ${JSON.stringify(res.body)}`);
    const t = await trail(c, r, invite.id);
    assert.equal(t.revokedAt, null, r.name);
    assert.equal(t.admin, 0, r.name);
  }
});

test("admin.ts: two concurrent platform revokes write one audit row; the loser answers 409 like a repeat", { skip: SKIP }, async () => {
  const c = await ctx();
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerAdminRoutes } = await import("../src/routes/admin.js");
  const { and, eq } = await import("drizzle-orm");
  // Both requests read the invite before either writes: every update of the
  // invite waits (bounded) until two have arrived, so the race the guard
  // closes happens on every run instead of by scheduling chance.
  let arrived = 0;
  let open: () => void = () => {};
  const barrier = new Promise<void>((res) => {
    open = res;
    setTimeout(res, 2_000).unref();
  });
  const held = (builder: any): any =>
    new Proxy(builder, {
      get(t, p, r) {
        const v = Reflect.get(t, p, r);
        if (p === "then") {
          return (ok: any, fail: any) => {
            if (++arrived >= 2) open();
            return barrier.then(() => v.call(t, ok, fail));
          };
        }
        if (typeof v !== "function") return v;
        return (...args: unknown[]) => {
          const out = v.apply(t, args);
          return out && typeof out === "object" ? held(out) : out;
        };
      },
    });
  const db = new Proxy(c.db, {
    get(t, p, r) {
      const v = Reflect.get(t, p, r);
      if (p === "update") return (table: unknown) => (table === c.s.districtAdminInvites ? held(v.call(t, table)) : v.call(t, table));
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAdminRoutes(app);
  await app.ready();
  try {
    const [platformAdmin] = await c.db
      .insert(c.s.users)
      .values({ email: `revoke-pa-${c.stamp}@aivo.test`, name: "Pat Platform", role: "PLATFORM_ADMIN", passwordHash: "x" } as any)
      .returning();
    const authorization = `Bearer ${await signJWT({
      sub: platformAdmin.id,
      role: "PLATFORM_ADMIN",
      email: platformAdmin.email,
      name: platformAdmin.name,
      tenantId: c.tenant.id,
      token_use: "access",
    } as any)}`;
    const invite = await pendingInvite(c, "DISTRICT_ADMIN");
    const post = () =>
      app.inject({ method: "POST", url: `/api/admin/district-invites/${invite.id}/revoke`, headers: { authorization } });
    const answers = await Promise.all([post(), post()]);
    const codes = answers.map((a) => a.statusCode).sort();
    assert.deepEqual(codes, [200, 409], answers.map((a) => a.body).join(" | "));
    const loser = answers.find((a) => a.statusCode === 409)!;
    assert.equal((loser.json() as any).error, "Invite already revoked");
    const rows = await c.db
      .select()
      .from(c.s.adminAuditLog)
      .where(and(eq(c.s.adminAuditLog.resourceId, invite.id), eq(c.s.adminAuditLog.action, "district_admin.invite_revoked")));
    assert.equal(rows.length, 1, "one admin_audit_log row");
    const [row] = await c.db.select().from(c.s.districtAdminInvites).where(eq(c.s.districtAdminInvites.id, invite.id));
    const firstAt = (row.revokedAt as Date).getTime();
    const again = await post();
    assert.equal(again.statusCode, 409);
    const [kept] = await c.db.select().from(c.s.districtAdminInvites).where(eq(c.s.districtAdminInvites.id, invite.id));
    assert.equal((kept.revokedAt as Date).getTime(), firstAt, "the first revocation time is kept");
  } finally {
    await app.close();
  }
});
