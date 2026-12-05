/**
 * CC5 (audit S1): GET /api/learning/internal/instructional-target (DB-backed).
 *
 * The fixture is BX06's: a grade-4 learner whose teacher published a math
 * syllabus with a confirmed objective (4.NBT.B.4 → ccss-math.4.NBT.B.4) and
 * an unmapped one. brain-svc is stubbed at the HTTP boundary.
 *
 * Each binding case calls the route, then the real Lesson Shell prepare on
 * the same state, and checks that the route states the binding and class
 * claim prepare serves:
 *   - the confirmed objective → bound, class claim allowed;
 *   - the unmapped objective → unbound, no class claim;
 *   - the confirmed objective at delivery level 2 → bridge;
 *   - teacher alignment off → no target (binding none), prepare names none;
 *   - brain-svc unavailable → no target, degradedReason resolver_unavailable.
 * Plus service-token auth, the tenant scope and request validation.
 *
 * Skipped when DATABASE_URL is unset.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { instructionalTargetResponseSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { flattenSkillRefs, mappingSteers, normalizeMappingStatus } from "../src/services/objective-skill-mapping.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const PATH = "/api/learning/internal/instructional-target";
const SERVICE_HEADERS = { "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!, "x-internal-service": "web-today-composer" };

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}
function installBrainStub(context: (() => Record<string, unknown>) | null) {
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) {
      return context ? jsonResponse(context()) : jsonResponse({ error: "unavailable" }, { status: 503 });
    }
    return jsonResponse({}, { status: 404 });
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}
function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

let db: any;
let closeDbFn: any;
let app: any;
const ids: Record<string, string> = {};
const NBT_TEXT = "Fluently add and subtract multi-digit whole numbers.";
const UNMAPPED_TEXT = "Talk about how numbers show up in your family's recipes.";

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const {
    tenants, users, learners, learnerTeachers, brainStates, learnerProfiles, subscriptions,
    curriculumSources, curriculumVersions, curriculumVersionUnits, curriculumUnitObjectives, curriculumObjectiveStandards,
  } = dbmod as any;

  const [tenant] = await db.insert(tenants).values({ name: `CC5 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [otherTenant] = await db.insert(tenants).values({ name: `CC5 other ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [teacher] = await db.insert(users).values({ tenantId: tenant.id, name: "CC5 Teacher", role: "TEACHER", email: `cc5-t-${RUN}@test.local` }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "CC5 Parent", role: "PARENT", email: `cc5-p-${RUN}@test.local` }).returning();
  const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "CC5 Learner", role: "LEARNER", email: `cc5-l-${RUN}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "CC5 Learner", gradeLevel: "4", schoolingMode: "in_school" })
    .returning();
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `cc5-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });
  const [brain] = await db.insert(brainStates).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "4" },
    approvalStatus: "approved",
    version: 1,
  }).returning();
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: tenant.id, thetaPlacement: 0, subjectThetas: { math: 0 } });
  await db.insert(subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  });

  const [source] = await db
    .insert(curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityRef: teacher.id, authorityName: "CC5 Teacher", sourceType: "teacher_supplied" })
    .returning();
  const [version] = await db
    .insert(curriculumVersions)
    .values({ sourceId: source.id, tenantId: tenant.id, subject: "math", gradeLevel: "4", title: `Grade 4 Math ${RUN}`, status: "PUBLISHED", createdBy: teacher.id })
    .returning();
  const [unit] = await db
    .insert(curriculumVersionUnits)
    .values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Multi-digit addition", durationWeeks: 2 })
    .returning();
  const [nbt] = await db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 0,
      objectiveText: NBT_TEXT,
      skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }],
      mappingSource: "standard",
      mappingStatus: "confirmed",
      mappedAt: new Date(),
    })
    .returning();
  await db.insert(curriculumObjectiveStandards).values({ objectiveId: nbt.id, standardCode: "4.NBT.B.4", validationStatus: "valid" });
  const [unmapped] = await db
    .insert(curriculumUnitObjectives)
    .values({ unitId: unit.id, orderIndex: 1, objectiveText: UNMAPPED_TEXT, mappingSource: "teacher", mappingStatus: "unmapped" })
    .returning();

  Object.assign(ids, {
    tenantId: tenant.id,
    otherTenantId: otherTenant.id,
    parentId: parent.id,
    learnerId: learner.id,
    brainId: brain.id,
    versionId: version.id,
    unitId: unit.id,
    sourceId: source.id,
    nbtObjectiveId: nbt.id,
    unmappedObjectiveId: unmapped.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
  });
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  restoreFetch();
  if (app) await app.close();
  if (!db) return;
  const d = (await import("@aivo/db")) as any;
  const { eq, inArray } = await import("drizzle-orm");
  const safe = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch {
      /* best-effort cleanup: unique-run fixtures never collide */
    }
  };
  const sessions = await db.select({ id: d.lessonSessions.id }).from(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId));
  const sessionIds = sessions.map((r: any) => r.id);
  if (sessionIds.length) {
    for (const t of [d.adaptiveExplainabilityEvents, d.adaptiveLessonPlans, d.adaptiveNextActionDecisions]) {
      await safe(() => db.delete(t).where(inArray(t.lessonSessionId, sessionIds)));
    }
  }
  await safe(() => db.delete(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.learnerTeachers).where(eq(d.learnerTeachers.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.curriculumObjectiveStandards).where(inArray(d.curriculumObjectiveStandards.objectiveId, [ids.nbtObjectiveId, ids.unmappedObjectiveId])));
  await safe(() => db.delete(d.curriculumUnitObjectives).where(eq(d.curriculumUnitObjectives.unitId, ids.unitId)));
  await safe(() => db.delete(d.curriculumVersionUnits).where(eq(d.curriculumVersionUnits.versionId, ids.versionId)));
  await safe(() => db.delete(d.curriculumVersions).where(eq(d.curriculumVersions.id, ids.versionId)));
  await safe(() => db.delete(d.curriculumSources).where(eq(d.curriculumSources.id, ids.sourceId)));
  await safe(() => closeDbFn(db));
});

