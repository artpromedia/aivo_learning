/**
 * Parent effective curriculum sources — DB-contract coverage (contract §4,
 * SG09 backend half).
 *
 * GET /api/family/learners/:learnerId/curriculum/effective-sources against
 * real Postgres rows: enrollment-inherited class source, the parent weekly
 * plan overlay and its precedence, correction/conflict states, future-dated
 * content, the degraded (resolver down) answer, read-only viewers and every
 * access denial.
 *
 * The brain-svc curriculum resolver is STUBBED at the fetch boundary (it is
 * a separate Python service): each case states what the resolver answers
 * and asserts how the route names it. The real resolver's own behaviour is
 * covered by brain-svc's suites, not here.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

const realFetch = globalThis.fetch;
let _shared: { app: any; db: any; ids: Record<string, string>; schema: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

/** What the stubbed resolver answers, per subject. `null` = unreachable. */
const brain: { answers: Record<string, any>; calls: Array<{ subject: string; on: string | null }>; down: boolean } = {
  answers: {},
  calls: [],
  down: false,
};

const FALLBACK = {
  sourceStatus: "fallback",
  curriculumSource: "grade_level_fallback",
  curriculumVersionId: null,
  resolutionState: "resolved",
  degradationReason: null,
  provenance: { assignmentId: null },
};

