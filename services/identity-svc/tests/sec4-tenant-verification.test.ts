/**
 * SEC-4 — self-registered district and school tenants are unverified until
 * AIVO's platform review approves them.
 *
 *  - POST /api/auth/register as DISTRICT_ADMIN / SCHOOL_ADMIN / TEACHER
 *    creates a `pending` tenant (a PARENT's family tenant stays verified);
 *  - while pending: POST /api/users/learners and POST /api/school/learners
 *    refuse 403 tenant_verification_pending and write nothing, and a direct
 *    insert into learners is refused by the trigger;
 *  - while pending the tenant is no school consent authority: its recorded
 *    student-data basis does not count (the roster / LMS predicate);
 *  - the platform review lists it, refuses a decision without a reason or
 *    by a non-platform caller, and an approval (audited, with the reason)
 *    flips every one of the above; a rejected tenant stays refused.
 *
 * DB-backed (Fastify.inject, real Postgres); skipped without DATABASE_URL.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const STRONG_PASSWORD = "S3cure-Signup-Pass!9";
let ctx: any = null;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const dbm = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");
  const { registerTenantVerificationRoutes } = await import("../src/routes/admin-tenant-verification.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerUserRoutes(app);
  await registerSchoolRoutes(app);
  await registerTenantVerificationRoutes(app);
  await app.ready();
  const roster = await import("../src/services/roster-core.js");
  ctx = { app, db, dbm, signJWT, orm: await import("drizzle-orm"), roster };
});

after(async () => {
  if (!ctx) return;
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
});

async function register(role: string) {
  const email = `sec4-reg-${role.toLowerCase()}-${randomUUID().slice(0, 8)}@signup.test`;
  const res = await ctx.app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: STRONG_PASSWORD, name: `Sam ${role}`, role },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  return { body, tenantId: body.user.tenantId as string, userId: body.user.id as string, auth: { authorization: `Bearer ${body.accessToken}` } };
}

async function tenantRow(tenantId: string) {
  const [row] = await ctx.db.select().from(ctx.dbm.tenants).where(ctx.orm.eq(ctx.dbm.tenants.id, tenantId));
  return row;
}

async function learnerCount(tenantId: string) {
  return (await ctx.db.select({ id: ctx.dbm.learners.id }).from(ctx.dbm.learners).where(ctx.orm.eq(ctx.dbm.learners.tenantId, tenantId))).length;
}

async function platformAdmin() {
  const id = randomUUID();
  const bearer = await ctx.signJWT({ sub: id, role: "PLATFORM_ADMIN", email: "ops@aivo.test", token_use: "access" } as any);
  return { id, auth: { authorization: `Bearer ${bearer}`, "content-type": "application/json" } };
}

function provisionLearner(auth: Record<string, string>) {
  return ctx.app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { ...auth, "idempotency-key": randomUUID() },
    payload: { name: "Kai Learner", gradeLevel: "4", guardianEmail: `guardian-${randomUUID().slice(0, 8)}@family.test`, guardianName: "Gia Guardian" },
  });
}

async function directLearnerInsert(tenantId: string) {
  const { db, dbm } = ctx;
  const [parent] = await db.insert(dbm.users).values({ tenantId, name: "P", role: "PARENT" } as any).returning();
  const [kid] = await db.insert(dbm.users).values({ tenantId, name: "K", role: "LEARNER" } as any).returning();
  return db.insert(dbm.learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: "K" } as any).returning();
}

test("self-registered district, school and teacher tenants are created pending; a family tenant is verified", { skip: SKIP }, async () => {
  for (const role of ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER"]) {
    const r = await register(role);
    assert.equal(r.body.tenantVerification, "pending", role);
    const t = await tenantRow(r.tenantId);
    assert.equal(t.verificationStatus, "pending", role);
    assert.ok(t.verificationRequestedAt, `${role}: the request time is recorded for the review queue`);
  }
  const parent = await register("PARENT");
  assert.equal(parent.body.tenantVerification, "verified");
  assert.equal((await tenantRow(parent.tenantId)).verificationStatus, "verified");
});

test("an unverified district cannot add learners on any path; a pending tenant's consent basis does not count", { skip: SKIP }, async () => {
  const district = await register("DISTRICT_ADMIN");

  const res = await provisionLearner(district.auth);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "tenant_verification_pending");
  assert.equal(await learnerCount(district.tenantId), 0);

  // The school-admin path refuses too, before writing any placeholder row.
  const { db, dbm, signJWT } = ctx;
  const [school] = await db.insert(dbm.schools).values({ tenantId: district.tenantId, name: "Pending Campus" } as any).returning();
  const [sa] = await db
    .insert(dbm.users)
    .values({ tenantId: district.tenantId, name: "Sal Schooladmin", role: "SCHOOL_ADMIN", email: `sec4-sa-${randomUUID().slice(0, 8)}@aivo.test`, schoolId: school.id } as any)
    .returning();
  await db.insert(dbm.schoolAdminAssignments).values({ tenantId: district.tenantId, userId: sa.id, schoolId: school.id, role: "SCHOOL_ADMIN" } as any);
  const saBearer = await signJWT({ sub: sa.id, role: "SCHOOL_ADMIN", tenantId: district.tenantId, schoolId: school.id, token_use: "access" } as any);
  const usersBefore = (await db.select({ id: dbm.users.id }).from(dbm.users).where(ctx.orm.eq(dbm.users.tenantId, district.tenantId))).length;
  const schoolRes = await ctx.app.inject({
    method: "POST",
    url: "/api/school/learners",
    headers: { authorization: `Bearer ${saBearer}`, "content-type": "application/json" },
    payload: { name: "Sky Student", gradeLevel: "3" },
  });
  assert.equal(schoolRes.statusCode, 403, schoolRes.body);
  assert.equal(schoolRes.json().code, "tenant_verification_pending");
  const usersAfter = (await db.select({ id: dbm.users.id }).from(dbm.users).where(ctx.orm.eq(dbm.users.tenantId, district.tenantId))).length;
  assert.equal(usersAfter, usersBefore, "no placeholder parent or learner user was written");

  // Any path that forgets the route check fails closed at the store.
  await assert.rejects(() => directLearnerInsert(district.tenantId), (err: unknown) => ctx.dbm.isTenantVerificationFenceError(err));
  assert.equal(await learnerCount(district.tenantId), 0);
  await assert.rejects(() => ctx.roster.createRosterLearner(db, { tenantId: district.tenantId, name: "Rae", provisionedBy: "sis" }), /tenant_verification_pending/);

  // No school consent authority: a recorded student-data basis does not count while pending.
  await db.insert(dbm.tenantStudentDataConsent).values({ tenantId: district.tenantId, basis: "ferpa_school_official", recordedAt: new Date() } as any);
  assert.equal(await ctx.roster.hasLiveStudentDataConsent(db, district.tenantId), false);
});

test("platform review: list, refuse without a reason or a platform admin, approve (audited) flips it; a rejected tenant stays refused", { skip: SKIP }, async () => {
  const district = await register("DISTRICT_ADMIN");
  const ops = await platformAdmin();
  const { db, dbm, orm } = ctx;
  await db.insert(dbm.tenantStudentDataConsent).values({ tenantId: district.tenantId, basis: "ferpa_school_official", recordedAt: new Date() } as any);

  const list = await ctx.app.inject({ method: "GET", url: "/api/admin/tenants/verification?status=pending&limit=200", headers: ops.auth });
  assert.equal(list.statusCode, 200, list.body);
  const item = list.json().items.find((i: any) => i.tenantId === district.tenantId);
  assert.ok(item, "the pending tenant is in the review queue");
  assert.equal(item.verificationStatus, "pending");
  assert.equal(item.requesters[0].id, district.userId);

  // A district admin cannot review (or approve) their own tenant.
  const self = await ctx.app.inject({ method: "POST", url: `/api/admin/tenants/${district.tenantId}/verification/approve`, headers: { ...district.auth, "content-type": "application/json" }, payload: { reason: "trust me" } });
  assert.equal(self.statusCode, 403);
  const listAsDistrict = await ctx.app.inject({ method: "GET", url: "/api/admin/tenants/verification", headers: district.auth });
  assert.equal(listAsDistrict.statusCode, 403);

  const noReason = await ctx.app.inject({ method: "POST", url: `/api/admin/tenants/${district.tenantId}/verification/approve`, headers: ops.auth, payload: {} });
  assert.equal(noReason.statusCode, 400);
  assert.equal(noReason.json().code, "reason_required");
  assert.equal((await tenantRow(district.tenantId)).verificationStatus, "pending");

  const approved = await ctx.app.inject({
    method: "POST",
    url: `/api/admin/tenants/${district.tenantId}/verification/approve`,
    headers: ops.auth,
    payload: { reason: "NCES district match; superintendent confirmed by phone", jurisdiction: { country: "US", subdivision: "US-TX" } },
  });
  assert.equal(approved.statusCode, 200, approved.body);
  assert.equal(approved.json().verificationStatus, "verified");
  assert.deepEqual(approved.json().jurisdiction, { country: "US", subdivision: "US-TX" });
  const [audit] = await db
    .select()
    .from(dbm.adminAuditLog)
    .where(orm.and(orm.eq(dbm.adminAuditLog.resourceId, district.tenantId), orm.eq(dbm.adminAuditLog.action, "tenant.verification_approved")));
  assert.ok(audit, "the approval is audited");
  assert.equal(audit.actorId, ops.id);
  assert.equal((audit.details as any).reason, "NCES district match; superintendent confirmed by phone");
  assert.equal((audit.details as any).from, "pending");

  // Approval flips it: learners can be added and the basis counts.
  const res = await provisionLearner(district.auth);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(await learnerCount(district.tenantId), 1);
  assert.equal(await ctx.roster.hasLiveStudentDataConsent(db, district.tenantId), true);

  const again = await ctx.app.inject({ method: "POST", url: `/api/admin/tenants/${district.tenantId}/verification/reject`, headers: ops.auth, payload: { reason: "changed my mind" } });
  assert.equal(again.statusCode, 409);
  assert.equal(again.json().code, "verification_conflict");

  // Reject: audited with the reason; the tenant stays refused; reconsideration can approve.
  const school = await register("SCHOOL_ADMIN");
  const rejected = await ctx.app.inject({ method: "POST", url: `/api/admin/tenants/${school.tenantId}/verification/reject`, headers: ops.auth, payload: { reason: "No school by that name" } });
  assert.equal(rejected.statusCode, 200, rejected.body);
  assert.equal(rejected.json().verificationStatus, "rejected");
  const refused = await provisionLearner(school.auth);
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().verificationStatus, "rejected");
  await assert.rejects(() => directLearnerInsert(school.tenantId));
  const reconsidered = await ctx.app.inject({ method: "POST", url: `/api/admin/tenants/${school.tenantId}/verification/approve`, headers: ops.auth, payload: { reason: "Documents received" } });
  assert.equal(reconsidered.statusCode, 200);
  assert.equal(reconsidered.json().verificationStatus, "verified");
});
