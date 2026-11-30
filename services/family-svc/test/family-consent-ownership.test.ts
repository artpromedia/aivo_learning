/**
 * POST /api/family/consent (routes/consent.ts) — ownership, tenant, role and
 * consent-type gates, real Postgres.
 *
 * The route used to store any `learnerId` as `consent_records.child_id` for
 * any authenticated caller, and school-admin consent-gap reads count every
 * unrevoked row for the child — so anyone could file "consent" for another
 * family's learner. Pinned here:
 *
 *   • the owning parent (learners.parent_id) grants, re-grants and revokes,
 *     by the child's users.id or the learners.id (both store the users.id),
 *     and the change is audited with the parent as the actor;
 *   • another family is refused — a parent of another tenant AND a parent of
 *     the same tenant — and the owner's consent is neither written nor
 *     revoked by the attempt;
 *   • the role matrix: a caregiver with a full grant and one with none, the
 *     classroom teacher, a linked teacher, a caseload therapist, school and
 *     district admins of the learner's tenant and of another tenant, the
 *     learner themself, another learner and a platform admin are all refused;
 *   • delegated guardians (a co-parent seat, a guardian grant) hold the
 *     parent's READ authority, not this write: refused;
 *   • only allowlisted consent types are accepted (SUPPORT_IMPERSONATION and
 *     the IEP family are recorded through their own routes), and a malformed
 *     learnerId is a 400;
 *   • a denied request writes no consent_records row and no audit row;
 *   • the same decisions hold on the PRODUCTION-EQUIVALENT database role:
 *     family-svc deploys on the non-bypassing `app_runtime` role, where
 *     `learners` is row-level-secured and a read outside a tenant context
 *     sees no rows — the owner must still be able to record consent there,
 *     and another tenant must still be refused.
 *
 * Skipped without DATABASE_URL (repo pattern); FAILS instead of skipping
 * under AIVO_REQUIRE_DB_CERTIFICATION=1. The runtime-role case uses
 * AIVO_RLS_RUNTIME_DATABASE_URL (else DATABASE_URL as a passwordless
 * `app_runtime`, for local trust-auth clusters) and skips loudly when that
 * role is unavailable or not production-equivalent; under the certification
 * env that skip is a failure too.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerConsentRoutes } = await import("../src/routes/consent.js");
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerConsentRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

type Person = { id: string; email: string };

async function mkTenant(db: any, type = "B2C_FAMILY"): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("family-consent"), type } as any).returning();
  return tenant.id as string;
}

async function mkUser(db: any, tenantId: string, role: string, name: string): Promise<Person> {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({ tenantId, name, role, email: `${uniq(name)}@consent.test`, emailVerified: true } as any)
    .returning();
  return u as Person;
}

/** One family: a parent who owns one learner (isolated synthetic rows, optionally in an existing tenant). */
async function seedFamily(db: any, opts: { tenantId?: string; tenantType?: string; schoolId?: string } = {}) {
  const { learners } = await import("@aivo/db");
  const tenantId = opts.tenantId ?? (await mkTenant(db, opts.tenantType));
  const parent = await mkUser(db, tenantId, "PARENT", "fc-parent");
  const kid = await mkUser(db, tenantId, "LEARNER", "fc-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: kid.id, parentId: parent.id, name: "Consent Kid", ...(opts.schoolId ? { schoolId: opts.schoolId } : {}) } as any)
    .returning();
  return { tenantId, parent, parentId: parent.id, kidUserId: kid.id, learnerId: learner.id as string };
}

async function tokenFor(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims as any, "10m");
}

function post(app: any, token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/family/consent",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload,
  });
}

async function rowsForChild(db: any, childId: string) {
  const { consentRecords } = await import("@aivo/db");
  return db.select().from(consentRecords).where(eq(consentRecords.childId, childId));
}