/** What brain-svc's resolver serves (contract C), with `first` as the current objective. */
async function brainContext(first: string): Promise<Record<string, unknown>> {
  const { curriculumUnitObjectives } = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(curriculumUnitObjectives).where(eq(curriculumUnitObjectives.unitId, ids.unitId));
  rows.sort((a: any, b: any) => (a.id === first ? -1 : b.id === first ? 1 : a.orderIndex - b.orderIndex));
  const objectiveDetails = rows.map((o: any) => {
    const refs = flattenSkillRefs(o.skillRefs);
    const status = normalizeMappingStatus(o.mappingStatus, refs);
    return {
      id: o.id,
      text: o.objectiveText,
      requirement: "required",
      standardCodes: o.id === ids.nbtObjectiveId ? ["4.NBT.B.4"] : [],
      skillRefs: mappingSteers(status, false) ? refs : [],
      mappingStatus: status,
    };
  });
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceId: ids.sourceId,
    curriculumVersionId: ids.versionId,
    sourceStatus: "published",
    gradeLevel: "4",
    activeUnit: "Multi-digit addition",
    activeUnitId: ids.unitId,
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"c".repeat(64)}`,
    standards: first === ids.nbtObjectiveId ? ["4.NBT.B.4"] : [],
    objectiveDetails,
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: "school_sync",
      curriculumSource: "teacher_uploaded_plan",
      gradeLevel: "4",
      unit: "Multi-digit addition",
      unitId: ids.unitId,
      objectiveIds: objectiveDetails.map((o: any) => o.id),
      curriculumVersionId: ids.versionId,
      effectiveDate: isoDay(0),
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  };
}

async function getTarget(query: Record<string, string>, headers: Record<string, string> = SERVICE_HEADERS) {
  const qs = new URLSearchParams(query).toString();
  return app.inject({ method: "GET", url: `${PATH}?${qs}`, headers });
}

async function prepare(): Promise<any> {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${ids.parentToken}` },
    payload: { learnerId: ids.learnerId, tutorSlug: "nova" },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 400));
  const body = res.json();
  assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
  return body;
}

/** The route's answer and prepare's, on the same brain-svc context. */
async function targetThenPrepare(context: (() => Record<string, unknown>) | null): Promise<{ target: any; prepared: any }> {
  installBrainStub(context);
  try {
    const res = await getTarget({ tenantId: ids.tenantId, learnerId: ids.learnerId, subject: "math" });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    const target = res.json();
    instructionalTargetResponseSchema.parse(target);
    return { target, prepared: await prepare() };
  } finally {
    restoreFetch();
  }
}

async function setDeliveryLevel(level: string | null) {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await db
    .update(d.brainStates)
    .set({ curriculumAlignment: level ? { grade_band: "4", delivery_level: level } : { grade_band: "4" } })
    .where(eq(d.brainStates.id, ids.brainId));
}

async function setTeacherAlignment(pref: "on" | "off" | null) {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId));
  if (pref) {
    await db.insert(d.learnerSettings).values({ learnerId: ids.learnerId, alignmentPreferences: { teacherAlignment: pref }, updatedBy: ids.parentId });
  }
}

test("auth: no credentials or a wrong token is 401; an unknown caller or a user's token is 403", { skip: SKIP }, async () => {
  const query = { tenantId: ids.tenantId, learnerId: ids.learnerId, subject: "math" };
  // The service's auth hook answers before the route when nothing authenticates the request.
  assert.equal((await getTarget(query, {})).statusCode, 401);
  assert.equal((await getTarget(query, { ...SERVICE_HEADERS, "x-service-token": "wrong" })).statusCode, 401);
  const unknownCaller = await getTarget(query, { ...SERVICE_HEADERS, "x-internal-service": "someone-else" });
  assert.equal(unknownCaller.statusCode, 403);
  assert.deepEqual(unknownCaller.json(), { code: "forbidden" });
  // A user's bearer token authenticates the user, not a service: the route still refuses it.
  assert.equal((await getTarget(query, { authorization: `Bearer ${ids.parentToken}` })).statusCode, 403);
});

