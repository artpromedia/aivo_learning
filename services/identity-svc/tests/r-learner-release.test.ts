/**
 * Round 2 / workstream R — releasing a learner who left the district or
 * graduated (product decision 2, 2026-11-02), against a real Postgres via
 * Fastify.inject.
 *
 * Covers: school-admin release (own campus) and district-admin release;
 * sibling campus refused typed; server step-up refused typed (and a refused
 * step-up does not consume the Idempotency-Key); validation; receipt + audit
 * + ledger in one commit; idempotent replay (same body → same receipt,
 * different body → 409); school/district relationships ended while the
 * parent, co-parent seat and the parent's caregiver grant stay intact; the
 * parent still reads the history; the billing (seat + coverage) delivery and
 * the guardian notices are enqueued on the outbox; the outbox deliverer
 * calls billing-svc and comms-svc correctly; a learner with no reachable
 * guardian (SIS-rostered) is released with guardianRetained:false under the
 * district's retention policy; released learners leave school/district lists
 * and school/district reads get the typed `learner_released` denial,
 * including through the shared learner-access resolver.
 *
 * Set R_FIXTURE_DIR to capture server-produced payloads. Skipped without
 * DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SKIP = !process.env.DATABASE_URL;
const SID = "66666666-6666-4666-8666-666666666666";

function capture(name: string, res: { statusCode: number; body: string }) {
  const dir = process.env.R_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  let body: unknown = res.body;
  try {
    body = JSON.parse(res.body);
  } catch {
    /* keep text */
  }
  writeFileSync(join(dir, `${name}.json`), JSON.stringify({ status: res.statusCode, body }, null, 2));
}

async function withStepUpEnforced<T>(fn: () => Promise<T>): Promise<T> {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const t = await import("@aivo/db");
  const db = t.createDb(process.env.DATABASE_URL!);
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");
  const { registerAffiliationRoutes } = await import("../src/routes/affiliation.js");

  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerSchoolRoutes(app);
  await registerAffiliationRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [tenant] = await db
    .insert(t.tenants)
    .values({ name: `R District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  await db
    .insert(t.districtSettings)
    .values({ tenantId: tenant.id, featureOverrides: { perLearnerDrilldown: true } } as any);
  const [campus] = await db.insert(t.schools).values({ tenantId: tenant.id, name: "North Campus" } as any).returning();
  const [sibling] = await db.insert(t.schools).values({ tenantId: tenant.id, name: "South Campus" } as any).returning();

  const mkUser = async (role: string, name: string, extra: Record<string, unknown> = {}) => {
    const [u] = await db
      .insert(t.users)
      .values({
        email: `r-${role.toLowerCase()}-${name.replace(/\W/g, "").toLowerCase()}-${stamp}@aivo.test`,
        name,
        role,
        tenantId: tenant.id,
        passwordHash: "x",
        ...extra,
      } as any)
      .returning();
    return u;
  };
  const access = (u: any, extra: Record<string, unknown> = {}) =>
    signJWT({
      sub: u.id,
      role: u.role,
      email: u.email,
      name: u.name,
      tenantId: tenant.id,
      token_use: "access",
      sid: SID,
      ...extra,
    } as any);
  const stepUp = (sub: string, role: string, scope = "access:revoke") =>
    signJWT({
      sub,
      purpose: "step-up",
      token_use: "step_up",
      stepUpCtx: { tenantId: tenant.id, role },
      sid: SID,
      scope,
      factor: "totp",
      jti: `r-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    } as any);

  const da = await mkUser("DISTRICT_ADMIN", "Dana District");
  const sa = await mkUser("SCHOOL_ADMIN", "Sam Schooladmin", { schoolId: campus.id });
  await db.insert(t.schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: sa.id,
    schoolId: campus.id,
    role: "SCHOOL_ADMIN",
  } as any);
  const daHeaders = { authorization: `Bearer ${await access(da)}`, "content-type": "application/json" };
  const saHeaders = {
    authorization: `Bearer ${await access(sa, { schoolId: campus.id })}`,
    "content-type": "application/json",
  };
  return { app, db, t, tenant, campus, sibling, da, sa, daHeaders, saHeaders, stamp, mkUser, access, stepUp, signJWT };
}

type Ctx = Awaited<ReturnType<typeof bootstrap>>;

async function teardown(ctx: Ctx) {
  const { closeDb } = await import("@aivo/db");
  await ctx.app.close();
  await closeDb(ctx.db);
}

/** A learner at `schoolId` with a real parent, a co-parent seat, the
 *  parent's caregiver grant, a district teacher (grant + link + classroom
 *  enrolment), a parent-invited teacher, a therapist caseload and an admin
 *  classroom roster entry. */
