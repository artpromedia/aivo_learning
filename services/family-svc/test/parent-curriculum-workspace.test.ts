import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const STORAGE_DIR = mkdtempSync(path.join(tmpdir(), "dv3-parent-curriculum-"));
const originalStorageDir = process.env.SYLLABUS_STORAGE_DIR;
const originalS3Bucket = process.env.SYLLABUS_S3_BUCKET;
const originalFeatureFlag = process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL;
process.env.SYLLABUS_STORAGE_DIR = STORAGE_DIR;
delete process.env.SYLLABUS_S3_BUCKET;

let shared: { app: any; db: any; schema: any; teardown: () => Promise<void> } | null = null;
const realFetch = globalThis.fetch;
const originalNodeEnv = process.env.NODE_ENV;

async function bootstrap() {
  if (shared) return shared;
  process.env.NODE_ENV = "test";
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "true";
  const Fastify = (await import("fastify")).default;
  const schema = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const { registerCurriculumHubRoutes } = await import("../src/routes/curriculum-hub.js");
  await initKeys();
  const { db, teardown } = await schema.provisionTestDatabase();
  const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 });
  (app as any).db = db;
  await registerCurriculumWorkspaceRoutes(app);
  await registerCurriculumHubRoutes(app);
  await app.ready();
  shared = { app, db, schema, teardown: async () => { await app.close(); await teardown(); } };
  return shared;
}

after(async () => {
  if (shared) await shared.teardown();
  shared = null;
  globalThis.fetch = realFetch;
  rmSync(STORAGE_DIR, { recursive: true, force: true });
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalFeatureFlag === undefined) delete process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL;
  else process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = originalFeatureFlag;
  if (originalStorageDir === undefined) delete process.env.SYLLABUS_STORAGE_DIR;
  else process.env.SYLLABUS_STORAGE_DIR = originalStorageDir;
  if (originalS3Bucket === undefined) delete process.env.SYLLABUS_S3_BUCKET;
  else process.env.SYLLABUS_S3_BUCKET = originalS3Bucket;
});

let counter = 0;
const uniq = (prefix: string) => `${prefix}-${Date.now()}-${++counter}`;

async function world(db: any, schema: any, mode: string | null = null) {
  const [tenant] = await db.insert(schema.tenants).values({ name: uniq("dv3-family"), type: "B2C_FAMILY" }).returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Parent", role: "PARENT", email: `${uniq("parent")}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Learner", role: "LEARNER", email: `${uniq("learner")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Learner",
      gradeLevel: "4",
      schoolingMode: mode,
    } as any)
    .returning();
  return { tenant, parent, learner };
}

async function token(user: any, tenantId: string, role = "PARENT") {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: user.id, tenantId, role, email: user.email }, "10m");
}

async function parentRequest(
  app: any,
  user: any,
  tenantId: string,
  method: "GET" | "POST" | "PUT",
  url: string,
  payload?: unknown,
) {
  return app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${await token(user, tenantId)}` },
    payload,
  });
}

async function hubRequest(app: any, user: any, tenantId: string, learnerId: string, role = "PARENT") {
  globalThis.fetch = (async () => new Response("", { status: 503 })) as typeof fetch;
  return app.inject({
    method: "GET",
    url: `/api/family/learners/${learnerId}/curriculum`,
    headers: { authorization: `Bearer ${await token(user, tenantId, role)}` },
  });
}

