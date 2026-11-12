/**
 * Baseline requirement-policy API (ADR 0014 Decision 1) — CRUD, versioning
 * immutability, source-authority rules, waivers, and read scoping:
 *   - PUT creates version n+1 and marks the old set SUPERSEDED (immutable);
 *   - idempotent PUT (identical content) returns the same version;
 *   - a parent PUT can never remove a district row (carried verbatim);
 *   - a parent cannot waive a district row (403);
 *   - a contributor sees ONLY their own requirement rows / readiness slice;
 *   - LEARNER tokens are refused; cross-tenant staff are refused.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

const tenantId = randomUUID();
const otherTenantId = randomUUID();
let parentId = "";
let learnerId = "";
let teacherId = "";
let otherTeacherId = "";
let teacherRelId = "";

let parentToken = "";
let districtToken = "";
let foreignDistrictToken = "";
let teacherToken = "";
let otherTeacherToken = "";
let learnerToken = "";
let learnerUserId = "";

async function seed() {
  const { tenants, users, learners, schools, learnerTeachers, parentAssessments } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ id: tenantId, name: "Req API Tenant", type: "B2C_FAMILY" } as any)
    .returning();
  await db
    .insert(tenants)
    .values({ id: otherTenantId, name: "Foreign Tenant", type: "B2C_FAMILY" } as any);
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        role,
        email: `req-api-${name.toLowerCase().replace(/\s+/g, "")}-${Date.now()}@test.local`,
      } as any)
      .returning();
    return u;
  };
  const parent = await mkUser("PARENT", "Parent One");
  const learnerUser = await mkUser("LEARNER", "Kid One");
  const teacher = await mkUser("TEACHER", "Ms Rivera");
  const otherTeacher = await mkUser("TEACHER", "Mr Chen");
  parentId = parent.id;
  learnerUserId = learnerUser.id;
  teacherId = teacher.id;
  otherTeacherId = otherTeacher.id;
  // The learner is enrolled at a campus of the district. A district admin's
  // policy authority rests on that campus being one of their district's
  // (lib/readiness-read-access.ts) — tenant membership alone is not scope.
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: "Requirements API Campus" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      schoolId: school.id,
      name: "Kid One",
      gradeLevel: "3",
    } as any)
    .returning();
  learnerId = learner.id;
  const [rel] = await db
    .insert(learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: "rivera@test.local",
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any)
    .returning();
  teacherRelId = rel.id;
  // Second ACCEPTED teacher (contributor-scoping negative case).
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: "chen@test.local",
    teacherUserId: otherTeacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  } as any);
  // Requirement-grade parent assessment so the parent gate is satisfied.
  await db.insert(parentAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: {},
    completedAt: new Date(),
  } as any);
}

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  app = await buildApp(db);
  await app.ready();
  await seed();
  parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
  districtToken = await signJWT({ sub: randomUUID(), role: "DISTRICT_ADMIN", tenantId } as any);
  foreignDistrictToken = await signJWT({
    sub: randomUUID(),
    role: "DISTRICT_ADMIN",
    tenantId: otherTenantId,
  } as any);
  teacherToken = await signJWT({ sub: teacherId, role: "TEACHER", tenantId } as any);
  otherTeacherToken = await signJWT({ sub: otherTeacherId, role: "TEACHER", tenantId } as any);
  learnerToken = await signJWT({ sub: learnerUserId, role: "LEARNER", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_teachers WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM schools WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN (${tenantId}, ${otherTenantId})`);
  await app.close();
  if (teardown) await teardown();
});

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

test("GET requirements auto-creates the system-default v1 set for the parent", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.requirementSet.version, 1);
  assert.equal(body.requirementSet.source, "system");
  assert.equal(body.requirements.length, 1);
  assert.equal(body.requirements[0].evidenceType, "parent_assessment");
  assert.equal(body.requirements[0].waiverAllowed, false, "system minimum is never waivable");
});

test("PUT (parent) creates v2, supersedes v1; idempotent re-PUT keeps the version", { skip: SKIP }, async () => {
  const payload = {
    requirements: [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: teacherRelId,
        assessorUserId: teacherId,
        required: true,
      },
    ],
  };
  const res = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
    payload,
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.changed, true);
  assert.equal(body.requirementSet.version, 2);
  assert.match(body.requirementSet.policyHash, /^sha256:/);
  // v2 carries the system parent row + the new parent-sourced teacher row.
  const types = body.requirements.map((r: any) => [r.evidenceType, r.source]);
  assert.deepEqual(
    types.sort(),
    [
      ["parent_assessment", "system"],
      ["teacher_assessment", "parent"],
    ].sort(),
  );

  const { baselineRequirementSets } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const sets = await db
    .select()
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learnerId));
  const v1 = sets.find((s: any) => s.version === 1);
  const v2 = sets.find((s: any) => s.version === 2);
  assert.equal(v1.status, "superseded", "v1 is immutable history");
  assert.equal(v2.status, "active");
  assert.equal(v2.supersedesId, v1.id, "supersedes lineage");

  // Same content again → NO new version.
  const again = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
    payload,
  });
  assert.equal(again.statusCode, 200, again.body);
  const againBody = again.json() as any;
  assert.equal(againBody.changed, false, "idempotent PUT");
  assert.equal(againBody.requirementSet.version, 2);
});

test("district PUT adds an org row; a parent PUT cannot remove it", { skip: SKIP }, async () => {
  const districtPut = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(districtToken),
    payload: {
      requirements: [
        {
          evidenceType: "therapist_assessment",
          requirementScope: "discipline_any",
          discipline: "speech",
          required: true,
          waiverAllowed: false,
        },
      ],
    },
  });
  assert.equal(districtPut.statusCode, 200, districtPut.body);
  const districtBody = districtPut.json() as any;
  assert.equal(districtBody.requirementSet.version, 3);
  assert.equal(districtBody.requirementSet.source, "district");
  const districtRow = districtBody.requirements.find((r: any) => r.source === "district");
  assert.equal(districtRow.evidenceType, "therapist_assessment");
  // Parent + system rows carried forward verbatim.
  assert.ok(districtBody.requirements.some((r: any) => r.source === "system"));
  assert.ok(districtBody.requirements.some((r: any) => r.source === "parent"));

  // The parent now clears THEIR rows — the district + system rows survive.
  const parentPut = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
    payload: { requirements: [] },
  });
  assert.equal(parentPut.statusCode, 200, parentPut.body);
  const parentBody = parentPut.json() as any;
  assert.equal(parentBody.requirementSet.version, 4);
  const sources = parentBody.requirements.map((r: any) => r.source).sort();
  assert.deepEqual(sources, ["district", "system"], "district row cannot be removed by a parent");
});

test("parent cannot waive a district row (403); readiness reflects the org mandate", { skip: SKIP }, async () => {
  const list = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
  });
  const districtRow = (list.json() as any).requirements.find((r: any) => r.source === "district");
  assert.ok(districtRow);

  const waive = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline/${learnerId}/requirements/${districtRow.id}/waive`,
    headers: auth(parentToken),
    payload: { reason: "not needed" },
  });
  assert.equal(waive.statusCode, 403, waive.body);

  const readiness = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
    headers: auth(parentToken),
  });
  assert.equal(readiness.statusCode, 200);
  const r = readiness.json() as any;
  assert.equal(r.canStart, false, "speech therapist mandate unmet");
  assert.equal(r.readinessVersion, "baseline-readiness-2.0");
  assert.ok(r.blockers.length >= 1);
});

test("parent waives their own row; reinstate reverses it", { skip: SKIP }, async () => {
  // Re-add a parent-selected teacher requirement (v5).
  const put = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(parentToken),
    payload: {
      requirements: [
        {
          evidenceType: "teacher_assessment",
          requirementScope: "member_specific",
          relationshipId: teacherRelId,
          assessorUserId: teacherId,
          required: true,
        },
      ],
    },
  });
  assert.equal(put.statusCode, 200, put.body);
  const teacherRow = (put.json() as any).requirements.find(
    (r: any) => r.evidenceType === "teacher_assessment",
  );

  const waive = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline/${learnerId}/requirements/${teacherRow.id}/waive`,
    headers: auth(parentToken),
    payload: { reason: "teacher on leave" },
  });
  assert.equal(waive.statusCode, 200, waive.body);
  assert.equal((waive.json() as any).requirement.waived, true);

  const reinstate = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline/${learnerId}/requirements/${teacherRow.id}/reinstate`,
    headers: auth(parentToken),
    payload: {},
  });
  assert.equal(reinstate.statusCode, 200, reinstate.body);
  assert.equal((reinstate.json() as any).requirement.waived, false);
});

test("contributor sees ONLY their own requirement rows and readiness slice", { skip: SKIP }, async () => {
  const reqs = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(teacherToken),
  });
  assert.equal(reqs.statusCode, 200, reqs.body);
  const rows = (reqs.json() as any).requirements;
  assert.equal(rows.length, 1, "only the teacher's own row");
  assert.equal(rows[0].assessorUserId, teacherId);

  const readiness = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
    headers: auth(teacherToken),
  });
  assert.equal(readiness.statusCode, 200, readiness.body);
  const r = readiness.json() as any;
  for (const entry of [...r.required, ...r.optional]) {
    assert.equal(entry.member?.id, teacherId, "no other members' details leak");
  }
  assert.ok(
    r.required.some((e: any) => e.evidenceType === "teacher_assessment"),
    "their own assigned requirement is visible",
  );

  // A DIFFERENT accepted teacher sees no rows about the first teacher.
  const other = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
    headers: auth(otherTeacherToken),
  });
  assert.equal(other.statusCode, 200);
  const otherBody = other.json() as any;
  for (const entry of [...otherBody.required, ...otherBody.optional]) {
    assert.equal(entry.member?.id, otherTeacherId);
  }

  // Contributors cannot read the snapshot history (full trail).
  const history = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness/history`,
    headers: auth(teacherToken),
  });
  assert.equal(history.statusCode, 403);
});

test("learner tokens and cross-tenant staff are refused; unknown learner 404", { skip: SKIP }, async () => {
  for (const url of [
    `/api/assessments/baseline/${learnerId}/requirements`,
    `/api/assessments/baseline/${learnerId}/readiness`,
    `/api/assessments/baseline/${learnerId}/readiness/history`,
  ]) {
    const asLearner = await app.inject({ method: "GET", url, headers: auth(learnerToken) });
    assert.equal(asLearner.statusCode, 403, `learner must be refused: ${url}`);
    const asForeign = await app.inject({ method: "GET", url, headers: auth(foreignDistrictToken) });
    assert.equal(asForeign.statusCode, 403, `cross-tenant staff must be refused: ${url}`);
  }
  const foreignPut = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(foreignDistrictToken),
    payload: { requirements: [] },
  });
  assert.equal(foreignPut.statusCode, 403);

  const unknown = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${randomUUID()}/readiness`,
    headers: auth(parentToken),
  });
  assert.equal(unknown.statusCode, 404);

  const unauthenticated = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
  });
  assert.equal(unauthenticated.statusCode, 401);
});

test("internal relationship-event requires the service token and recomputes", { skip: SKIP }, async () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
  try {
    const noToken = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline/internal/relationship-event",
      payload: {
        learnerId,
        relationshipId: teacherRelId,
        role: "teacher",
        kind: "suspended",
      },
    });
    assert.equal(noToken.statusCode, 401);

    const ok = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline/internal/relationship-event",
      headers: { "x-service-token": "test-internal-token" },
      payload: {
        learnerId,
        relationshipId: teacherRelId,
        role: "teacher",
        kind: "suspended",
        reason: "plan_downgrade",
      },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    const body = ok.json() as any;
    assert.equal(body.recomputed, true);
    assert.equal(typeof body.canStart, "boolean");
    assert.equal(typeof body.canFinalize, "boolean");

    // The recompute persisted an event_recompute snapshot.
    const { baselineReadinessSnapshots } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const snaps = await db
      .select()
      .from(baselineReadinessSnapshots)
      .where(eq(baselineReadinessSnapshots.learnerId, learnerId));
    assert.ok(snaps.some((s: any) => s.trigger === "event_recompute"));
  } finally {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  }
});