function isoPlusDays(iso: string, days: number): string {
  return new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const schema = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerCurriculumEffectiveSourcesRoutes } = await import("../src/routes/curriculum-effective-sources.js");
  await initKeys();
  const { db, teardown } = await schema.provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCurriculumEffectiveSourcesRoutes(app);
  await app.ready();

  const user = async (tenantId: string, role: string, tag: string) => {
    const [u] = await db
      .insert(schema.users)
      .values({ tenantId, name: `Eff ${tag}`, role, email: `eff-${tag}-${RUN}@test.local` })
      .returning();
    return u;
  };
  const [tenant] = await db.insert(schema.tenants).values({ name: `Eff ${RUN}`, type: "B2B_SCHOOL" }).returning();
  const [otherTenant] = await db.insert(schema.tenants).values({ name: `Eff Other ${RUN}`, type: "B2C_FAMILY" }).returning();
  const parent = await user(tenant.id, "PARENT", "parent");
  const stranger = await user(tenant.id, "PARENT", "stranger");
  const foreignParent = await user(otherTenant.id, "PARENT", "foreign");
  const teacher = await user(tenant.id, "TEACHER", "teacher");
  const formerTeacher = await user(tenant.id, "TEACHER", "former");
  const caregiver = await user(tenant.id, "CAREGIVER", "caregiver");
  const looseCaregiver = await user(tenant.id, "CAREGIVER", "loose");
  const admin = await user(tenant.id, "PLATFORM_ADMIN", "admin");
  const learnerUser = await user(tenant.id, "LEARNER", "learner");
  const siblingUser = await user(tenant.id, "LEARNER", "sibling");
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Eff Learner", gradeLevel: "5" })
    .returning();
  // A learner of the SAME parent who is in no class — nothing may leak across.
  const [sibling] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: siblingUser.id, parentId: parent.id, name: "Eff Sibling", gradeLevel: "3" })
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });

  // Caregiver grant carrying a curriculum-hub action; `looseCaregiver` has none.
  const [grant] = await db
    .insert(schema.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    })
    .returning();
  await db
    .insert(schema.accessGrantPermissions)
    .values({ grantId: grant.id, permissionKey: "caregiver.assignments.view", grantedBy: parent.id });

  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: `Eff School ${RUN}` }).returning();
  const [cls] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: tenant.id, name: "Math 5", subject: "math", teacherId: teacher.id })
    .returning();
  // A class the learner was REMOVED from: its sources must not reach them.
  const [oldCls] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: tenant.id, name: "Old Science", subject: "science", teacherId: teacher.id })
    .returning();
  await db.insert(schema.classroomEnrollments).values([
    { classroomId: cls.id, learnerId: learner.id },
    { classroomId: oldCls.id, learnerId: learner.id, removedAt: new Date() },
  ]);

  const [source] = await db
    .insert(schema.curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "school", authorityName: "Eff", sourceType: "authored", createdBy: teacher.id })
    .returning();
  const version = async (title: string, subject: string) => {
    const [v] = await db
      .insert(schema.curriculumVersions)
      .values({ sourceId: source.id, tenantId: tenant.id, title, subject, status: "PUBLISHED", publishedAt: new Date(), createdBy: teacher.id })
      .returning();
    return v;
  };
  const mathNow = await version("Math 5 Syllabus", "math");
  const mathNext = await version("Math 5 Term 2", "math");
  const scienceOld = await version("Old Science Syllabus", "science");
  const [unit] = await db
    .insert(schema.curriculumVersionUnits)
    .values({ versionId: mathNow.id, orderIndex: 0, title: "Fractions" })
    .returning();

  const today = schema.todayIsoUtc();
  const { weekWindowOf } = await import("../src/lib/effective-sources.js");
  const week = weekWindowOf(today);
  const assign = async (versionId: string, scopeId: string, subject: string, over: Record<string, unknown>) => {
    const [a] = await db
      .insert(schema.curriculumAssignments)
      .values({
        curriculumVersionId: versionId,
        tenantId: tenant.id,
        scopeType: "CLASSROOM",
        scopeId,
        subject,
        effectiveFrom: isoPlusDays(today, -30),
        status: "active",
        assignedBy: teacher.id,
        authorityLevel: "teacher",
        ...over,
      })
      .returning();
    return a;
  };
  const mathAssignment = await assign(mathNow.id, cls.id, "math", {});
  await assign(mathNext.id, cls.id, "math", { status: "scheduled", effectiveFrom: isoPlusDays(week.weekEnd, 20) });
  // Live on the class the learner left — unreachable for this learner.
  await assign(scienceOld.id, oldCls.id, "science", {});

  const ids: Record<string, string> = {
    tenantId: tenant.id,
    otherTenantId: otherTenant.id,
    parentId: parent.id,
    teacherId: teacher.id,
    formerTeacherId: formerTeacher.id,
    learnerId: learner.id,
    siblingId: sibling.id,
    classId: cls.id,
    oldClassId: oldCls.id,
    mathNow: mathNow.id,
    mathNext: mathNext.id,
    scienceOld: scienceOld.id,
    unitId: unit.id,
    mathAssignmentId: mathAssignment.id,
    today,
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    parentToken: await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id }, "10m"),
    strangerToken: await signJWT({ sub: stranger.id, role: "PARENT", tenantId: tenant.id }, "10m"),
    foreignToken: await signJWT({ sub: foreignParent.id, role: "PARENT", tenantId: otherTenant.id }, "10m"),
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    caregiverToken: await signJWT({ sub: caregiver.id, role: "CAREGIVER", tenantId: tenant.id }, "10m"),
    looseCaregiverToken: await signJWT({ sub: looseCaregiver.id, role: "CAREGIVER", tenantId: tenant.id }, "10m"),
    adminToken: await signJWT({ sub: admin.id, role: "PLATFORM_ADMIN", tenantId: tenant.id }, "10m"),
  };

  (globalThis as any).fetch = async (url: any, init?: any) => {
    const u = String(url);
    if (!u.includes("/curriculum-context")) return realFetch(url, init);
    const parsed = new URL(u);
    const subject = parsed.searchParams.get("subject") ?? "";
    brain.calls.push({ subject, on: parsed.searchParams.get("on") });
    if (brain.down) throw new Error("ECONNREFUSED");
    const answer = subject in brain.answers ? brain.answers[subject] : FALLBACK;
    if (answer === null) return new Response("unavailable", { status: 503 });
    return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } });
  };

  _teardown = async () => {
    await app.close();
    const { eq, inArray } = await import("drizzle-orm");
    const tenants = [tenant.id, otherTenant.id];
    await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, tenant.id));
    await db.delete(schema.curriculumAssignments).where(eq(schema.curriculumAssignments.tenantId, tenant.id));
    await db.delete(schema.curriculumVersions).where(eq(schema.curriculumVersions.tenantId, tenant.id));
    await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.tenantId, tenant.id));
    await db.delete(schema.classroomEnrollments).where(inArray(schema.classroomEnrollments.classroomId, [cls.id, oldCls.id]));
    await db.delete(schema.classrooms).where(eq(schema.classrooms.schoolId, school.id));
    await db.delete(schema.schools).where(eq(schema.schools.tenantId, tenant.id));
    await db.delete(schema.accessGrantPermissions).where(eq(schema.accessGrantPermissions.grantId, grant.id));
    await db.delete(schema.learnerAccessGrants).where(eq(schema.learnerAccessGrants.tenantId, tenant.id));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.tenantId, tenant.id));
    await db.delete(schema.learners).where(eq(schema.learners.tenantId, tenant.id));
    await db.delete(schema.users).where(inArray(schema.users.tenantId, tenants));
    await db.delete(schema.tenants).where(inArray(schema.tenants.id, tenants));
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db, ids, schema };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

