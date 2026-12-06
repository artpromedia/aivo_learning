/**
 * B03 / G-014 — learning-svc's requireLearnerAccess is relationship-based.
 *
 * Proves against a real Postgres, through the real app and auth hook, on the
 * CBM progress routes (GET read, POST probe write):
 *   - same-tenant membership is never a relationship: an unrelated parent or
 *     learner in the learner's own tenant gets 404 `{ error: "not_found" }`,
 *     the exact body an unknown learner gets, and a refused write leaves no row;
 *   - the parent of record, a teacher with an ACCEPTED grant and a named
 *     service-token caller pass; a teacher whose grant is only PENDING does not;
 *   - a client `x-tenant-id` header is never authority;
 *   - platform support needs an x-support-reason, is audited, and is read-only;
 *     a same-tenant district admin needs the reason too and is audited.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "test-internal-token";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip();

const SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN;

let app: any;
let db: any;
let closeDb: any;

interface Fixture {
  tenantId: string;
  otherTenantId: string;
  learnerId: string;
  seriesId: string;
  tokens: {
    guardian: string;
    unrelatedParent: string;
    unrelatedLearner: string;
    grantedTeacher: string;
    pendingTeacher: string;
    classTeacher: string;
    otherClassTeacher: string;
    foreignParent: string;
    platformAdmin: string;
    districtAdmin: string;
  };
}

let fx: Fixture;

async function seed(): Promise<Fixture> {
  const { tenants, users, learners, learnerAccessGrants, cbmSeries } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b03-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [other] = await db.insert(tenants).values({ name: `b03-other-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (tenantId: string, role: string, tag: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: `B03 ${tag}`, email: `b03-${tag}-${stamp}@test.local`, role } as any)
      .returning();
    return u;
  };
  const parent = await mkUser(t.id, "PARENT", "parent");
  const child = await mkUser(t.id, "LEARNER", "child");
  const otherParent = await mkUser(t.id, "PARENT", "other-parent");
  const otherChild = await mkUser(t.id, "LEARNER", "other-child");
  const teacher = await mkUser(t.id, "TEACHER", "teacher");
  const pendingTeacher = await mkUser(t.id, "TEACHER", "pending-teacher");
  const foreignParent = await mkUser(other.id, "PARENT", "foreign-parent");
  const admin = await mkUser(other.id, "PLATFORM_ADMIN", "platform-admin");
  const districtAdmin = await mkUser(t.id, "DISTRICT_ADMIN", "district-admin");

  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B03 Learner", gradeLevel: "3" } as any)
    .returning();
  // A second family in the same tenant: its learner is "same tenant, unrelated".
  await db
    .insert(learners)
    .values({ tenantId: t.id, userId: otherChild.id, parentId: otherParent.id, name: "B03 Other", gradeLevel: "3" } as any)
    .returning();

  await db.insert(learnerAccessGrants).values([
    {
      tenantId: t.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: teacher.id,
      relationship: "district_teacher",
      invitationSource: "district",
      status: "ACCEPTED",
    },
    {
      tenantId: t.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: pendingTeacher.id,
      relationship: "parent_invited_teacher",
      invitationSource: "parent_invited",
      status: "PENDING",
    },
  ] as any);

  // A teacher who leads a class the learner is enrolled in; another who
  // leads a class without them.
  const { schools, classrooms, classroomEnrollments } = await import("@aivo/db");
  const classTeacher = await mkUser(t.id, "TEACHER", "class-teacher");
  const otherClassTeacher = await mkUser(t.id, "TEACHER", "other-class-teacher");
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `B03 School ${stamp}` } as any).returning();
  const [klass] = await db
    .insert(classrooms)
    .values({ tenantId: t.id, schoolId: school.id, name: "B03 3A", teacherId: classTeacher.id } as any)
    .returning();
  await db
    .insert(classrooms)
    .values({ tenantId: t.id, schoolId: school.id, name: "B03 3B", teacherId: otherClassTeacher.id } as any);
  await db.insert(classroomEnrollments).values({ classroomId: klass.id, learnerId: learner.id } as any);

  const seriesId = `b03-series-${stamp}`;
  await db.insert(cbmSeries).values({
    id: seriesId,
    tenantId: t.id,
    learnerId: learner.id,
    subject: "reading",
    instrument: "ORF",
    normSource: "national norms",
    baseline: 40,
    goal: 80,
  } as any);

  const tok = (u: any, role: string, tenantId: string) => signJWT({ sub: u.id, tenantId, role });
  return {
    tenantId: t.id,
    otherTenantId: other.id,
    learnerId: learner.id,
    seriesId,
    tokens: {
      guardian: await tok(parent, "PARENT", t.id),
      unrelatedParent: await tok(otherParent, "PARENT", t.id),
      unrelatedLearner: await tok(otherChild, "LEARNER", t.id),
      grantedTeacher: await tok(teacher, "TEACHER", t.id),
      pendingTeacher: await tok(pendingTeacher, "TEACHER", t.id),
      classTeacher: await tok(classTeacher, "TEACHER", t.id),
      otherClassTeacher: await tok(otherClassTeacher, "TEACHER", t.id),
      foreignParent: await tok(foreignParent, "PARENT", other.id),
      platformAdmin: await tok(admin, "PLATFORM_ADMIN", other.id),
      districtAdmin: await tok(districtAdmin, "DISTRICT_ADMIN", t.id),
    },
  };
}

function bearer(token: string, extra: Record<string, string> = {}) {
  return { authorization: `Bearer ${token}`, ...extra };
}

async function getProgress(headers: Record<string, string>, learnerId = fx.learnerId) {
  const res = await app.inject({ method: "GET", url: `/api/learning/progress/${learnerId}`, headers });
  return { status: res.statusCode, body: res.json() };
}

async function postProbe(headers: Record<string, string>, score = 50) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/progress/${fx.learnerId}/probe`,
    headers,
    payload: { seriesId: fx.seriesId, score, task: "B03 probe" },
  });
  return { status: res.statusCode, body: res.json() };
}

async function probeCount(): Promise<number> {
  const { cbmProbes } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(cbmProbes).where(eq(cbmProbes.seriesId, fx.seriesId));
  return rows.length;
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  await app.ready();
  fx = await seed();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await closeDb?.();
});

test("same-tenant unrelated parent GET progress → 404 not_found (same body as an unknown learner)", { skip: SKIP }, async () => {
  const unrelated = await getProgress(bearer(fx.tokens.unrelatedParent));
  assert.equal(unrelated.status, 404);
  assert.deepEqual(unrelated.body, { error: "not_found" });
  const unknown = await getProgress(bearer(fx.tokens.unrelatedParent), randomUUID());
  assert.equal(unknown.status, 404);
  assert.deepEqual(unknown.body, unrelated.body);
});

test("same-tenant unrelated learner POST CBM probe → 404 and no row written", { skip: SKIP }, async () => {
  const before = await probeCount();
  const res = await postProbe(bearer(fx.tokens.unrelatedLearner));
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: "not_found" });
  assert.equal(await probeCount(), before);
});

test("guardian (parent of record) → 200 on read and write", { skip: SKIP }, async () => {
  const read = await getProgress(bearer(fx.tokens.guardian));
  assert.equal(read.status, 200);
  assert.equal(read.body.learnerId, fx.learnerId);
  const before = await probeCount();
  const write = await postProbe(bearer(fx.tokens.guardian), 55);
  assert.equal(write.status, 200);
  assert.equal(await probeCount(), before + 1);
});

test("CC15 (EC2): the frameworks label names only frameworks this learner's alignments reach, never a default list", { skip: SKIP }, async () => {
  const { learnerStandards, standardAlignments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  // A WIDA standard exists in the tenant but is aligned to no one.
  await db.insert(learnerStandards).values({ id: `cc15-wida-${stamp}`, tenantId: fx.tenantId, framework: "WIDA", code: "ELD-1", description: "WIDA" } as any);
  const none = await getProgress(bearer(fx.tokens.guardian));
  assert.equal(none.status, 200);
  assert.equal(none.body.frameworks, "", "no alignment, no framework claimed");
  assert.ok(!String(none.body.frameworks).includes("WIDA"));

  await db.insert(learnerStandards).values({ id: `cc15-ccss-${stamp}`, tenantId: fx.tenantId, framework: "CCSS", code: "RF.3.3", description: "Decode words" } as any);
  await db.insert(standardAlignments).values({ id: `cc15-align-${stamp}`, tenantId: fx.tenantId, learnerId: fx.learnerId, standardId: `cc15-ccss-${stamp}`, lessons: 2, masteryPct: 40 } as any);
  const aligned = await getProgress(bearer(fx.tokens.guardian));
  assert.equal(aligned.status, 200);
  assert.equal(aligned.body.frameworks, "CCSS");
  assert.ok(aligned.body.standards.some((x: any) => x.code === "RF.3.3"));
});

test("teacher with an ACCEPTED grant → 200; a PENDING grant is not a relationship → 404", { skip: SKIP }, async () => {
  const granted = await getProgress(bearer(fx.tokens.grantedTeacher));
  assert.equal(granted.status, 200);
  const before = await probeCount();
  const write = await postProbe(bearer(fx.tokens.grantedTeacher), 60);
  assert.equal(write.status, 200);
  assert.equal(await probeCount(), before + 1);

  const pending = await getProgress(bearer(fx.tokens.pendingTeacher));
  assert.equal(pending.status, 404);
  assert.deepEqual(pending.body, { error: "not_found" });
  const pendingWrite = await postProbe(bearer(fx.tokens.pendingTeacher));
  assert.equal(pendingWrite.status, 404);
  assert.equal(await probeCount(), before + 1);
});

test("a teacher leading the learner's class → 200; a teacher of another class → 404", { skip: SKIP }, async () => {
  const rostered = await getProgress(bearer(fx.tokens.classTeacher));
  assert.equal(rostered.status, 200);
  const other = await getProgress(bearer(fx.tokens.otherClassTeacher));
  assert.equal(other.status, 404);
  assert.deepEqual(other.body, { error: "not_found" });
});

test("a client x-tenant-id header is ignored", { skip: SKIP }, async () => {
  // A foreign-tenant parent naming the learner's tenant gains nothing.
  const foreign = await getProgress(bearer(fx.tokens.foreignParent, { "x-tenant-id": fx.tenantId }));
  assert.equal(foreign.status, 404);
  // A same-tenant stranger naming it explicitly gains nothing either.
  const stranger = await getProgress(bearer(fx.tokens.unrelatedParent, { "x-tenant-id": fx.tenantId }));
  assert.equal(stranger.status, 404);
  // A header alone (no JWT, no service token) is unauthenticated.
  const bare = await getProgress({ "x-tenant-id": fx.tenantId, "x-internal-service": "tutor-svc" });
  assert.equal(bare.status, 401);
  // The guardian with a spoofed header still reads its own learner, scoped to the learner's tenant.
  const guardian = await getProgress(bearer(fx.tokens.guardian, { "x-tenant-id": fx.otherTenantId }));
  assert.equal(guardian.status, 200);
});

test("named service-token caller → 200; a delegated tenant scope must cover the learner", { skip: SKIP }, async () => {
  const svc = { "x-internal-service": "tutor-svc", "x-service-token": SERVICE_TOKEN };
  const ok = await getProgress(svc);
  assert.equal(ok.status, 200);
  const scoped = await getProgress({ ...svc, "x-tenant-id": fx.tenantId });
  assert.equal(scoped.status, 200);
  const before = await probeCount();
  const write = await postProbe(svc, 65);
  assert.equal(write.status, 200);
  assert.equal(await probeCount(), before + 1);
  const foreign = await getProgress({ ...svc, "x-tenant-id": fx.otherTenantId });
  assert.equal(foreign.status, 404);
  const anonymous = await getProgress({ "x-service-token": SERVICE_TOKEN });
  assert.notEqual(anonymous.status, 200, "a service caller must name itself");
  const wrong = await getProgress({ "x-internal-service": "tutor-svc", "x-service-token": `${SERVICE_TOKEN}x` });
  assert.equal(wrong.status, 401);
});

test("platform support: needs x-support-reason, is audited, and cannot write", { skip: SKIP }, async () => {
  const bare = await getProgress(bearer(fx.tokens.platformAdmin));
  assert.equal(bare.status, 404);

  const reason = `b03 ticket ${randomUUID()}`;
  const read = await getProgress(bearer(fx.tokens.platformAdmin, { "x-support-reason": reason }));
  assert.equal(read.status, 200);
  const { auditEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "LEARNER_SUPPORT_ACCESS"), eq(auditEvents.resourceId, fx.learnerId)));
  assert.ok(
    rows.some((r: any) => r.details?.supportReason === reason && r.details?.relationship === "platform_support"),
    "support drilldown is audited with its reason",
  );

  const before = await probeCount();
  const write = await postProbe(bearer(fx.tokens.platformAdmin, { "x-support-reason": reason }));
  assert.equal(write.status, 404);
  assert.equal(await probeCount(), before);
});

test("same-tenant district admin: tenant authority alone is not child-level access; a support reason is audited", { skip: SKIP }, async () => {
  const bare = await getProgress(bearer(fx.tokens.districtAdmin));
  assert.equal(bare.status, 404);
  const before = await probeCount();
  const bareWrite = await postProbe(bearer(fx.tokens.districtAdmin));
  assert.equal(bareWrite.status, 404);
  assert.equal(await probeCount(), before);

  const reason = `b03 district review ${randomUUID()}`;
  const read = await getProgress(bearer(fx.tokens.districtAdmin, { "x-support-reason": reason }));
  assert.equal(read.status, 200);
  const { auditEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "LEARNER_SUPPORT_ACCESS"), eq(auditEvents.resourceId, fx.learnerId)));
  assert.ok(rows.some((r: any) => r.details?.supportReason === reason && r.details?.relationship === "district_admin"));
});