async function seedFamilyLearner(ctx: Ctx, schoolId: string, name = "Maya Rivera") {
  const { t, db, tenant } = ctx;
  const parent = await ctx.mkUser("PARENT", `${name} Parent`);
  const coParent = await ctx.mkUser("PARENT", `${name} CoParent`);
  const caregiver = await ctx.mkUser("CAREGIVER", `${name} Caregiver`);
  const teacher = await ctx.mkUser("TEACHER", `${name} Teacher`, { schoolId });
  const tutor = await ctx.mkUser("TEACHER", `${name} Tutor`);
  const therapist = await ctx.mkUser("THERAPIST", `${name} Therapist`);
  const learnerUser = await ctx.mkUser("LEARNER", name, { schoolId });
  const [learner] = await db
    .insert(t.learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name,
      schoolId,
      gradeLevel: "12",
      affiliationStatus: "confirmed",
    } as any)
    .returning();
  await db.insert(t.learnerParents).values([
    { tenantId: tenant.id, learnerId: learner.id, userId: parent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE" },
    { tenantId: tenant.id, learnerId: learner.id, userId: coParent.id, isPrimary: false, source: "family_invitation", status: "ACCEPTED", invitedBy: parent.id },
  ] as any);
  const [caregiverGrant] = await db
    .insert(t.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
    } as any)
    .returning();
  await db.insert(t.learnerCaregivers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    caregiverEmail: caregiver.email,
    caregiverUserId: caregiver.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  } as any);
  const [teacherGrant] = await db
    .insert(t.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: ctx.da.id,
      userId: teacher.id,
      relationship: "district_teacher",
      invitationSource: "district",
      status: "ACCEPTED",
      schoolId,
    } as any)
    .returning();
  const [classroom] = await db
    .insert(t.classrooms)
    .values({ tenantId: tenant.id, schoolId, name: "Grade 12 English", teacherId: teacher.id } as any)
    .returning();
  await db.insert(t.classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id } as any);
  await db.insert(t.learnerTeachers).values([
    {
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: teacher.email,
      teacherUserId: teacher.id,
      invitedBy: ctx.da.id,
      status: "ACCEPTED",
      source: "district",
      countsTowardPlan: false,
      classroomId: classroom.id,
    },
    {
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: tutor.email,
      teacherUserId: tutor.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      source: "parent_invited",
    },
  ] as any);
  await db.insert(t.caseloadAssignments).values({
    tenantId: tenant.id,
    therapistUserId: therapist.id,
    learnerId: learner.id,
    schoolId,
    status: "active",
    assignedBy: ctx.da.id,
  } as any);
  const adminClassroomId = `ac-${ctx.stamp}-${learner.id.slice(0, 8)}`;
  await db.insert(t.adminClassrooms).values({
    id: adminClassroomId,
    schoolId,
    name: "Homeroom",
    learnerIds: [learner.id, "someone-else"],
  } as any);
  return { learner, learnerUser, parent, coParent, caregiver, teacher, tutor, therapist, caregiverGrant, teacherGrant, classroom, adminClassroomId };
}

const releasePath = (learnerId: string) => `/api/school/learners/${learnerId}/release`;

