/**
 * Learner-baseline routes authorize through the canonical `canAccessLearner`
 * policy (plus the internal SERVICE principal), never ad hoc role checks:
 *
 *   GET  /api/assessments/learner/discovery/:learnerId/status
 *   POST /api/assessments/learner/discovery/:learnerId/chapter
 *   POST /api/assessments/learner/discovery/:learnerId/complete   (flag ON)
 *   GET  /api/assessments/learner/baseline/:learnerId             (flag ON)
 *   POST /api/ai/generate-baseline with a learner_id hint          (flag ON)
 *
 * Staff roles of another tenant, and unlinked / wrong-school staff of the
 * learner's own tenant, are refused with 403 before any learner data is read.
 *
 * Skips cleanly without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;
const FLAG = "AIVO_FEATURE_LEGACY_CLIENT_BASELINE";
const SERVICE_TOKEN = `svc-${randomUUID()}`;

let db: any;
let app: any;
let aiApp: any;
let aiCalls = 0;
let learnerId = "";
const tenantIds: string[] = [];
const t: Record<string, string> = {};
const envPrev: Record<string, string | undefined> = {};

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, schools, schoolAdminAssignments, parentAssessments } =
    await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  db = createDb(URL);

  const [tA] = await db.insert(tenants).values({ name: uniq("lba-a"), type: "B2B_DISTRICT" } as any).returning();
  const [tB] = await db.insert(tenants).values({ name: uniq("lba-b"), type: "B2B_DISTRICT" } as any).returning();
  tenantIds.push(tA.id, tB.id);
  const [schoolA] = await db.insert(schools).values({ tenantId: tA.id, name: uniq("school-a") } as any).returning();
  const [schoolA2] = await db.insert(schools).values({ tenantId: tA.id, name: uniq("school-a2") } as any).returning();
  const [schoolB] = await db.insert(schools).values({ tenantId: tB.id, name: uniq("school-b") } as any).returning();

  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@lba.test`, emailVerified: true } as any)
      .returning();
    return u as { id: string };
  };
  const tok = (u: { id: string }, role: string, tenantId: string, extra: Record<string, unknown> = {}) =>
    signJWT({ sub: u.id, tenantId, role, ...extra } as any, "10m");

  const parent = await mkUser(tA.id, "PARENT", "parent");
  const learnerUser = await mkUser(tA.id, "LEARNER", "kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tA.id,
      userId: learnerUser.id,
      parentId: parent.id,
      schoolId: schoolA.id,
      name: "K",
      gradeLevel: "3",
    } as any)
    .returning();
  learnerId = learner.id;
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId, tenantId: tA.id, parentId: parent.id });
  await db.insert(parentAssessments).values({
    tenantId: tA.id,
    learnerId,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    diagnoses: [],
    responses: {},
    completedAt: new Date(),
  } as any);

  const schoolAdmin = await mkUser(tA.id, "SCHOOL_ADMIN", "school-admin");
  await db.insert(schoolAdminAssignments).values({ tenantId: tA.id, userId: schoolAdmin.id, schoolId: schoolA.id, role: "SCHOOL_ADMIN" } as any);
  const wrongSchoolAdmin = await mkUser(tA.id, "SCHOOL_ADMIN", "school-admin-wrong");
  await db.insert(schoolAdminAssignments).values({ tenantId: tA.id, userId: wrongSchoolAdmin.id, schoolId: schoolA2.id, role: "SCHOOL_ADMIN" } as any);
  const unlinkedTeacher = await mkUser(tA.id, "TEACHER", "teacher-unlinked");
  const unlinkedTherapist = await mkUser(tA.id, "THERAPIST", "therapist-unlinked");
  const unlinkedCaregiver = await mkUser(tA.id, "CAREGIVER", "caregiver-unlinked");
  const foreignDistrictAdmin = await mkUser(tB.id, "DISTRICT_ADMIN", "district-admin-foreign");
  const foreignSchoolAdmin = await mkUser(tB.id, "SCHOOL_ADMIN", "school-admin-foreign");
  await db.insert(schoolAdminAssignments).values({ tenantId: tB.id, userId: foreignSchoolAdmin.id, schoolId: schoolB.id, role: "SCHOOL_ADMIN" } as any);
  const foreignSpedLead = await mkUser(tB.id, "SPED_LEAD", "sped-foreign");
  const foreignNonprofit = await mkUser(tB.id, "NONPROFIT_ADMIN", "nonprofit-foreign");
  const foreignParent = await mkUser(tB.id, "PARENT", "parent-foreign");

  Object.assign(t, {
    parent: await tok(parent, "PARENT", tA.id),
    learner: await tok(learnerUser, "LEARNER", tA.id),
    schoolAdmin: await tok(schoolAdmin, "SCHOOL_ADMIN", tA.id, { schoolId: schoolA.id }),
    wrongSchoolAdmin: await tok(wrongSchoolAdmin, "SCHOOL_ADMIN", tA.id, { schoolId: schoolA2.id }),
    unlinkedTeacher: await tok(unlinkedTeacher, "TEACHER", tA.id),
    unlinkedTherapist: await tok(unlinkedTherapist, "THERAPIST", tA.id),
    unlinkedCaregiver: await tok(unlinkedCaregiver, "CAREGIVER", tA.id),
    foreignDistrictAdmin: await tok(foreignDistrictAdmin, "DISTRICT_ADMIN", tB.id),
    foreignSchoolAdmin: await tok(foreignSchoolAdmin, "SCHOOL_ADMIN", tB.id, { schoolId: schoolB.id }),
    foreignSpedLead: await tok(foreignSpedLead, "SPED_LEAD", tB.id),
    foreignNonprofit: await tok(foreignNonprofit, "NONPROFIT_ADMIN", tB.id),
    foreignParent: await tok(foreignParent, "PARENT", tB.id),
  });

  // Fake ai-svc: any call reaching it means a denied caller got through.
  aiApp = Fastify({ logger: false });
  aiApp.post("/*", async () => {
    aiCalls += 1;
    return { questions: [], subjects: [], activities: [], note: "proxied" };
  });
  await aiApp.listen({ port: 0, host: "127.0.0.1" });
  for (const k of ["AI_SVC_URL", FLAG, "INTERNAL_SERVICE_TOKEN"]) envPrev[k] = process.env[k];
  process.env.AI_SVC_URL = `http://127.0.0.1:${(aiApp.server.address() as any).port}`;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  delete process.env[FLAG];

  const { registerLearnerBaselineRoutes } = await import("../src/routes/learner-baseline.js");
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerBaselineRoutes(app);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(envPrev)) {
    if (v === undefined) delete (process.env as any)[k];
    else (process.env as any)[k] = v;
  }
  const { sql } = await import("drizzle-orm");
  for (const tenantId of tenantIds) {
    await db
      .execute(sql`DELETE FROM assessment_responses WHERE attempt_id IN (SELECT id FROM assessment_attempts WHERE tenant_id = ${tenantId})`)
      .catch(() => {});
    for (const table of [
      "assessment_attempts",
      "baseline_readiness_snapshots",
      "baseline_requirement_sets",
      "adaptive_event_outbox",
      "parent_assessments",
      "school_admin_assignments",
      "learners",
      "users",
      "schools",
    ]) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`)).catch(() => {});
    }
    await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`).catch(() => {});
  }
  await app?.close();
  await aiApp?.close();
  await (db as any)?.$client?.end?.({ timeout: 2 });
});

const DENIED = [
  "foreignDistrictAdmin",
  "foreignSchoolAdmin",
  "foreignSpedLead",
  "foreignNonprofit",
  "foreignParent",
  "wrongSchoolAdmin",
  "unlinkedTeacher",
  "unlinkedTherapist",
  "unlinkedCaregiver",
] as const;

const bearer = (name: string) => ({ authorization: `Bearer ${t[name]}` });

const status = (headers: Record<string, string>) =>
  app.inject({ method: "GET", url: `/api/assessments/learner/discovery/${learnerId}/status`, headers });

test("status: other-tenant staff and unlinked same-tenant staff are refused", { skip: SKIP }, async () => {
  for (const name of DENIED) {
    const res = await status(bearer(name));
    assert.equal(res.statusCode, 403, `${name}: ${res.body}`);
    assert.equal(res.json().error, "Access denied", name);
    assert.equal(res.json().assessmentId, undefined, name);
  }
});

test("status: owner, learner self, the campus admin and the SERVICE principal still read it", { skip: SKIP }, async () => {
  for (const name of ["parent", "learner", "schoolAdmin"]) {
    const res = await status(bearer(name));
    assert.equal(res.statusCode, 200, `${name}: ${res.body}`);
    assert.equal(res.json().learnerId, learnerId, name);
  }
  const svc = await status({ "x-service-token": SERVICE_TOKEN, "x-internal-service": "web" });
  assert.equal(svc.statusCode, 200, svc.body);
  assert.equal(svc.json().parentAssessmentCompleted, true);
});

test("chapter: other-tenant staff and unlinked same-tenant staff never reach ai-svc", { skip: SKIP }, async () => {
  const before = aiCalls;
  for (const name of DENIED) {
    const res = await app.inject({
      method: "POST",
      url: `/api/assessments/learner/discovery/${learnerId}/chapter`,
      headers: bearer(name),
      payload: { chapter: { id: "math", subject: "MATH" } },
    });
    assert.equal(res.statusCode, 403, `${name}: ${res.body}`);
    assert.equal(res.json().error, "Access denied", name);
  }
  assert.equal(aiCalls, before, "no denied caller reached generation");
});

test("flag ON: complete, legacy baseline GET and generate-baseline refuse the same callers", { skip: SKIP }, async () => {
  process.env[FLAG] = "true";
  try {
    const before = aiCalls;
    for (const name of DENIED) {
      const complete = await app.inject({
        method: "POST",
        url: `/api/assessments/learner/discovery/${learnerId}/complete`,
        headers: bearer(name),
        payload: { totalCorrect: 1, totalAttempts: 1, chapterResults: [] },
      });
      assert.equal(complete.statusCode, 403, `complete ${name}: ${complete.body}`);

      const legacy = await app.inject({
        method: "GET",
        url: `/api/assessments/learner/baseline/${learnerId}`,
        headers: bearer(name),
      });
      assert.equal(legacy.statusCode, 403, `legacy ${name}: ${legacy.body}`);

      const generate = await app.inject({
        method: "POST",
        url: "/api/ai/generate-baseline",
        headers: bearer(name),
        payload: { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learnerId },
      });
      assert.equal(generate.statusCode, 403, `generate ${name}: ${generate.body}`);
    }
    assert.equal(aiCalls, before, "no denied caller reached ai-svc");

    const owner = await app.inject({
      method: "POST",
      url: "/api/ai/generate-baseline",
      headers: bearer("parent"),
      payload: { parent_assessment: { functioningLevel: "STANDARD" }, learner_id: learnerId },
    });
    assert.equal(owner.statusCode, 200, owner.body);
    assert.equal(owner.json().note, "proxied");
  } finally {
    delete process.env[FLAG];
  }
});