async function rowsByParent(db: any, parentId: string) {
  const { consentRecords } = await import("@aivo/db");
  return db.select().from(consentRecords).where(eq(consentRecords.parentId, parentId));
}

/** PARENT_CONSENT_CHANGED audit rows about one child (details.learnerId is the child's users.id). */
async function consentAudits(db: any, childUserId: string) {
  const { auditEvents } = await import("@aivo/db");
  return db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "PARENT_CONSENT_CHANGED"), sql`${auditEvents.details}->>'learnerId' = ${childUserId}`));
}

const GRANT = { consentType: "COPPA_PARENTAL", granted: true } as const;

test("another tenant's parent cannot record consent for a foreign child", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const victim = await seedFamily(db);
  const attacker = await seedFamily(db);
  const token = await tokenFor({ sub: attacker.parentId, role: "PARENT", tenantId: attacker.tenantId });

  for (const learnerId of [victim.kidUserId, victim.learnerId]) {
    const res = await post(app, token, { learnerId, ...GRANT });
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(res.json(), { error: "Learner does not belong to this parent" });
  }
  // A tenant claim forged to the victim's tenant does not help: ownership is
  // learners.parent_id, never tenant membership.
  const sameTenantClaim = await tokenFor({ sub: attacker.parentId, role: "PARENT", tenantId: victim.tenantId });
  assert.equal((await post(app, sameTenantClaim, { learnerId: victim.learnerId, ...GRANT })).statusCode, 403);

  assert.equal((await rowsForChild(db, victim.kidUserId)).length, 0);
  assert.equal((await rowsByParent(db, attacker.parentId)).length, 0, "nothing was filed under the attacker either");
  assert.equal((await consentAudits(db, victim.kidUserId)).length, 0, "a refused consent is never audited as a change");

  // The attacker is an ordinary parent: their own child is still theirs.
  const own = await post(app, token, { learnerId: attacker.learnerId, ...GRANT });
  assert.equal(own.statusCode, 200, own.body);
});

test("another family in the SAME tenant is refused and cannot revoke the owner's consent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db, { tenantType: "B2B_SCHOOL" });
  const other = await seedFamily(db, { tenantId: fam.tenantId });
  const ownerToken = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });
  const otherToken = await tokenFor({ sub: other.parentId, role: "PARENT", tenantId: fam.tenantId });

  const granted = await post(app, ownerToken, { learnerId: fam.learnerId, ...GRANT });
  assert.equal(granted.statusCode, 200, granted.body);

  for (const payload of [
    { learnerId: fam.kidUserId, ...GRANT },
    { learnerId: fam.learnerId, ...GRANT },
    { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: false },
  ]) {
    const res = await post(app, otherToken, payload);
    assert.equal(res.statusCode, 403, res.body);
  }
  const rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.length, 1, "only the owner's row exists");
  assert.equal(rows[0].parentId, fam.parentId);
  assert.equal(rows[0].revokedAt, null, "the refused revoke left the owner's consent active");
  assert.equal((await rowsByParent(db, other.parentId)).length, 0);
});