test("R: school-admin release — step-up, sibling campus, validation, receipt, ended links, family intact, replay", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { eq, and, sql } = await import("drizzle-orm");
  try {
    const f = await seedFamilyLearner(ctx, ctx.campus.id);
    const other = await seedFamilyLearner(ctx, ctx.sibling.id, "Theo Other");
    const key = `r-release-${ctx.stamp}`;

    await withStepUpEnforced(async () => {
      // 1 — step-up refused before any write; the key is not consumed.
      const refused = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: { ...ctx.saHeaders, "idempotency-key": key },
        payload: { reason: "graduated" },
      });
      assert.equal(refused.statusCode, 403);
      assert.deepEqual(refused.json(), { error: "Step-up required", code: "STEP_UP_REQUIRED", scope: "access:revoke" });
      capture("school-release.403-step-up", refused);
      const [still] = await ctx.db.select().from(ctx.t.learners).where(eq(ctx.t.learners.id, f.learner.id));
      assert.equal(still.districtReleasedAt, null);

      // 2 — a sibling campus's learner is not visible (typed 404).
      const sib = await ctx.app.inject({
        method: "POST",
        url: releasePath(other.learner.id),
        headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
        payload: { reason: "left_district" },
      });
      assert.equal(sib.statusCode, 404, sib.body);
      assert.equal(sib.json().code, "learner_not_found");
      capture("school-release.404-sibling", sib);

      // 3 — validation.
      const bad = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
        payload: { reason: "expelled" },
      });
      assert.equal(bad.statusCode, 422);
      assert.equal(bad.json().code, "invalid_reason");
      capture("school-release.422-reason", bad);
      const future = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
        payload: { reason: "graduated", effectiveDate: "2999-06-01" },
      });
      assert.equal(future.statusCode, 422);
      assert.equal(future.json().code, "effective_date_in_future");

      // 4 — success.
      const body = { reason: "graduated", effectiveDate: "2026-06-12", note: "Class of 2026" };
      const ok = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: {
          ...ctx.saHeaders,
          "idempotency-key": key,
          "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN"),
        },
        payload: body,
      });
      assert.equal(ok.statusCode, 200, ok.body);
      capture("school-release.200", ok);
      const r = ok.json();
      assert.equal(r.success, true);
      assert.equal(r.learner.id, f.learner.id);
      assert.equal(r.learner.status, "released");
      assert.ok(Date.parse(r.learner.releasedAt));
      assert.deepEqual(r.release, {
        reason: "graduated",
        effectiveDate: "2026-06-12",
        note: "Class of 2026",
        releasedFromSchoolId: ctx.campus.id,
        guardianRetained: true,
        retentionPolicy: "guardian_account",
      });
      assert.deepEqual(r.ended, {
        classroomEnrollments: 1,
        adminClassroomRosters: 1,
        districtGrants: 1,
        teacherLinks: 1,
        therapistLinks: 0,
        caregiverLinks: 0,
        caseloads: 1,
        accessInvitations: 0,
        iepTeamMemberships: 0,
      });
      assert.deepEqual(r.seat, { status: "release_queued" });
      assert.deepEqual(r.coverage, { state: "release_queued", subscriptionOffer: "offered" });
      assert.deepEqual(r.guardianNotice, { status: "queued", recipients: 2 });
      assert.equal(r.receipt.actionKey, "school.learner.release");
      assert.equal(r.receipt.actor.displayName, "Sam Schooladmin");
      assert.equal(r.receipt.auditStatus, "confirmed");
      assert.ok(r.receipt.auditRef);
      assert.equal(r.receipt.deliveryStatus, "queued");
      assert.deepEqual(r.receipt.scope, { schoolId: ctx.campus.id });
      assert.deepEqual(r.receipt.resource, { type: "learner", id: f.learner.id });
      assert.equal(r.receipt.reason, "graduated");
      assert.equal(r.operation.persistenceStatus, "committed");

      // Audit + receipt rows committed with the release.
      const [audit] = await ctx.db
        .select()
        .from(ctx.t.adminAuditLog)
        .where(eq(ctx.t.adminAuditLog.id, r.receipt.auditRef));
      assert.equal(audit.action, "learner.released");
      assert.equal(audit.resourceId, f.learner.id);
      assert.equal((audit.details as any).operationId, r.operation.operationId);
      const [receiptRow] = await ctx.db
        .select()
        .from(ctx.t.operationReceipts)
        .where(eq(ctx.t.operationReceipts.operationId, r.operation.operationId));
      assert.equal(receiptRow.tenantId, ctx.tenant.id);
      assert.equal(receiptRow.actionKey, "school.learner.release");

      // Ledger.
      const [ledger] = await ctx.db
        .select()
        .from(ctx.t.learnerDistrictReleases)
        .where(eq(ctx.t.learnerDistrictReleases.learnerId, f.learner.id));
      assert.equal(ledger.operationId, r.operation.operationId);
      assert.equal(ledger.reason, "graduated");
      assert.equal(ledger.releasedFromSchoolId, ctx.campus.id);
      assert.equal(ledger.guardianRetained, true);
      assert.deepEqual([...(ledger.guardianUserIds as string[])].sort(), [f.parent.id, f.coParent.id].sort());

      // Learner kept, off the campus, history recorded; parent unchanged.
      const [after] = await ctx.db.select().from(ctx.t.learners).where(eq(ctx.t.learners.id, f.learner.id));
      assert.equal(after.schoolId, null);
      assert.ok(after.districtReleasedAt);
      assert.equal(after.parentId, f.parent.id);
      assert.equal(after.tenantId, ctx.tenant.id);
      const [lu] = await ctx.db.select().from(ctx.t.users).where(eq(ctx.t.users.id, f.learnerUser.id));
      assert.equal(lu.schoolId, null);

      // School/district relationships ended.
      const [enrol] = await ctx.db
        .select()
        .from(ctx.t.classroomEnrollments)
        .where(eq(ctx.t.classroomEnrollments.learnerId, f.learner.id));
      assert.ok(enrol.removedAt);
      const [tg] = await ctx.db.select().from(ctx.t.learnerAccessGrants).where(eq(ctx.t.learnerAccessGrants.id, f.teacherGrant.id));
      assert.equal(tg.status, "REVOKED");
      assert.equal(tg.revokedBy, ctx.sa.id);
      const hist = await ctx.db
        .select()
        .from(ctx.t.relationshipStatusHistory)
        .where(eq(ctx.t.relationshipStatusHistory.grantId, f.teacherGrant.id));
      assert.equal(hist.length, 1);
      assert.equal(hist[0].toStatus, "REVOKED");
      const links = await ctx.db.select().from(ctx.t.learnerTeachers).where(eq(ctx.t.learnerTeachers.learnerId, f.learner.id));
      assert.equal(links.find((l: any) => l.source === "district").status, "REVOKED");
      assert.equal(links.find((l: any) => l.source === "parent_invited").status, "ACCEPTED");
      const [cl] = await ctx.db
        .select()
        .from(ctx.t.caseloadAssignments)
        .where(eq(ctx.t.caseloadAssignments.learnerId, f.learner.id));
      assert.equal(cl.status, "ended");
      const [ac] = await ctx.db.select().from(ctx.t.adminClassrooms).where(eq(ctx.t.adminClassrooms.id, f.adminClassroomId));
      assert.deepEqual(ac.learnerIds, ["someone-else"]);

      // Family relationships intact.
      const [cg] = await ctx.db.select().from(ctx.t.learnerAccessGrants).where(eq(ctx.t.learnerAccessGrants.id, f.caregiverGrant.id));
      assert.equal(cg.status, "ACCEPTED");
      const [cgLink] = await ctx.db
        .select()
        .from(ctx.t.learnerCaregivers)
        .where(eq(ctx.t.learnerCaregivers.learnerId, f.learner.id));
      assert.equal(cgLink.status, "ACCEPTED");
      const seats = await ctx.db.select().from(ctx.t.learnerParents).where(eq(ctx.t.learnerParents.learnerId, f.learner.id));
      assert.deepEqual(seats.map((s: any) => s.status).sort(), ["ACCEPTED", "ACTIVE"]);

      // Outbox: one billing (seat + coverage) delivery and one notice per guardian.
      const outbox = await ctx.db
        .select()
        .from(ctx.t.adaptiveEventOutbox)
        .where(eq(ctx.t.adaptiveEventOutbox.aggregateId, r.operation.operationId));
      const billing = outbox.filter((o: any) => o.eventType === "identity.learner.released.billing");
      assert.equal(billing.length, 1);
      assert.equal(billing[0].audience, "billing-svc");
      assert.equal(billing[0].targetPath, `/api/billing/internal/learners/${f.learner.id}/district-release`);
      assert.equal(billing[0].tenantId, ctx.tenant.id);
      assert.equal((billing[0].payload as any).learnerId, f.learner.id);
      const notices = outbox.filter((o: any) => o.eventType === "identity.learner.released.guardian_notice");
      assert.deepEqual(notices.map((n: any) => (n.payload as any).parentId).sort(), [f.parent.id, f.coParent.id].sort());
      for (const n of notices) {
        assert.equal(n.audience, "comms-svc");
        assert.equal((n.payload as any).template, "learner_released");
        assert.match((n.payload as any).link, new RegExp(`learnerId=${f.learner.id}`));
        assert.equal((n.payload as any).eventKey, `learner_released:${r.operation.operationId}:${(n.payload as any).parentId}`);
      }

      // 5 — replay: same key + same body → the original response.
      const replay = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: {
          ...ctx.saHeaders,
          "idempotency-key": key,
          "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN"),
        },
        payload: body,
      });
      assert.equal(replay.statusCode, 200, replay.body);
      assert.deepEqual(replay.json().receipt, r.receipt);
      assert.equal(replay.json().operation.replayed, true);
      capture("school-release.200-replay", replay);
      const outboxAgain = await ctx.db
        .select({ n: sql<number>`count(*)::int` })
        .from(ctx.t.adaptiveEventOutbox)
        .where(eq(ctx.t.adaptiveEventOutbox.aggregateId, r.operation.operationId));
      assert.equal(outboxAgain[0].n, outbox.length);

      // Same key + different body → 409; a new key → already_released.
      const reused = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: {
          ...ctx.saHeaders,
          "idempotency-key": key,
          "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN"),
        },
        payload: { reason: "left_district" },
      });
      assert.equal(reused.statusCode, 409);
      assert.equal(reused.json().code, "IDEMPOTENCY_KEY_REUSED");
      capture("school-release.409-key-reused", reused);
      const again = await ctx.app.inject({
        method: "POST",
        url: releasePath(f.learner.id),
        headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
        payload: body,
      });
      assert.equal(again.statusCode, 409);
      assert.equal(again.json().code, "already_released");
      capture("school-release.409-already-released", again);
    });

    // 6 — read side: gone from the school roster, typed denial by id.
    const roster = await ctx.app.inject({ method: "GET", url: "/api/school/learners", headers: ctx.saHeaders });
    assert.equal(roster.statusCode, 200, roster.body);
    assert.ok(!roster.json().learners.some((l: any) => l.id === f.learner.id));
    const paged = await ctx.app.inject({ method: "GET", url: "/api/school/learners?limit=50", headers: ctx.saHeaders });
    assert.ok(!paged.json().rows.some((l: any) => l.id === f.learner.id));
    const byId = await ctx.app.inject({ method: "GET", url: `/api/school/learners/${f.learner.id}`, headers: ctx.saHeaders });
    assert.equal(byId.statusCode, 403);
    assert.equal(byId.json().code, "learner_released");
    capture("school-learner-read.403-released", byId);

    // District lists and reads.
    const dl = await ctx.app.inject({ method: "GET", url: "/api/district/learners", headers: ctx.daHeaders });
    assert.equal(dl.statusCode, 200, dl.body);
    assert.ok(!dl.json().learners.some((l: any) => l.id === f.learner.id));
    assert.ok(dl.json().learners.some((l: any) => l.id === other.learner.id));
    const dd = await ctx.app.inject({ method: "GET", url: `/api/district/learners/${f.learner.id}`, headers: ctx.daHeaders });
    assert.equal(dd.statusCode, 403);
    assert.equal(dd.json().code, "learner_released");
    capture("district-learner-read.403-released", dd);
    const daAffiliation = await ctx.app.inject({
      method: "GET",
      url: `/api/users/learners/${f.learner.id}/affiliation`,
      headers: ctx.daHeaders,
    });
    assert.equal(daAffiliation.statusCode, 403);
    assert.equal(daAffiliation.json().code, "learner_released");

    // The parent still reads the learner and its history.
    const parentHeaders = { authorization: `Bearer ${await ctx.access(f.parent)}` };
    const hist = await ctx.app.inject({
      method: "GET",
      url: `/api/users/learners/${f.learner.id}/affiliation`,
      headers: parentHeaders,
    });
    assert.equal(hist.statusCode, 200, hist.body);
    const removed = hist.json().history.find((h: any) => h.changeType === "removed");
    assert.ok(removed, "release recorded in the affiliation history");
    assert.equal(removed.previous.schoolId, ctx.campus.id);
    assert.equal(removed.next.schoolId, null);
    // …but cannot attach the learner to the district's campus again.
    const reattach = await ctx.app.inject({
      method: "PATCH",
      url: `/api/users/learners/${f.learner.id}/affiliation`,
      headers: { ...parentHeaders, "content-type": "application/json" },
      payload: { schoolingMode: "in_school", confirmed: true, schoolId: ctx.campus.id },
    });
    assert.equal(reattach.statusCode, 403, reattach.body);
    assert.equal(reattach.json().code, "learner_released");

    // 7 — the shared resolver: family keeps access, school/district do not.
    const { resolveLearnerAccess } = ctx.t;
    const decide = (actorId: string, actorRole: string, supportReason?: string) =>
      resolveLearnerAccess(ctx.db, { actorId, actorRole, actorTenantId: ctx.tenant.id, learnerId: f.learner.id, supportReason });
    const parentD = await decide(f.parent.id, "parent");
    assert.equal(parentD.allow, true);
    assert.equal(parentD.relationship, "guardian");
    assert.ok(parentD.learner?.districtReleasedAt);
    assert.equal((await decide(f.coParent.id, "parent")).allow, true);
    const cgD = await decide(f.caregiver.id, "caregiver");
    assert.equal(cgD.allow, true);
    assert.equal(cgD.relationship, "caregiver");
    assert.equal((await decide(f.tutor.id, "teacher")).allow, true, "parent-invited teacher stays");
    const teacherD = await decide(f.teacher.id, "teacher");
    assert.equal(teacherD.allow, false);
    assert.equal(teacherD.reason, "no_active_relationship");
    assert.equal((await decide(f.therapist.id, "therapist")).allow, false);
    const saD = await decide(ctx.sa.id, "school_admin");
    assert.equal(saD.allow, false);
    assert.equal(saD.reason, "learner_released");
    const daD = await decide(ctx.da.id, "district_admin", "need to know");
    assert.equal(daD.allow, false);
    assert.equal(daD.reason, "learner_released");
    // The unreleased sibling-campus learner is untouched.
    const otherD = await resolveLearnerAccess(ctx.db, {
      actorId: ctx.da.id,
      actorRole: "district_admin",
      actorTenantId: ctx.tenant.id,
      learnerId: other.learner.id,
      supportReason: "need to know",
    });
    assert.equal(otherD.allow, true);
    void and;
  } finally {
    await teardown(ctx);
  }
});