/** The resolver's answer for the learner's live class assignment. */
function publishedMath(ids: Record<string, string>) {
  return {
    sourceStatus: "published",
    curriculumSource: "teacher_uploaded_plan",
    curriculumVersionId: ids.mathNow,
    resolutionState: "resolved",
    degradationReason: null,
    course: { id: ids.mathNow, code: null, name: "Math 5 Syllabus" },
    activeUnit: "Fractions",
    activeUnitId: ids.unitId,
    objectiveDetails: [
      { id: "11111111-1111-4111-8111-111111111111", text: "Add fractions with unlike denominators" },
      { id: "22222222-2222-4222-8222-222222222222", text: "Compare fractions" },
    ],
    provenance: { assignmentId: ids.mathAssignmentId, effectiveDate: ids.today },
  };
}

async function read(token: string, learnerId: string, weekOf?: string) {
  const { app } = await bootstrap();
  return app.inject({
    method: "GET",
    url: `/api/family/learners/${learnerId}/curriculum/effective-sources${weekOf ? `?weekOf=${weekOf}` : ""}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function addPlan(over: Record<string, unknown>) {
  const { db, ids, schema } = await bootstrap();
  const [p] = await db
    .insert(schema.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: ids.weekStart,
      weekEnd: ids.weekEnd,
      objectives: [
        { orderIndex: 0, text: "Round decimals to the nearest tenth" },
        { orderIndex: 1, text: "Order decimals" },
      ],
      state: "READY",
      ...over,
    })
    .returning();
  return p;
}

async function clearPlans() {
  const { db, ids, schema } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, ids.tenantId));
}

const bySubject = (body: any, subject: string) => body.sources.find((s: any) => s.subject === subject);

test("class source inherited through enrollment: resolver's version, unit, objectives; future assignment only in comingNext", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  brain.calls = [];
  const res = await read(ids.parentToken, ids.learnerId);
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.learnerId, ids.learnerId);
  assert.equal(body.weekStart, ids.weekStart);
  assert.equal(body.weekEnd, ids.weekEnd);
  assert.equal(body.degraded, false);
  assert.equal(body.readOnly, false);
  assert.deepEqual(body.sources.map((s: any) => s.subject), ["math", "reading", "science", "social_studies"]);

  const math = bySubject(body, "math");
  assert.equal(math.kind, "class_source");
  assert.equal(math.reason, "class_assignment_active");
  assert.equal(math.versionId, ids.mathNow);
  assert.equal(math.weeklyPlanId, null);
  assert.equal(math.title, "Math 5 Syllabus");
  assert.equal(math.classroomName, "Math 5");
  assert.deepEqual(math.unit, { id: ids.unitId, title: "Fractions" });
  assert.equal(math.objectives.length, 2);
  assert.deepEqual(math.comingNext.map((c: any) => [c.kind, c.versionId, c.title]), [
    ["class_source", ids.mathNext, "Math 5 Term 2"],
  ]);
  assert.ok(math.comingNext[0].effectiveFrom > ids.weekEnd);

  // The class the learner was removed from contributes nothing — not a
  // source, not an upcoming item, not an "expired" hint.
  const science = bySubject(body, "science");
  assert.equal(science.kind, "none");
  assert.equal(science.reason, "no_published_source");
  assert.deepEqual(science.comingNext, []);
  assert.ok(!JSON.stringify(body).includes(ids.scienceOld));

  // The current week asks the resolver its own "today" (no `on`), once per subject.
  assert.deepEqual(brain.calls.map((c) => c.subject).sort(), ["math", "reading", "science", "social_studies"]);
  assert.ok(brain.calls.every((c) => c.on === null));
});

test("a READY parent weekly plan for this week is the source; the class source is reported as not in use", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  const plan = await addPlan({});
  try {
    const math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.equal(math.kind, "parent_weekly_plan");
    assert.equal(math.reason, "parent_plan_this_week");
    assert.equal(math.weeklyPlanId, plan.id);
    assert.deepEqual(math.objectives.map((o: any) => o.text), ["Round decimals to the nearest tenth", "Order decimals"]);
    assert.deepEqual(math.notInUse.map((n: any) => [n.kind, n.versionId, n.why]), [
      ["class_source", ids.mathNow, "weekly_plan_in_use"],
    ]);
  } finally {
    await clearPlans();
  }
});

test("a parent plan needing correction or in conflict never becomes the source: the class source stays, with the reason", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  try {
    const needs = await addPlan({ state: "NEEDS_CORRECTION", needsCorrection: { missing: ["objectives"] }, objectives: [] });
    let math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.equal(math.kind, "class_source");
    assert.equal(math.reason, "class_overrides_parent_plan");
    assert.equal(math.versionId, ids.mathNow);
    assert.equal(math.weeklyPlanId, null);
    assert.deepEqual(math.notInUse.map((n: any) => [n.weeklyPlanId, n.why]), [[needs.id, "needs_correction"]]);
    await clearPlans();

    // No class source either: the none-reason says why nothing is in use.
    brain.answers = {};
    await addPlan({ state: "NEEDS_CORRECTION", needsCorrection: { missing: ["weekOf"] }, weekStart: null, weekEnd: null });
    math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.deepEqual([math.kind, math.reason, math.weeklyPlanId], ["none", "plan_needs_correction", null]);
    await clearPlans();

    const live = await addPlan({});
    const conflicted = await addPlan({ state: "CONFLICT", conflictWithId: live.id });
    math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.equal(math.kind, "parent_weekly_plan", "the live plan keeps serving; the conflicting one does not replace it");
    assert.equal(math.weeklyPlanId, live.id);
    assert.ok(math.notInUse.some((n: any) => n.weeklyPlanId === conflicted.id && n.why === "in_conflict"));
    await clearPlans();

    await addPlan({ state: "CONFLICT" });
    math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.deepEqual([math.kind, math.reason], ["none", "plan_in_conflict"]);
  } finally {
    await clearPlans();
  }
});

test("a plan whose author no longer teaches the learner does not serve (relationship re-checked at read)", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  const plan = await addPlan({ createdBy: ids.formerTeacherId });
  try {
    const math = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.equal(math.kind, "class_source");
    assert.equal(math.reason, "class_overrides_parent_plan");
    assert.deepEqual(math.notInUse.map((n: any) => [n.weeklyPlanId, n.why]), [[plan.id, "author_not_teaching"]]);
  } finally {
    await clearPlans();
  }
});

test("future-dated plans appear only in comingNext; asking for that week resolves on its first day", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = {};
  const nextStart = isoPlusDays(ids.weekStart, 7);
  const nextEnd = isoPlusDays(ids.weekEnd, 7);
  const plan = await addPlan({ weekStart: nextStart, weekEnd: nextEnd });
  try {
    const now = bySubject((await read(ids.parentToken, ids.learnerId)).json(), "math");
    assert.equal(now.kind, "none");
    assert.equal(now.reason, "outside_effective_window");
    assert.equal(now.weeklyPlanId, null);
    assert.deepEqual(now.objectives, []);
    assert.deepEqual(
      now.comingNext.map((c: any) => [c.kind, c.weeklyPlanId, c.effectiveFrom]),
      [
        ["parent_weekly_plan", plan.id, nextStart],
        ["class_source", null, isoPlusDays(ids.weekEnd, 20)],
      ],
    );

    brain.calls = [];
    const res = await read(ids.parentToken, ids.learnerId, isoPlusDays(nextStart, 3));
    const body = res.json();
    assert.equal(body.weekStart, nextStart);
    assert.equal(body.weekEnd, nextEnd);
    assert.equal(body.resolvedFor, nextStart);
    assert.ok(brain.calls.length > 0 && brain.calls.every((c) => c.on === nextStart), "the resolver is asked for that week's date");
    const then = bySubject(body, "math");
    assert.equal(then.kind, "parent_weekly_plan");
    assert.equal(then.weeklyPlanId, plan.id);
  } finally {
    await clearPlans();
  }
});

test("resolver down: degraded with unknown subjects — never an empty 'no source' answer", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  await addPlan({});
  try {
    brain.down = true;
    const all = (await read(ids.parentToken, ids.learnerId)).json();
    assert.equal(all.degraded, true);
    assert.equal(all.sources.length, 4);
    for (const s of all.sources) {
      assert.equal(s.kind, "unknown");
      assert.equal(s.reason, "resolver_unavailable");
      assert.equal(s.weeklyPlanId, null);
      assert.deepEqual(s.objectives, []);
    }
    brain.down = false;

    // One subject failing (5xx, or a typed `unavailable`) degrades only it.
    brain.answers = { math: publishedMath(ids), science: null, reading: { resolutionState: "unavailable", degradationReason: "resolver_unavailable" } };
    const partial = (await read(ids.parentToken, ids.learnerId)).json();
    assert.equal(partial.degraded, true);
    assert.deepEqual(partial.degradedSubjects, ["reading", "science"]);
    assert.equal(bySubject(partial, "science").kind, "unknown");
    assert.equal(bySubject(partial, "reading").kind, "unknown");
    assert.equal(bySubject(partial, "math").kind, "parent_weekly_plan");
    assert.equal(bySubject(partial, "social_studies").kind, "none");
  } finally {
    brain.down = false;
    await clearPlans();
  }
});

test("a public/standards source is not a class source; a break day keeps the class source without claiming a unit", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = {
    math: {
      sourceStatus: "standards_catalogue",
      curriculumSource: "teacher_uploaded_plan",
      curriculumVersionId: null,
      resolutionState: "resolved",
      breakTarget: { mode: "preview" },
      activeUnit: null,
      provenance: { assignmentId: ids.mathAssignmentId, effectiveDate: ids.today },
    },
    science: {
      sourceStatus: "published",
      curriculumSource: "jurisdictional_curriculum",
      curriculumVersionId: ids.scienceOld,
      resolutionState: "resolved",
      provenance: { assignmentId: null },
    },
  };
  const body = (await read(ids.parentToken, ids.learnerId)).json();
  const math = bySubject(body, "math");
  assert.deepEqual([math.kind, math.reason, math.versionId, math.classroomName], ["class_source", "class_assignment_active", ids.mathNow, "Math 5"]);
  assert.equal(math.unit, null);
  assert.deepEqual(math.objectives, []);
  const science = bySubject(body, "science");
  assert.equal(science.kind, "none");
  assert.equal(science.versionId, null);
});

test("read-only viewers get the same truth with readOnly: true; only the parent is not read-only", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  const parent = (await read(ids.parentToken, ids.learnerId)).json();
  const caregiver = await read(ids.caregiverToken, ids.learnerId);
  assert.equal(caregiver.statusCode, 200);
  assert.equal(caregiver.json().readOnly, true);
  assert.deepEqual(caregiver.json().sources, parent.sources);
  const admin = await read(ids.adminToken, ids.learnerId);
  assert.equal(admin.statusCode, 200);
  assert.equal(admin.json().readOnly, true);
  assert.equal(parent.readOnly, false);
});

test("access: no token, a stranger, another tenant, a teacher and an ungranted caregiver are all refused before any read", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  brain.answers = { math: publishedMath(ids) };
  brain.calls = [];
  const anon = await app.inject({ method: "GET", url: `/api/family/learners/${ids.learnerId}/curriculum/effective-sources` });
  assert.equal(anon.statusCode, 401);
  for (const [who, token] of [
    ["stranger parent", ids.strangerToken],
    ["other-tenant parent", ids.foreignToken],
    ["teacher", ids.teacherToken],
    ["caregiver without a grant", ids.looseCaregiverToken],
  ] as const) {
    const res = await read(token, ids.learnerId);
    assert.ok(res.statusCode === 403 || res.statusCode === 404, `${who}: ${res.statusCode}`);
    assert.ok(!res.body.includes(ids.mathNow), `${who}: no curriculum data in a refusal`);
  }
  // A caregiver's grant is per learner: the sibling is not readable.
  const sibling = await read(ids.caregiverToken, ids.siblingId);
  assert.ok(sibling.statusCode === 403 || sibling.statusCode === 404);
  assert.equal(brain.calls.length, 0, "the resolver is never consulted for a refused viewer");

  // The parent's other child is in no class: none of the first child's sources leak.
  brain.answers = {};
  const own = await read(ids.parentToken, ids.siblingId);
  assert.equal(own.statusCode, 200);
  assert.ok(own.json().sources.every((s: any) => s.kind === "none" && s.comingNext.length === 0));
  assert.ok(!own.body.includes(ids.mathNow) && !own.body.includes(ids.mathNext));
});

test("bad input: a malformed learner id or weekOf is a 400, not a guess", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  assert.equal((await read(ids.parentToken, "not-a-uuid")).statusCode, 400);
  assert.equal((await read(ids.parentToken, ids.learnerId, "2026-02-30")).statusCode, 400);
  assert.equal((await read(ids.parentToken, ids.learnerId, "next-week")).statusCode, 400);
  // Any day of a week normalises to that week's Monday–Sunday.
  const res = (await read(ids.parentToken, ids.learnerId, "2026-03-04")).json();
  assert.deepEqual([res.weekStart, res.weekEnd], ["2026-03-02", "2026-03-08"]);
});