test("role matrix: only the owning PARENT records consent — every other role is refused and writes nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const {
    schools, classrooms, classroomEnrollments, learnerTeachers, learnerAccessGrants, accessGrantPermissions,
    caseloadAssignments, schoolAdminAssignments,
  } = await import("@aivo/db");
  const { permissionsForPreset, getLearnerPermission } = await import("@aivo/security");

  const tenantId = await mkTenant(db, "B2B_DISTRICT");
  const [school] = await db.insert(schools).values({ tenantId, name: uniq("fc-school") } as any).returning();
  const fam = await seedFamily(db, { tenantId, schoolId: school.id });
  const sibling = await seedFamily(db, { tenantId, schoolId: school.id });

  // Caregiver WITH the full support preset (an ACCEPTED canonical grant).
  const caregiverGranted = await mkUser(db, tenantId, "CAREGIVER", "fc-caregiver-granted");
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({ tenantId, learnerId: fam.learnerId, grantedBy: fam.parentId, userId: caregiverGranted.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" } as any)
    .returning();
  for (const key of permissionsForPreset("caregiver.full_support")) {
    await db.insert(accessGrantPermissions).values({ grantId: grant.id, permissionKey: key, sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null, grantedBy: fam.parentId } as any);
  }
  // Caregiver with NO grant at all.
  const caregiverBare = await mkUser(db, tenantId, "CAREGIVER", "fc-caregiver-bare");
  // The teacher who runs the learner's classroom, and a parent-invited (linked) teacher.
  const classroomTeacher = await mkUser(db, tenantId, "TEACHER", "fc-teacher-classroom");
  const [room] = await db.insert(classrooms).values({ schoolId: school.id, tenantId, name: "Room 1", teacherId: classroomTeacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: fam.learnerId } as any);
  const linkedTeacher = await mkUser(db, tenantId, "TEACHER", "fc-teacher-linked");
  await db.insert(learnerTeachers).values({ tenantId, learnerId: fam.learnerId, teacherEmail: linkedTeacher.email, teacherUserId: linkedTeacher.id, invitedBy: fam.parentId, status: "ACCEPTED", acceptedAt: new Date() } as any);
  // A therapist with the learner on an active caseload.
  const therapist = await mkUser(db, tenantId, "THERAPIST", "fc-therapist");
  await db.insert(caseloadAssignments).values({ tenantId, therapistUserId: therapist.id, learnerId: fam.learnerId, organizationId: tenantId, status: "active", assignedBy: fam.parentId } as any);
  // Staff of the learner's own tenant (the school admin is assigned to the learner's campus).
  const schoolAdmin = await mkUser(db, tenantId, "SCHOOL_ADMIN", "fc-school-admin");
  await db.insert(schoolAdminAssignments).values({ tenantId, userId: schoolAdmin.id, schoolId: school.id, role: "SCHOOL_ADMIN" } as any);
  const districtAdmin = await mkUser(db, tenantId, "DISTRICT_ADMIN", "fc-district-admin");
  const platformAdmin = await mkUser(db, tenantId, "PLATFORM_ADMIN", "fc-platform-admin");
  // Staff of ANOTHER tenant.
  const otherTenant = await mkTenant(db, "B2B_DISTRICT");
  const foreignSchoolAdmin = await mkUser(db, otherTenant, "SCHOOL_ADMIN", "fc-school-admin-foreign");
  const foreignDistrictAdmin = await mkUser(db, otherTenant, "DISTRICT_ADMIN", "fc-district-admin-foreign");

  const tok = (u: { id: string }, role: string, tenant = tenantId, extra: Record<string, unknown> = {}) =>
    tokenFor({ sub: u.id, role, tenantId: tenant, ...extra });
  const callers: Array<[string, string]> = [
    ["CAREGIVER with a full grant", await tok(caregiverGranted, "CAREGIVER")],
    ["CAREGIVER without a grant", await tok(caregiverBare, "CAREGIVER")],
    ["TEACHER of the classroom", await tok(classroomTeacher, "TEACHER")],
    ["TEACHER with an accepted link", await tok(linkedTeacher, "TEACHER")],
    ["THERAPIST with the learner on caseload", await tok(therapist, "THERAPIST")],
    ["SCHOOL_ADMIN of the learner's campus", await tok(schoolAdmin, "SCHOOL_ADMIN", tenantId, { schoolId: school.id })],
    ["DISTRICT_ADMIN of the learner's tenant", await tok(districtAdmin, "DISTRICT_ADMIN")],
    ["SCHOOL_ADMIN of another tenant", await tok(foreignSchoolAdmin, "SCHOOL_ADMIN", otherTenant)],
    ["DISTRICT_ADMIN of another tenant", await tok(foreignDistrictAdmin, "DISTRICT_ADMIN", otherTenant)],
    ["PLATFORM_ADMIN", await tok(platformAdmin, "PLATFORM_ADMIN")],
    ["LEARNER (self)", await tok({ id: fam.kidUserId }, "LEARNER", tenantId, { learnerId: fam.learnerId })],
    ["LEARNER (another learner)", await tok({ id: sibling.kidUserId }, "LEARNER", tenantId, { learnerId: sibling.learnerId })],
  ];
  for (const [label, token] of callers) {
    for (const learnerId of [fam.kidUserId, fam.learnerId]) {
      const res = await post(app, token, { learnerId, ...GRANT });
      assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "Only parents can record consent" }, label);
    }
    // Not even an account-level (learner-less) record: the write is the parent's.
    assert.equal((await post(app, token, GRANT)).statusCode, 403, `${label} (no learner)`);
  }
  // A staff member cannot get past the role gate by claiming the PARENT role
  // either: ownership is learners.parent_id.
  const staffAsParent = await tok(schoolAdmin, "PARENT");
  assert.equal((await post(app, staffAsParent, { learnerId: fam.learnerId, ...GRANT })).statusCode, 403);

  assert.equal((await rowsForChild(db, fam.kidUserId)).length, 0, "no consent row for the learner");
  assert.equal((await consentAudits(db, fam.kidUserId)).length, 0, "no audit row for the learner");
  for (const u of [caregiverGranted, caregiverBare, classroomTeacher, linkedTeacher, therapist, schoolAdmin, districtAdmin, platformAdmin, foreignSchoolAdmin, foreignDistrictAdmin]) {
    assert.equal((await rowsByParent(db, u.id)).length, 0, "nothing filed under a refused caller");
  }

  // The owner in the same tenant is unaffected by any of it.
  const owner = await post(app, await tok(fam.parent, "PARENT"), { learnerId: fam.learnerId, ...GRANT });
  assert.equal(owner.statusCode, 200, owner.body);
});