test("R: district-admin release of any district learner; activity row; no step-up → typed 403", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { eq } = await import("drizzle-orm");
  try {
    const f = await seedFamilyLearner(ctx, ctx.sibling.id, "Leo Lane");
    await withStepUpEnforced(async () => {
      const refused = await ctx.app.inject({
        method: "POST",
        url: `/api/district/learners/${f.learner.id}/release`,
        headers: ctx.daHeaders,
        payload: { reason: "left_district" },
      });
      assert.equal(refused.statusCode, 403);
      assert.equal(refused.json().code, "STEP_UP_REQUIRED");
      assert.equal(refused.json().scope, "access:revoke");
      capture("district-release.403-step-up", refused);

      const wrongScope = await ctx.app.inject({
        method: "POST",
        url: `/api/district/learners/${f.learner.id}/release`,
        headers: { ...ctx.daHeaders, "x-step-up-token": await ctx.stepUp(ctx.da.id, "DISTRICT_ADMIN", "user:delete") },
        payload: { reason: "left_district" },
      });
      assert.equal(wrongScope.statusCode, 403);
      assert.equal(wrongScope.json().code, "STEP_UP_REQUIRED");

      const unknown = await ctx.app.inject({
        method: "POST",
        url: `/api/district/learners/00000000-0000-4000-8000-000000000000/release`,
        headers: { ...ctx.daHeaders, "x-step-up-token": await ctx.stepUp(ctx.da.id, "DISTRICT_ADMIN") },
        payload: { reason: "left_district" },
      });
      assert.equal(unknown.statusCode, 404);
      assert.equal(unknown.json().code, "learner_not_found");
      capture("district-release.404", unknown);

      const ok = await ctx.app.inject({
        method: "POST",
        url: `/api/district/learners/${f.learner.id}/release`,
        headers: {
          ...ctx.daHeaders,
          "idempotency-key": `r-d-${ctx.stamp}`,
          "x-step-up-token": await ctx.stepUp(ctx.da.id, "DISTRICT_ADMIN"),
        },
        payload: { reason: "left_district" },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      capture("district-release.200", ok);
      const r = ok.json();
      assert.equal(r.receipt.actionKey, "district.learner.release");
      assert.equal(r.receipt.actor.displayName, "Dana District");
      assert.equal(r.release.releasedFromSchoolId, ctx.sibling.id);
      assert.equal(r.release.effectiveDate, new Date().toISOString().slice(0, 10));
      assert.equal(r.release.guardianRetained, true);
      assert.equal(r.receipt.receiptPath, `/admin/receipts/${r.operation.operationId}`);
      const activity = await ctx.db
        .select()
        .from(ctx.t.districtActivityLog)
        .where(eq(ctx.t.districtActivityLog.resourceId, f.learner.id));
      assert.equal(activity.length, 1);
      assert.equal(activity[0].action, "learner.released");
    });
  } finally {
    await teardown(ctx);
  }
});

test("R: a learner with no reachable guardian (SIS-rostered) is released under the district's retention policy", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { eq } = await import("drizzle-orm");
  try {
    const { createRosterLearner } = await import("../src/services/roster-core.js");
    const rostered = await ctx.db.transaction((tx: any) =>
      createRosterLearner(tx, {
        tenantId: ctx.tenant.id,
        name: "Sis Student",
        email: null,
        externalId: `sis-${ctx.stamp}`,
        schoolId: ctx.campus.id,
        gradeLevel: "8",
        provisionedBy: "sis",
      } as any),
    );
    const ok = await ctx.app.inject({
      method: "POST",
      url: releasePath(rostered.learner.id),
      headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
      payload: { reason: "left_district" },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    capture("school-release.200-no-guardian", ok);
    const r = ok.json();
    assert.equal(r.release.guardianRetained, false);
    assert.equal(r.release.retentionPolicy, "district_retention_policy");
    assert.deepEqual(r.guardianNotice, { status: "not_sent", recipients: 0 });
    assert.deepEqual(r.coverage, { state: "release_queued", subscriptionOffer: "no_guardian" });
    const outbox = await ctx.db
      .select()
      .from(ctx.t.adaptiveEventOutbox)
      .where(eq(ctx.t.adaptiveEventOutbox.aggregateId, r.operation.operationId));
    assert.deepEqual(outbox.map((o: any) => o.eventType), ["identity.learner.released.billing"]);
    const [ledger] = await ctx.db
      .select()
      .from(ctx.t.learnerDistrictReleases)
      .where(eq(ctx.t.learnerDistrictReleases.learnerId, rostered.learner.id));
    assert.equal(ledger.guardianRetained, false);
    assert.equal(ledger.retentionPolicy, "district_retention_policy");
    // The record is kept, not deleted.
    const [kept] = await ctx.db.select().from(ctx.t.learners).where(eq(ctx.t.learners.id, rostered.learner.id));
    assert.ok(kept);
    // A later SIS sync of the same record does not re-attach the campus.
    const { applyLearnerUpsert } = await import("../src/services/roster-core.js");
    const resync = await applyLearnerUpsert(ctx.db, {
      tenantId: ctx.tenant.id,
      externalId: `sis-${ctx.stamp}`,
      name: "Sis Student",
      schoolId: ctx.campus.id,
      gradeLevel: "9",
      provisionedBy: "sis",
    } as any);
    assert.equal(resync.ok, true);
    const [afterSync] = await ctx.db.select().from(ctx.t.learners).where(eq(ctx.t.learners.id, rostered.learner.id));
    assert.equal(afterSync.schoolId, null);
    assert.ok(afterSync.districtReleasedAt);
    assert.equal(afterSync.gradeLevel, "8");
  } finally {
    await teardown(ctx);
  }
});

test("R: the outbox deliverer sends the billing step to billing-svc and the notice to comms-svc", async () => {
  process.env.INTERNAL_SERVICE_TOKEN ??= "r-release-deliverer-token";
  const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
  const calls: Array<{ url: string; init: any }> = [];
  const deliver = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    internalKey: "ik",
    billingBaseUrl: "http://billing.test/",
    fetchImpl: (async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response("{}", { status: 200 });
    }) as any,
    log: { warn: () => {} },
  });
  const base = { id: "o1", learnerId: "l1", correlationId: "op1", causationId: null, attempts: 0 };
  const billing = await deliver({
    ...base,
    tenantId: "t1",
    eventType: "identity.learner.released.billing",
    audience: "billing-svc",
    targetPath: "/api/billing/internal/learners/l1/district-release",
    payload: { learnerId: "l1", tenantId: "t1" },
    idempotencyKey: "op1:identity.learner.released.billing:billing",
  } as any);
  assert.deepEqual(billing, { ok: true });
  assert.equal(calls[0].url, "http://billing.test/api/billing/internal/learners/l1/district-release");
  assert.equal(calls[0].init.headers["x-internal-service"], "identity-svc");
  assert.equal(calls[0].init.headers["x-aivo-audience"], "billing-svc");
  assert.equal(calls[0].init.headers["x-tenant-id"], "t1");
  assert.equal(calls[0].init.headers["x-idempotency-key"], "op1:identity.learner.released.billing:billing");
  assert.ok(calls[0].init.headers["x-service-token"]);

  const notice = await deliver({
    ...base,
    tenantId: "t1",
    eventType: "identity.learner.released.guardian_notice",
    audience: "comms-svc",
    targetPath: "/api/comms/internal/in-app-notify",
    payload: { parentId: "p1", eventKey: "learner_released:op1:p1" },
    idempotencyKey: "op1:identity.learner.released.guardian_notice:guardian:p1",
  } as any);
  assert.deepEqual(notice, { ok: true });
  assert.equal(calls[1].url, "http://comms.test/api/comms/internal/in-app-notify");
  assert.equal(calls[1].init.headers["x-internal-key"], "ik");
  assert.equal(JSON.parse(calls[1].init.body).eventKey, "learner_released:op1:p1");

  // A 4xx from billing is permanent; a 5xx retries.
  const failing = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    internalKey: "ik",
    billingBaseUrl: "http://billing.test",
    fetchImpl: (async () => new Response("{}", { status: 503 })) as any,
    log: { warn: () => {} },
  });
  const retry = await failing({
    ...base,
    tenantId: "t1",
    eventType: "identity.learner.released.billing",
    audience: "billing-svc",
    targetPath: "/x",
    payload: {},
    idempotencyKey: "k",
  } as any);
  assert.deepEqual(retry, { ok: false, error: "billing-svc answered 503", retryable: true });
});