test("DV3: flag-off, non-guardian, and enrolled learners are refused", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const off = process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL;
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "false";
  const flagOff = await parentRequest(
    app,
    parent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${learner.id}/documents`,
    {},
  );
  assert.equal(flagOff.statusCode, 404);
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = off ?? "true";

  const [otherParent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Other", role: "PARENT", email: `${uniq("other")}@test.local` } as any)
    .returning();
  const nonGuardian = await parentRequest(
    app,
    otherParent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${learner.id}/documents`,
    {},
  );
  assert.equal(nonGuardian.statusCode, 403);

  await db.update(schema.learners).set({ schoolingMode: "in_school" }).where((await import("drizzle-orm")).eq(schema.learners.id, learner.id));
  const enrolled = await parentRequest(
    app,
    parent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${learner.id}/documents`,
    {},
  );
  assert.equal(enrolled.statusCode, 409);
  assert.deepEqual(enrolled.json(), { error: "school_enrolled" });

  await db.update(schema.learners).set({ schoolingMode: null }).where((await import("drizzle-orm")).eq(schema.learners.id, learner.id));
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Teacher", role: "TEACHER", email: `${uniq("teacher")}@test.local` } as any)
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    source: "parent_invited",
  } as any);
  const acceptedTeacher = await parentRequest(
    app,
    parent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${learner.id}/documents`,
    {},
  );
  assert.equal(acceptedTeacher.statusCode, 409);
  assert.deepEqual(acceptedTeacher.json(), { error: "school_enrolled" });

  const [classroomLearnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Classroom Learner", role: "LEARNER", email: `${uniq("learner")}@test.local` } as any)
    .returning();
  const [classroomLearner] = await db
    .insert(schema.learners)
    .values({
      tenantId: tenant.id,
      userId: classroomLearnerUser.id,
      parentId: parent.id,
      name: "Classroom Learner",
      schoolingMode: null,
    } as any)
    .returning();
  const [school] = await db
    .insert(schema.schools)
    .values({ tenantId: tenant.id, name: "Test School" } as any)
    .returning();
  const [classroom] = await db
    .insert(schema.classrooms)
    .values({ tenantId: tenant.id, schoolId: school.id, name: "Grade 4" } as any)
    .returning();
  await db.insert(schema.classroomEnrollments).values({
    classroomId: classroom.id,
    learnerId: classroomLearner.id,
  } as any);
  const classroomEnrollment = await parentRequest(
    app,
    parent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${classroomLearner.id}/documents`,
    {},
  );
  assert.equal(classroomEnrollment.statusCode, 409);
  assert.deepEqual(classroomEnrollment.json(), { error: "school_enrolled" });
});

test("DV3 hub: parent-home verdict is disabled when the feature flag is off", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const oldFlag = process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL;
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "false";
  const response = await hubRequest(app, parent, tenant.id, learner.id);
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json().parentHomeCurriculum, {
    enabled: false,
    eligible: false,
    reason: "flag_off",
  });
  assert.deepEqual(response.json().subjects[0].honesty, {
    state: null,
    standardsStandIn: null,
  });
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = oldFlag ?? "true";
});

test("DV3 hub: homeschool owner receives an eligible parent-home verdict", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "true";
  const response = await hubRequest(app, parent, tenant.id, learner.id);
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json().parentHomeCurriculum, {
    enabled: true,
    eligible: true,
    reason: null,
  });
});

test("DV3 hub: active classroom enrollment blocks parent-home eligibility", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Classroom Teacher", role: "TEACHER", email: `${uniq("class-teacher")}@test.local` } as any)
    .returning();
  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: uniq("school") } as any).returning();
  const [classroom] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: tenant.id, name: uniq("classroom"), teacherId: teacher.id } as any)
    .returning();
  await db.insert(schema.classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id } as any);
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "true";
  const response = await hubRequest(app, parent, tenant.id, learner.id);
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json().parentHomeCurriculum, {
    enabled: true,
    eligible: false,
    reason: "school_enrolled",
  });
});

test("DV3 hub: an accepted teacher link blocks parent-home eligibility without schoolId", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Linked Teacher", role: "TEACHER", email: `${uniq("linked-teacher")}@test.local` } as any)
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
    source: "parent_invited",
  } as any);
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "true";
  const response = await hubRequest(app, parent, tenant.id, learner.id);
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(learner.schoolId, null);
  assert.deepEqual(response.json().parentHomeCurriculum, {
    enabled: true,
    eligible: false,
    reason: "school_enrolled",
  });
});

test("DV3 hub: a read-only caregiver receives not_owner", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const [caregiver] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Caregiver", role: "CAREGIVER", email: `${uniq("caregiver")}@test.local` } as any)
    .returning();
  await db.insert(schema.learnerCaregivers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    caregiverEmail: caregiver.email,
    caregiverUserId: caregiver.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  process.env.AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL = "true";
  const response = await hubRequest(app, caregiver, tenant.id, learner.id, "CAREGIVER");
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().readOnly, true);
  assert.deepEqual(response.json().parentHomeCurriculum, {
    enabled: true,
    eligible: false,
    reason: "not_owner",
  });
});

test("DV3 hub: a failed verdict lookup degrades to flag_off without failing the hub", { skip: SKIP }, async () => {
  const { db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  const Fastify = (await import("fastify")).default;
  const { registerCurriculumHubRoutes } = await import("../src/routes/curriculum-hub.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCurriculumHubRoutes(app, {
    resolveParentHomeCurriculumVerdict: async () => {
      throw new Error("eligibility lookup failed");
    },
  });
  await app.ready();
  try {
    const response = await hubRequest(app, parent, tenant.id, learner.id);
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json().parentHomeCurriculum, {
      enabled: false,
      eligible: false,
      reason: "flag_off",
    });
  } finally {
    await app.close();
  }
});

test("DV3: upload, parse, edit, and publish create an unverified parent source and LEARNER-only assignment", { skip: SKIP }, async () => {
  const { app, db, schema } = await bootstrap();
  const { tenant, parent, learner } = await world(db, schema);
  globalThis.fetch = (async (input: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/curriculum/parse-term")) {
      return new Response(JSON.stringify({
        subject: "math",
        total_terms: 1,
        unit_count: 1,
        terms: [{ term_number: 1, units: [{ title: "Fractions", learning_objectives: ["Add fractions"] }] }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ status: "ok" }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  const upload = await parentRequest(
    app,
    parent,
    tenant.id,
    "POST",
    `/api/parent/curriculum/learners/${learner.id}/documents`,
    {
      filename: "fractions.txt",
      contentType: "text/plain",
      contentBase64: Buffer.from("Fractions: add fractions.").toString("base64"),
      subject: "math",
      title: "Fractions",
      gradeLevel: "4",
    },
  );
  assert.equal(upload.statusCode, 201, upload.body);
  const documentId = upload.json().document.id;
  const [document] = await db.select().from(schema.curriculumDocuments).where((await import("drizzle-orm")).eq(schema.curriculumDocuments.id, documentId));
  const [source] = await db.select().from(schema.curriculumSources).where((await import("drizzle-orm")).eq(schema.curriculumSources.id, document.sourceId));
  assert.equal(source.authorityType, "parent_homeschool");
  assert.equal(source.authorityRef, parent.id);
  assert.equal(source.sourceType, "authored");
  assert.equal(source.verificationStatus, "unverified");

  const { runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  for (let i = 0; i < 30; i++) {
    const [job] = await db.select().from(schema.curriculumParseJobs).where((await import("drizzle-orm")).eq(schema.curriculumParseJobs.documentId, documentId));
    if (job?.status === "succeeded") break;
    await runOneParseJob(db, new Date(Date.now() + 1_000), { tenantIds: [tenant.id] });
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  const [job] = await db.select().from(schema.curriculumParseJobs).where((await import("drizzle-orm")).eq(schema.curriculumParseJobs.documentId, documentId));
  assert.equal(job.status, "succeeded");
  const versionId = job.resultVersionId;
  const versionUrl = `/api/parent/curriculum/learners/${learner.id}/versions/${versionId}`;
  const detail = await parentRequest(app, parent, tenant.id, "GET", versionUrl);
  assert.equal(detail.statusCode, 200, detail.body);
  const edited = await parentRequest(app, parent, tenant.id, "PUT", `${versionUrl}/units`, {
    expectedRevision: detail.json().revision.number,
    units: [{ title: "Fractions", orderIndex: 0, objectives: [{ objectiveText: "Add fractions" }] }],
  });
  assert.equal(edited.statusCode, 200, edited.body);
  const [districtAdmin] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "District Admin", role: "DISTRICT_ADMIN", email: `${uniq("district-admin")}@test.local` } as any)
    .returning();
  const [districtSource] = await db
    .insert(schema.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "district",
      authorityName: "District",
      authorityRef: districtAdmin.id,
      sourceType: "teacher_supplied",
      verificationStatus: "verified",
      createdBy: districtAdmin.id,
    } as any)
    .returning();
  const [districtVersion] = await db
    .insert(schema.curriculumVersions)
    .values({
      sourceId: districtSource.id,
      tenantId: tenant.id,
      title: "District Fractions",
      subject: "math",
      gradeLevel: "4",
      status: "PUBLISHED",
      createdBy: districtAdmin.id,
    } as any)
    .returning();
  const [districtAssignment] = await db
    .insert(schema.curriculumAssignments)
    .values({
      curriculumVersionId: districtVersion.id,
      tenantId: tenant.id,
      scopeType: "LEARNER",
      scopeId: learner.id,
      subject: "math",
      gradeLevel: "4",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      status: "active",
      assignedBy: districtAdmin.id,
      reason: "district_publish",
      authorityLevel: "district",
    } as any)
    .returning();
  const current = await parentRequest(app, parent, tenant.id, "GET", versionUrl);
  const published = await parentRequest(app, parent, tenant.id, "POST", `${versionUrl}/publish`, {
    expectedRevision: current.json().revision.number,
  });
  assert.equal(published.statusCode, 200, published.body);
  const assignments = await db
    .select()
    .from(schema.curriculumAssignments)
    .where((await import("drizzle-orm")).eq(schema.curriculumAssignments.curriculumVersionId, versionId));
  assert.equal(assignments.length, 1);
  assert.equal(assignments[0].scopeType, "LEARNER");
  assert.equal(assignments[0].scopeId, learner.id);
  assert.equal(assignments[0].tenantId, tenant.id);
  assert.equal(assignments[0].authorityLevel, "parent");
  assert.equal(assignments[0].precedence, -1);
  const [savedDistrictAssignment] = await db
    .select()
    .from(schema.curriculumAssignments)
    .where((await import("drizzle-orm")).eq(schema.curriculumAssignments.id, districtAssignment.id));
  assert.equal(savedDistrictAssignment.status, "active", "a parent publish must not supersede the district's assignment");
  assert.equal(savedDistrictAssignment.authorityLevel, "district");

  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Teacher", role: "TEACHER", email: `${uniq("teacher")}@test.local` } as any)
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    source: "parent_invited",
  } as any);
  const [teacherSource] = await db
    .insert(schema.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Teacher",
      authorityRef: teacher.id,
      sourceType: "teacher_upload",
      verificationStatus: "unverified",
      createdBy: teacher.id,
    } as any)
    .returning();
  const [teacherVersion] = await db
    .insert(schema.curriculumVersions)
    .values({
      sourceId: teacherSource.id,
      tenantId: tenant.id,
      title: "Teacher Fractions",
      subject: "math",
      status: "NEEDS_REVIEW",
      createdBy: teacher.id,
    } as any)
    .returning();
  await db.insert(schema.curriculumVersionUnits).values({
    versionId: teacherVersion.id,
    orderIndex: 0,
    title: "Teacher Fractions",
  } as any);
  const teacherPublish = await schema.publishCurriculumVersion(db, {
    versionId: teacherVersion.id,
    actorId: teacher.id,
    actorRole: "TEACHER",
    tenantId: tenant.id,
    scopes: [{ scopeType: "LEARNER", scopeId: learner.id, tenantId: tenant.id }],
    effectiveFrom: new Date().toISOString().slice(0, 10),
    authorityLevel: "teacher",
    reason: "teacher_publish",
    publishableStatuses: ["NEEDS_REVIEW", "APPROVED"],
    sourceService: "family-svc",
  });
  assert.equal(teacherPublish.ok, true, "a live parent assignment does not block teacher publication");
  const liveAssignments = await db
    .select()
    .from(schema.curriculumAssignments)
    .where(
      (await import("drizzle-orm")).and(
        (await import("drizzle-orm")).eq(schema.curriculumAssignments.scopeType, "LEARNER"),
        (await import("drizzle-orm")).eq(schema.curriculumAssignments.scopeId, learner.id),
      ),
    );
  const teacherAssignment = liveAssignments.find((assignment: any) => assignment.curriculumVersionId === teacherVersion.id);
  const parentAssignment = liveAssignments.find((assignment: any) => assignment.curriculumVersionId === versionId);
  const stillLiveDistrictAssignment = liveAssignments.find((assignment: any) => assignment.curriculumVersionId === districtVersion.id);
  assert.equal(teacherAssignment?.authorityLevel, "teacher");
  assert.equal(teacherAssignment?.precedence, 0);
  assert.equal(parentAssignment?.status, "active");
  assert.equal(stillLiveDistrictAssignment?.status, "active");
  assert.ok(teacherAssignment.precedence > parentAssignment.precedence);

  const { tenant: otherTenant, parent: otherParent, learner: otherLearner } = await world(db, schema);
  const crossTenant = await parentRequest(
    app,
    otherParent,
    otherTenant.id,
    "GET",
    `/api/parent/curriculum/learners/${otherLearner.id}/versions/${versionId}`,
  );
  assert.equal(crossTenant.statusCode, 404);
});