test("delegated guardians (co-parent seat, guardian grant) do not record consent — the write stays with the owning parent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerParents, learnerAccessGrants } = await import("@aivo/db");
  const fam = await seedFamily(db);

  const coParentSeat = await mkUser(db, fam.tenantId, "PARENT", "fc-coparent-seat");
  await db.insert(learnerParents).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, userId: coParentSeat.id, parentEmail: coParentSeat.email,
    isPrimary: false, source: "family_invitation", status: "ACCEPTED", invitedBy: fam.parentId, acceptedAt: new Date(),
  } as any);
  const coParentGrant = await mkUser(db, fam.tenantId, "PARENT", "fc-coparent-grant");
  await db.insert(learnerAccessGrants).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, grantedBy: fam.parentId, userId: coParentGrant.id,
    relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED",
  } as any);

  for (const u of [coParentSeat, coParentGrant]) {
    const token = await tokenFor({ sub: u.id, role: "PARENT", tenantId: fam.tenantId });
    const res = await post(app, token, { learnerId: fam.learnerId, ...GRANT });
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(res.json(), { error: "Learner does not belong to this parent" });
    // Their own account-level consent is theirs to record.
    const account = await post(app, token, { consentType: "communication", granted: true });
    assert.equal(account.statusCode, 200, account.body);
    assert.equal(account.json().learnerId, null);
  }
  assert.equal((await rowsForChild(db, fam.kidUserId)).length, 0);
});