test("tenant scope and validation: another tenant's learner is 404; bad ids and unknown subjects are 400", { skip: SKIP }, async () => {
  installBrainStub(null);
  try {
    const other = await getTarget({ tenantId: ids.otherTenantId, learnerId: ids.learnerId, subject: "math" });
    assert.equal(other.statusCode, 404);
    assert.deepEqual(other.json(), { code: "learner_not_found" });
    assert.equal((await getTarget({ tenantId: "not-a-uuid", learnerId: ids.learnerId, subject: "math" })).statusCode, 400);
    const unknown = await getTarget({ tenantId: ids.tenantId, learnerId: ids.learnerId, subject: "astrology" });
    assert.equal(unknown.statusCode, 400);
    assert.deepEqual(unknown.json(), { code: "unknown_subject" });
  } finally {
    restoreFetch();
  }
});

test("bound: the confirmed objective is the target, and prepare serves the same binding and claim", { skip: SKIP }, async () => {
  await setDeliveryLevel(null);
  const ctx = await brainContext(ids.nbtObjectiveId);
  const { target, prepared } = await targetThenPrepare(() => ctx);
  assert.equal(target.learnerId, ids.learnerId);
  assert.equal(target.subject, "math");
  assert.equal(target.source, "teacher_uploaded_plan");
  assert.equal(target.steers, true);
  assert.equal(target.objectiveId, ids.nbtObjectiveId);
  assert.equal(target.objectiveText, NBT_TEXT);
  assert.equal(target.unitId, ids.unitId);
  assert.deepEqual(target.skillIds, ["ccss-math.4.NBT.B.4"]);
  assert.equal(target.binding, "bound");
  assert.equal(target.classClaimAllowed, true);
  assert.equal(target.degradedReason, null);
  assert.deepEqual(prepared.objectiveBinding, { state: target.binding, classClaimAllowed: target.classClaimAllowed });
});

test("unbound: an unmapped objective does not steer and allows no class claim, as in prepare", { skip: SKIP }, async () => {
  await setDeliveryLevel(null);
  const ctx = await brainContext(ids.unmappedObjectiveId);
  const { target, prepared } = await targetThenPrepare(() => ctx);
  assert.equal(target.objectiveId, ids.unmappedObjectiveId, "the objective stays named for adults");
  assert.equal(target.steers, false);
  assert.deepEqual(target.skillIds, []);
  assert.equal(target.binding, "unbound");
  assert.equal(target.classClaimAllowed, false);
  assert.equal(target.degradedReason, "teacher_objective_unbound");
  assert.deepEqual(prepared.objectiveBinding, { state: "unbound", classClaimAllowed: false });
});

test("bridge: at delivery level 2 the planner walks a prerequisite toward the objective, as in prepare", { skip: SKIP }, async () => {
  await setDeliveryLevel("2");
  try {
    const ctx = await brainContext(ids.nbtObjectiveId);
    const { target, prepared } = await targetThenPrepare(() => ctx);
    assert.equal(target.objectiveId, ids.nbtObjectiveId);
    assert.equal(target.binding, "bridge");
    assert.equal(target.steers, true);
    assert.deepEqual(prepared.objectiveBinding, { state: target.binding, classClaimAllowed: target.classClaimAllowed });
  } finally {
    await setDeliveryLevel(null);
  }
});

test("teacher alignment off: no target steers (binding none), and prepare names no binding", { skip: SKIP }, async () => {
  await setTeacherAlignment("off");
  try {
    const ctx = await brainContext(ids.nbtObjectiveId);
    const { target, prepared } = await targetThenPrepare(() => ctx);
    assert.equal(target.binding, "none");
    assert.equal(target.steers, false);
    assert.equal(target.objectiveId, null);
    assert.equal(target.classClaimAllowed, false);
    assert.equal(target.degradedReason, "teacher_alignment_off");
    assert.equal(prepared.objectiveBinding ?? null, null);
  } finally {
    await setTeacherAlignment(null);
  }
});

test("brain-svc unavailable: no target, a typed degraded reason, still 200", { skip: SKIP }, async () => {
  installBrainStub(null);
  try {
    const res = await getTarget({ tenantId: ids.tenantId, learnerId: ids.learnerId, subject: "Math" });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    const target = instructionalTargetResponseSchema.parse(res.json());
    assert.equal(target.subject, "math");
    assert.equal(target.binding, "none");
    assert.equal(target.steers, false);
    assert.equal(target.objectiveId, null);
    assert.equal(target.classClaimAllowed, false);
    assert.ok(target.degradedReason, "the reason is stated, never silently empty");
  } finally {
    restoreFetch();
  }
});