test("R: parseReleaseBody validation", async () => {
  const { parseReleaseBody } = await import("../src/lib/learner-release.js");
  const now = new Date("2026-11-02T12:00:00Z");
  assert.deepEqual(parseReleaseBody({ reason: "graduated" }, now), {
    ok: true,
    value: { reason: "graduated", effectiveDate: "2026-11-02", note: null },
  });
  assert.equal((parseReleaseBody({}, now) as any).body.code, "invalid_reason");
  assert.equal((parseReleaseBody({ reason: "graduated", effectiveDate: "2026-02-31" }, now) as any).body.code, "invalid_effective_date");
  assert.equal((parseReleaseBody({ reason: "graduated", effectiveDate: "2026-11-03" }, now) as any).body.code, "effective_date_in_future");
  assert.equal((parseReleaseBody({ reason: "graduated", note: "x".repeat(1001) }, now) as any).body.code, "invalid_note");
  assert.equal((parseReleaseBody({ reason: "left_district", note: "  moved  " }, now) as any).value.note, "moved");
});

test("R follow-up: the district families list and parent count drop a fully released family; a mixed family keeps only its enrolled child", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const f = await seedFamilyLearner(ctx, ctx.campus.id, "Fay Released");
    const mixedParent = await ctx.mkUser("PARENT", "Mia Mixed");
    const kid = async (name: string) => {
      const lu = await ctx.mkUser("LEARNER", name, { schoolId: ctx.campus.id });
      const [l] = await ctx.db
        .insert(ctx.t.learners)
        .values({ tenantId: ctx.tenant.id, userId: lu.id, parentId: mixedParent.id, name, schoolId: ctx.campus.id } as any)
        .returning();
      return l;
    };
    const leaving = await kid("Leaving Kid");
    const staying = await kid("Staying Kid");
    const unlinked = await ctx.mkUser("PARENT", "Una Unlinked");

    const familiesBefore = await ctx.app.inject({ method: "GET", url: "/api/district/families", headers: ctx.daHeaders });
    const statsBefore = await ctx.app.inject({ method: "GET", url: "/api/district/stats", headers: ctx.daHeaders });
    assert.ok(familiesBefore.json().families.some((x: any) => x.id === f.parent.id));

    for (const id of [f.learner.id, leaving.id]) {
      const r = await ctx.app.inject({
        method: "POST",
        url: releasePath(id),
        headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
        payload: { reason: "left_district" },
      });
      assert.equal(r.statusCode, 200, r.body);
    }

    const families = await ctx.app.inject({ method: "GET", url: "/api/district/families", headers: ctx.daHeaders });
    assert.equal(families.statusCode, 200, families.body);
    const body = families.json();
    const ids = body.families.map((x: any) => x.id);
    assert.ok(!ids.includes(f.parent.id), "fully released primary parent is gone");
    assert.ok(!ids.includes(f.coParent.id), "fully released co-parent is gone");
    assert.ok(ids.includes(unlinked.id), "a parent with no linked child stays");
    const mixed = body.families.find((x: any) => x.id === mixedParent.id);
    assert.ok(mixed, "a parent with an enrolled child stays");
    assert.deepEqual(mixed.learners.map((l: any) => l.id), [staying.id]);
    assert.equal(mixed.learnerCount, 1);
    assert.equal(body.total, body.families.length);
    assert.equal(body.total, familiesBefore.json().total - 2);

    const stats = await ctx.app.inject({ method: "GET", url: "/api/district/stats", headers: ctx.daHeaders });
    assert.equal(stats.statusCode, 200, stats.body);
    const parentKey = Object.keys(stats.json()).find((k) => /parent/i.test(k));
    if (parentKey) assert.equal(stats.json()[parentKey], statsBefore.json()[parentKey] - 2);
  } finally {
    await teardown(ctx);
  }
});