test("consent types are allowlisted and a malformed learnerId is a 400 — nothing is written or revoked", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { consentRecords } = await import("@aivo/db");
  const fam = await seedFamily(db);
  const token = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });

  // A support-access consent recorded through its own ceremony (identity-svc).
  const [support] = await db
    .insert(consentRecords)
    .values({ parentId: fam.parentId, childId: fam.kidUserId, consentType: "SUPPORT_IMPERSONATION", version: "support-read/v1", expiresAt: new Date(Date.now() + 3_600_000) } as any)
    .returning();

  for (const [label, payload, error] of [
    ["IEP", { learnerId: fam.kidUserId, consentType: "IEP", granted: true }, "unsupported consentType"],
    ["grant SUPPORT_IMPERSONATION", { learnerId: fam.kidUserId, consentType: "SUPPORT_IMPERSONATION", granted: true }, "unsupported consentType"],
    ["revoke SUPPORT_IMPERSONATION", { learnerId: fam.kidUserId, consentType: "SUPPORT_IMPERSONATION", granted: false }, "unsupported consentType"],
    ["empty type", { learnerId: fam.kidUserId, consentType: "  ", granted: true }, "consentType required"],
    ["missing type", { learnerId: fam.kidUserId, granted: true }, "consentType required"],
    ["non-string type", { learnerId: fam.kidUserId, consentType: { $ne: null }, granted: true }, "consentType required"],
    ["non-uuid learner", { learnerId: "not-a-uuid", ...GRANT }, "learnerId must be a UUID"],
    ["non-string learner", { learnerId: { id: fam.kidUserId }, ...GRANT }, "learnerId must be a UUID"],
  ] as const) {
    const res = await post(app, token, payload as any);
    assert.equal(res.statusCode, 400, `${label}: ${res.body}`);
    assert.equal(res.json().error, error, label);
  }
  // An unknown learner is not distinguishable from someone else's.
  const unknown = await post(app, token, { learnerId: randomUUID(), ...GRANT });
  assert.equal(unknown.statusCode, 403, unknown.body);

  const rows = await rowsForChild(db, fam.kidUserId);
  assert.deepEqual(rows.map((r: any) => r.id), [support.id], "only the pre-existing support consent");
  assert.equal(rows[0].revokedAt, null, "which this route did not revoke");
  assert.equal((await consentAudits(db, fam.kidUserId)).length, 0);
});