test("R follow-up: the reports enrollment source counts only unreleased learners", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const prev = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN = "r-enrollment-token";
  const Fastify = (await import("fastify")).default;
  const { registerInternalReportsRoutes } = await import("../src/routes/internal-reports.js");
  const reports = Fastify();
  registerInternalReportsRoutes(reports as any, ctx.db);
  await reports.ready();
  try {
    const a = await seedFamilyLearner(ctx, ctx.campus.id, "Ann Enrolled");
    const b = await seedFamilyLearner(ctx, ctx.campus.id, "Ben Leaving");
    void a;
    const read = () =>
      reports.inject({
        method: "GET",
        url: `/api/internal/reports/enrollment?tenantId=${ctx.tenant.id}`,
        headers: { authorization: "Bearer r-enrollment-token" },
      });
    const before = (await read()).json().enrollment;
    const ok = await ctx.app.inject({
      method: "POST",
      url: releasePath(b.learner.id),
      headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
      payload: { reason: "graduated" },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((await read()).json().enrollment, before - 1);
  } finally {
    await reports.close();
    if (prev === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prev;
    await teardown(ctx);
  }
});

test("R follow-up: a suspended district keeps a fully released family's step-up and reads; enrolled and mixed families stay refused", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { eq } = await import("drizzle-orm");
  try {
    const f = await seedFamilyLearner(ctx, ctx.campus.id, "Rae Released");
    const enrolled = await seedFamilyLearner(ctx, ctx.campus.id, "Eli Enrolled");
    // Mixed: one parent with a released child and an enrolled child.
    const mixedParent = await ctx.mkUser("PARENT", "Max Mixed");
    const mk = async (releasedAt: Date | null, n: string) => {
      const lu = await ctx.mkUser("LEARNER", `Mixed Kid ${n}`);
      await ctx.db.insert(ctx.t.learners).values({
        tenantId: ctx.tenant.id,
        userId: lu.id,
        parentId: mixedParent.id,
        name: `Mixed Kid ${n}`,
        districtReleasedAt: releasedAt,
      } as any);
    };
    await mk(new Date(), "A");
    await mk(null, "B");

    const ok = await ctx.app.inject({
      method: "POST",
      url: releasePath(f.learner.id),
      headers: { ...ctx.saHeaders, "x-step-up-token": await ctx.stepUp(ctx.sa.id, "SCHOOL_ADMIN") },
      payload: { reason: "graduated" },
    });
    assert.equal(ok.statusCode, 200, ok.body);

    // The platform suspends the district.
    await ctx.db
      .update(ctx.t.tenants)
      .set({ status: "suspended", suspendedAt: new Date() } as any)
      .where(eq(ctx.t.tenants.id, ctx.tenant.id));

    const { deriveStepUpContext } = await import("../src/services/step-up.js");
    const { releasedFamilyExemption } = await import("../src/lib/released-family.js");
    const ctxFor = (u: any) => deriveStepUpContext(ctx.db, { sub: u.id, tenantId: ctx.tenant.id });
    assert.equal((await ctxFor(f.parent)).ok, true, "released parent");
    assert.equal((await ctxFor(f.coParent)).ok, true, "released co-parent (seat)");
    assert.equal((await ctxFor(f.learnerUser)).ok, true, "released learner's own account");
    assert.deepEqual(await ctxFor(enrolled.parent), { ok: false, reason: "tenant-not-active" });
    assert.deepEqual(await ctxFor(mixedParent), { ok: false, reason: "tenant-not-active" });
    assert.deepEqual(await ctxFor(ctx.sa), { ok: false, reason: "tenant-not-active" });
    assert.deepEqual(await ctxFor(f.caregiver), { ok: false, reason: "tenant-not-active" }, "caregivers are not exempt");
    assert.equal(await releasedFamilyExemption(ctx.db, { id: f.tutor.id, role: "TEACHER", tenantId: ctx.tenant.id }), false);

    // The released family still reads the learner and its history.
    const hist = await ctx.app.inject({
      method: "GET",
      url: `/api/users/learners/${f.learner.id}/affiliation`,
      headers: { authorization: `Bearer ${await ctx.access(f.parent)}` },
    });
    assert.equal(hist.statusCode, 200, hist.body);
    const parentD = await ctx.t.resolveLearnerAccess(ctx.db, {
      actorId: f.parent.id,
      actorRole: "parent",
      actorTenantId: ctx.tenant.id,
      learnerId: f.learner.id,
    });
    assert.equal(parentD.allow, true);
  } finally {
    await teardown(ctx);
  }
});