test("the owning parent grants, re-grants and revokes consent for their child, audited as the parent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const token = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });

  const granted = await post(app, token, { learnerId: fam.learnerId, ...GRANT });
  assert.equal(granted.statusCode, 200, granted.body);
  assert.equal(granted.json().learnerId, fam.kidUserId, "a learners.id is stored as the child's users.id");

  for (const learnerId of [fam.learnerId, fam.kidUserId]) {
    const read = await app.inject({
      method: "GET",
      url: `/api/family/consent?learnerId=${learnerId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(read.statusCode, 200);
    assert.deepEqual(read.json().map((r: any) => r.id), [granted.json().id]);
  }
  const badRead = await app.inject({ method: "GET", url: "/api/family/consent?learnerId=not-a-uuid", headers: { authorization: `Bearer ${token}` } });
  assert.equal(badRead.statusCode, 200);
  assert.deepEqual(badRead.json(), []);

  const regrant = await post(app, token, { learnerId: fam.kidUserId, ...GRANT });
  assert.equal(regrant.statusCode, 200);
  let rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.length, 2);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 1);
  assert.ok(rows.every((r: any) => r.parentId === fam.parentId));

  const revoked = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: false });
  assert.equal(revoked.statusCode, 200);
  assert.equal(revoked.json().status, "revoked");
  rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 0);

  // Grant, re-grant, revoke: three audited changes, each attributed to the
  // parent and stamped with the learner's tenant.
  const audits = await consentAudits(db, fam.kidUserId);
  assert.equal(audits.length, 3);
  for (const a of audits) {
    assert.equal(a.userId, fam.parentId);
    assert.equal(a.tenantId, fam.tenantId);
    assert.equal((a.details as any).callerRole, "PARENT");
  }

  // Another parent reading with the child's id sees none of it.
  const stranger = await seedFamily(db);
  const strangerRead = await app.inject({
    method: "GET",
    url: `/api/family/consent?learnerId=${fam.kidUserId}`,
    headers: { authorization: `Bearer ${await tokenFor({ sub: stranger.parentId, role: "PARENT", tenantId: stranger.tenantId })}` },
  });
  assert.equal(strangerRead.statusCode, 200);
  assert.deepEqual(strangerRead.json(), []);
});

test("a parent whose tenant claim is not a UUID is decided on ownership alone: owner allowed, anyone else refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const other = await seedFamily(db);

  const stranger = await post(app, await tokenFor({ sub: other.parentId, role: "PARENT", tenantId: "tenant-demo" }), { learnerId: fam.learnerId, ...GRANT });
  assert.equal(stranger.statusCode, 403, stranger.body);
  assert.equal((await rowsForChild(db, fam.kidUserId)).length, 0);

  const owner = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: "tenant-demo" }), { learnerId: fam.learnerId, ...GRANT });
  assert.equal(owner.statusCode, 200, owner.body);
  const audits = await consentAudits(db, fam.kidUserId);
  assert.equal(audits.length, 1, "still audited — against the learner's own tenant");
  assert.equal(audits[0].tenantId, fam.tenantId);
});

/** O23: capture family-svc route-log warnings for one test, then restore. */
async function captureRouteWarnings<T>(fn: (warns: Array<{ obj: any; msg: string }>) => Promise<T>): Promise<T> {
  const { familyRouteLog } = await import("../src/lib/route-log.js");
  const original = familyRouteLog.logger;
  const warns: Array<{ obj: any; msg: string }> = [];
  const logger: any = {
    level: "info",
    fatal: () => {},
    error: () => {},
    warn: (obj: any, msg: string) => warns.push({ obj, msg }),
    info: () => {},
    debug: () => {},
    trace: () => {},
    silent: () => {},
    child: () => logger,
  };
  familyRouteLog.logger = logger;
  try {
    return await fn(warns);
  } finally {
    familyRouteLog.logger = original;
  }
}

async function withRefusalSwitch<T>(value: string | undefined, fn: () => Promise<T>): Promise<T> {
  const before = process.env.FAMILY_CONSENT_REFUSE_NON_UUID_TENANT;
  if (value === undefined) delete process.env.FAMILY_CONSENT_REFUSE_NON_UUID_TENANT;
  else process.env.FAMILY_CONSENT_REFUSE_NON_UUID_TENANT = value;
  try {
    return await fn();
  } finally {
    if (before === undefined) delete process.env.FAMILY_CONSENT_REFUSE_NON_UUID_TENANT;
    else process.env.FAMILY_CONSENT_REFUSE_NON_UUID_TENANT = before;
  }
}

test("O23 switch off (default): a non-UUID tenant claim is still served, and logged without the claim's value", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  for (const value of [undefined, "0", "true"]) {
    await withRefusalSwitch(value, () =>
      captureRouteWarnings(async (warns) => {
        const res = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: "tenant-demo" }), { learnerId: fam.learnerId, ...GRANT });
        assert.equal(res.statusCode, 200, `${value}: ${res.body}`);
        const lines = warns.filter((w) => w.obj?.event === "family_consent_write_non_uuid_tenant_claim");
        assert.equal(lines.length, 1, `${value}: one structured warning`);
        assert.equal(lines[0].msg, "consent write arrived with a non-UUID tenant claim");
        assert.deepEqual(lines[0].obj, {
          event: "family_consent_write_non_uuid_tenant_claim",
          route: "POST /api/family/consent",
          tenantClaimPresent: true,
          learnerScoped: true,
          refused: false,
        });
        assert.ok(!JSON.stringify(lines[0]).includes("tenant-demo"), "the claim's value is never logged");
      }),
    );
  }
  // A UUID tenant claim is not logged at all.
  await captureRouteWarnings(async (warns) => {
    const res = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId }), { learnerId: fam.learnerId, ...GRANT });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(warns.filter((w) => w.obj?.event === "family_consent_write_non_uuid_tenant_claim").length, 0);
  });
});

test("O23 switch on (FAMILY_CONSENT_REFUSE_NON_UUID_TENANT=1): a non-UUID or absent tenant claim is refused with 403 and writes nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  await withRefusalSwitch("1", () =>
    captureRouteWarnings(async (warns) => {
      const learnerWrite = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: "tenant-demo" }), { learnerId: fam.learnerId, ...GRANT });
      assert.equal(learnerWrite.statusCode, 403, learnerWrite.body);
      assert.equal(learnerWrite.json().code, "tenant_claim_not_uuid");
      const accountWrite = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT" }), { ...GRANT });
      assert.equal(accountWrite.statusCode, 403, accountWrite.body);
      assert.equal(accountWrite.json().code, "tenant_claim_not_uuid");
      assert.equal((await rowsByParent(db, fam.parentId)).length, 0, "nothing written or revoked");
      assert.equal((await consentAudits(db, fam.kidUserId)).length, 0, "nothing audited");
      const lines = warns.filter((w) => w.obj?.event === "family_consent_write_non_uuid_tenant_claim");
      assert.equal(lines.length, 2);
      assert.ok(lines.every((l) => l.obj.refused === true));
      assert.equal(lines[1].obj.tenantClaimPresent, false);
      assert.equal(lines[1].obj.learnerScoped, false);

      // A resolved tenant is unaffected by the switch.
      const owner = await post(app, await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId }), { learnerId: fam.learnerId, ...GRANT });
      assert.equal(owner.statusCode, 200, owner.body);
    }),
  );
});

function runtimeUrl(): string {
  if (process.env.AIVO_RLS_RUNTIME_DATABASE_URL) return process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 requires an explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL (a disposable app_runtime login); " +
        "the passwordless app_runtime fallback is for local trust-auth clusters only",
    );
  }
  const u = new URL(process.env.DATABASE_URL!);
  u.username = "app_runtime";
  u.password = "";
  return u.toString();
}

test("on the non-bypassing app_runtime role (learners under RLS) the owner still records consent and other families are refused", { skip: SKIP }, async (t) => {
  const { db } = await bootstrap();
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb } = await import("@aivo/db");
  const { registerConsentRoutes } = await import("../src/routes/consent.js");

  let runtimeDb: any = null;
  let skipReason: string | null = null;
  try {
    runtimeDb = createDb(runtimeUrl());
    const rows = (await runtimeDb.execute(
      sql`select current_user as u, r.rolsuper as s, r.rolbypassrls as b,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`,
    )) as any;
    const row = (rows.rows ?? rows)[0] as { u: string; s: boolean; b: boolean; owner: string | null };
    if (row.s || row.b) skipReason = `runtime role ${row.u} is superuser/bypassrls — RLS would not be enforced`;
    else if (row.u !== "app_runtime") skipReason = `runtime role is ${row.u}, not the production-equivalent app_runtime role`;
    else if (row.owner === row.u) skipReason = `runtime role ${row.u} owns learners — RLS without FORCE does not bind the owner`;
  } catch (err) {
    // First line only: a driver error's message can carry the failed statement.
    skipReason = `cannot connect as the RLS runtime role: ${String((err as Error).message).split("\n")[0]}`;
  }
  if (skipReason) {
    if (runtimeDb) await closeDb(runtimeDb);
    prerequisiteSkipOrFail(skipReason); // throws under the certification env: this case never skips there
    return t.skip(skipReason);
  }

  const runtimeApp = Fastify({ logger: false });
  (runtimeApp as any).db = runtimeDb;
  await registerConsentRoutes(runtimeApp);
  await runtimeApp.ready();
  try {
    // Fixtures on the owner connection, the way the migration/seed role writes rows.
    const fam = await seedFamily(db, { tenantType: "B2B_SCHOOL" });
    const sameTenant = await seedFamily(db, { tenantId: fam.tenantId });
    const otherTenant = await seedFamily(db);

    // The two connections really differ: outside a tenant context the runtime
    // role sees none of the learner rows the owner connection just wrote.
    const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${fam.learnerId}`)) as any;
    assert.equal(Number((unscoped.rows ?? unscoped)[0].n), 0, "RLS hides learners outside a tenant context");

    const ownerToken = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });
    for (const learnerId of [fam.learnerId, fam.kidUserId]) {
      const res = await post(runtimeApp, ownerToken, { learnerId, ...GRANT });
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().learnerId, fam.kidUserId);
    }
    const read = await runtimeApp.inject({
      method: "GET",
      url: `/api/family/consent?learnerId=${fam.learnerId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(read.statusCode, 200, read.body);
    assert.equal(read.json().length, 2, "a learners.id still resolves to the child's users.id");

    for (const [label, stranger] of [["same tenant", sameTenant], ["another tenant", otherTenant]] as const) {
      const token = await tokenFor({ sub: stranger.parentId, role: "PARENT", tenantId: stranger.tenantId });
      for (const learnerId of [fam.learnerId, fam.kidUserId]) {
        const res = await post(runtimeApp, token, { learnerId, ...GRANT });
        assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
      }
      assert.equal((await rowsByParent(db, stranger.parentId)).length, 0, label);
    }
    const rows = await rowsForChild(db, fam.kidUserId);
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r: any) => r.parentId === fam.parentId), "only the owner's rows exist");
    assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 1, "the re-grant superseded the first");
  } finally {
    await runtimeApp.close();
    await closeDb(runtimeDb);
  }
});

test("BE-03: a malformed decision is refused before any write; explicit true/false grant and withdraw with audit", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const token = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });

  const granted = await post(app, token, { learnerId: fam.learnerId, ...GRANT });
  assert.equal(granted.statusCode, 200, granted.body);
  const before = await rowsForChild(db, fam.kidUserId);
  const auditsBefore = (await consentAudits(db, fam.kidUserId)).length;
  assert.equal(before.length, 1);

  // Missing, null, strings, numbers and objects are never a decision. Each
  // must leave the active grant untouched and write no row and no audit.
  const malformed: Array<[string, Record<string, unknown>]> = [
    ["missing", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL" }],
    ["null", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: null }],
    ['string "false"', { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: "false" }],
    ['string "true"', { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: "true" }],
    ["empty string", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: "" }],
    ["number 0", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: 0 }],
    ["number 1", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: 1 }],
    ["object", { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: {} }],
  ];
  for (const [label, payload] of malformed) {
    const res = await post(app, token, payload);
    assert.equal(res.statusCode, 400, `${label}: ${res.body}`);
    assert.equal(res.json().code, "consent_decision_required", label);
  }
  const after = await rowsForChild(db, fam.kidUserId);
  assert.equal(after.length, 1, "no malformed request inserted a row");
  assert.equal(after[0].id, before[0].id);
  assert.equal(after[0].revokedAt, null, "no malformed request revoked the active consent");
  assert.equal((await consentAudits(db, fam.kidUserId)).length, auditsBefore, "no malformed request was audited");

  // Explicit false withdraws, explicit true re-grants; both are audited with
  // the decision the parent actually sent.
  const withdrawn = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: false });
  assert.equal(withdrawn.statusCode, 200, withdrawn.body);
  assert.equal(withdrawn.json().status, "revoked");
  let rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 0);

  const regranted = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(regranted.statusCode, 200, regranted.body);
  rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 1);

  const decisions = (await consentAudits(db, fam.kidUserId))
    .sort((a: any, b: any) => +new Date(a.createdAt) - +new Date(b.createdAt))
    .map((a: any) => (a.details as any).granted);
  assert.deepEqual(decisions.slice(-2), [false, true]);
});
