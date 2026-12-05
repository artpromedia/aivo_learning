/**
 * IX03 item 3 (contract B.7 + B.8) — the frozen payloads of the teacher's
 * mapping review screen and the family's two alignment settings, against the
 * REAL family-svc routes and a real Postgres (provisionTestDatabase):
 *
 *   - GET  /api/teacher/curriculum/versions/:versionId/mappings — envelope,
 *     summary, unit, objective, standard and skill-ref key sets equal
 *     FIXTURE_CURRICULUM_VERSION_MAPPINGS; the skill title / band / code are
 *     read from the real graph;
 *   - PATCH the same — the decided payload equals the fixture's shape and,
 *     for the fixture's own decision, its summary; the three typed refusals
 *     (409 nothing_to_confirm, 422 unknown_skill, 422 skill_subject_mismatch)
 *     carry the fixtures' keys; the single-decision form is accepted; a
 *     closed version's 409 carries no code (the documented deviation);
 *   - GET/PUT /api/family/learner-settings/:learnerId — the four frozen keys,
 *     the D-28 platform defaults, the PUT of the fixture request, the typed
 *     400; a teacher or the child is 403.
 *
 * External services are stubbed at the fetch boundary only (nothing here
 * should call out; the stub answers 503 so an unexpected call cannot pass).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  CURRICULUM_PARSE_MODES,
  FIXTURE_ALIGNMENT_PREFERENCES_INVALID,
  FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST,
  FIXTURE_CURRICULUM_VERSION_MAPPINGS,
  FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED,
  FIXTURE_LEARNER_ALIGNMENT_SETTINGS,
  FIXTURE_MAPPING_DECISIONS_REQUEST,
  FIXTURE_MAPPING_NOTHING_TO_CONFIRM,
  FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH,
  FIXTURE_MAPPING_UNKNOWN_SKILL,
  MAPPING_TYPED_REFUSAL_STATUS,
  OBJECTIVE_MAPPING_SOURCES,
  OBJECTIVE_MAPPING_STATUSES,
  PLATFORM_ALIGNMENT_DEFAULTS,
  STANDARD_VALIDATION_STATUSES,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const realFetch = globalThis.fetch;

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Exact key-set match; primitive shapes agree wherever neither side is null. */
function assertSameShape(actual: Record<string, unknown>, fixture: Record<string, unknown>, label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(fixture).sort(), `${label}: key set`);
  for (const key of Object.keys(fixture)) {
    const a = shapeOf(actual[key]);
    const f = shapeOf(fixture[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

/** Every nested level of a mappings payload against the fixture's. */
function assertMappingsShape(body: any, fixture: any, label: string): void {
  const { mappingAttention, unverifiedStandards, ...legacyBody } = body;
  assertSameShape(legacyBody, fixture, label);
  assertSameShape(mappingAttention, { needsConfirmation: 0, objectiveIds: [] }, `${label}.mappingAttention`);
  assert.equal(mappingAttention.needsConfirmation, mappingAttention.objectiveIds.length);
  assert.deepEqual(unverifiedStandards, []);
  assertSameShape(body.policy, fixture.policy, `${label}.policy`);
  assertSameShape(body.summary, fixture.summary, `${label}.summary`);
  assertSameShape(body.summary.bySource, fixture.summary.bySource, `${label}.summary.bySource`);
  assert.deepEqual(body.reviewList, body.summary.reviewObjectiveIds, `${label}: reviewList === summary.reviewObjectiveIds`);
  assert.ok(body.parseMode === null || (CURRICULUM_PARSE_MODES as readonly string[]).includes(body.parseMode), body.parseMode);
  const fUnit = fixture.units[0];
  const fObjective = fUnit.objectives[0];
  for (const unit of body.units) {
    assertSameShape(unit, fUnit, `${label}.unit`);
    for (const o of unit.objectives) {
      assertSameShape(o, fObjective, `${label}.objective`);
      assert.ok((OBJECTIVE_MAPPING_STATUSES as readonly string[]).includes(o.mappingStatus), o.mappingStatus);
      assert.ok(o.mappingSource === null || (OBJECTIVE_MAPPING_SOURCES as readonly string[]).includes(o.mappingSource), o.mappingSource);
      for (const s of o.standards) {
        assertSameShape(s, fObjective.standards[0], `${label}.standard`);
        assert.ok((STANDARD_VALIDATION_STATUSES as readonly string[]).includes(s.validationStatus));
      }
      for (const r of o.skillRefs) assertSameShape(r, fObjective.skillRefs[0], `${label}.skillRef`);
      assert.equal(body.reviewList.includes(o.id), o.needsReview, `${label}: review list ↔ needsReview`);
    }
  }
}

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const { registerParentDashboardRoutes } = await import("../src/routes/parent-dashboard.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCurriculumWorkspaceRoutes(app);
  await registerParentDashboardRoutes(app);
  await app.ready();
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: "unreachable in test" }), { status: 503, headers: { "content-type": "application/json" } })) as typeof fetch;
  _teardown = async () => {
    await app.close();
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
const uniq = (p: string) => `${p}-${RUN}-${++counter}`;

async function auth(user: any, tenantId: string, role: string) {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT({ sub: user.id, tenantId, role, email: user.email }, "10m")}` };
}

/** A teacher-owned PUBLISHED grade-4 math version: one confirmed/standard objective, one unmapped. */
async function world(db: any) {
  const s: any = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("ix03-fam"), type: "B2B_DISTRICT", settings: {} }).returning();
  const mk = async (role: string, name: string) =>
    (await db.insert(s.users).values({ tenantId: tenant.id, name, role, email: `${uniq(role.toLowerCase())}@test.local`, emailVerified: true }).returning())[0];
  const parent = await mk("PARENT", "Parent");
  const teacher = await mk("TEACHER", "Ms Rivera");
  const childUser = await mk("LEARNER", "Kid");
  const [learner] = await db.insert(s.learners).values({ tenantId: tenant.id, userId: childUser.id, parentId: parent.id, name: "Kid", gradeLevel: "4" }).returning();
  const [source] = await db
    .insert(s.curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityName: "Ms Rivera", authorityRef: teacher.id, sourceType: "teacher_upload", createdBy: teacher.id })
    .returning();
  const [version] = await db
    .insert(s.curriculumVersions)
    .values({ sourceId: source.id, tenantId: tenant.id, title: "Grade 4 Math — Fall", subject: "math", gradeLevel: "4", status: "PUBLISHED", parseMode: "heuristic", createdBy: teacher.id })
    .returning();
  const [unit] = await db
    .insert(s.curriculumVersionUnits)
    .values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Place value & operations", durationWeeks: 3, pacingStart: "2026-10-26", pacingEnd: "2026-11-13" })
    .returning();
  const [confirmed] = await db
    .insert(s.curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 0,
      objectiveText: "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
      skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }],
      mappingSource: "standard",
      mappingStatus: "confirmed",
    })
    .returning();
  await db.insert(s.curriculumObjectiveStandards).values({ objectiveId: confirmed.id, standardCode: "4.NBT.B.4", framework: "CCSS-Math", validationStatus: "valid" });
  const [unmapped] = await db
    .insert(s.curriculumUnitObjectives)
    .values({ unitId: unit.id, orderIndex: 1, objectiveText: "Add and subtract fractions that have the same bottom number" })
    .returning();
  return {
    tenant, version, confirmed, unmapped, learner,
    teacher: await auth(teacher, tenant.id, "TEACHER"),
    parent: await auth(parent, tenant.id, "PARENT"),
    child: await auth(childUser, tenant.id, "LEARNER"),
  };
}

const mappingsUrl = (versionId: string) => `/api/teacher/curriculum/versions/${versionId}/mappings`;

test("GET mappings: every level equals FIXTURE_CURRICULUM_VERSION_MAPPINGS; skill title / band / code from the real graph", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const res = await app.inject({ method: "GET", url: mappingsUrl(w.version.id), headers: w.teacher });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assertMappingsShape(body, FIXTURE_CURRICULUM_VERSION_MAPPINGS, "GET");
  assert.equal(body.parseMode, "heuristic");
  const [first, second] = body.units[0].objectives;
  const frozenFirst = FIXTURE_CURRICULUM_VERSION_MAPPINGS.units[0]!.objectives[0]!;
  assert.deepEqual(first.skillRefs, frozenFirst.skillRefs, "the fixture's skill ref is the real graph's");
  assert.deepEqual(first.standards, frozenFirst.standards);
  assert.deepEqual([first.mappingStatus, first.mappingSource, first.steering, first.needsReview], ["confirmed", "standard", true, false]);
  assert.deepEqual([second.mappingStatus, second.mappingSource, second.steering, second.needsReview], ["unmapped", null, false, true]);
  assert.deepEqual(body.reviewList, [w.unmapped.id]);
  const { reviewObjectiveIds: _ids, ...summary } = body.summary;
  const { reviewObjectiveIds: _fids, ...frozenSummary } = FIXTURE_CURRICULUM_VERSION_MAPPINGS.summary;
  assert.deepEqual(summary, frozenSummary, "the fixture's counts are what this version really reports");
});

test("PATCH mappings: the three typed refusals carry the fixtures' keys and statuses", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const cases = [
    [{ decisions: [{ objectiveId: w.unmapped.id, action: "confirm" }] }, FIXTURE_MAPPING_NOTHING_TO_CONFIRM],
    [{ decisions: [{ objectiveId: w.unmapped.id, action: "replace", skillId: "made-up.skill" }] }, FIXTURE_MAPPING_UNKNOWN_SKILL],
    [{ decisions: [{ objectiveId: w.unmapped.id, action: "replace", skillId: FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH.skillId }] }, FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH],
  ] as const;
  for (const [payload, frozen] of cases) {
    const res = await app.inject({ method: "PATCH", url: mappingsUrl(w.version.id), headers: w.teacher, payload: payload as any });
    assert.equal(res.statusCode, MAPPING_TYPED_REFUSAL_STATUS[frozen.code], `${frozen.code}: ${res.body}`);
    const body = res.json();
    assertSameShape(body, frozen as any, frozen.code);
    assert.equal(body.code, frozen.code);
    assert.equal(body.error, frozen.error, `${frozen.code}: the fixture carries the route's own message`);
  }
});

test("PATCH mappings: the fixture's decision returns the decided payload; single-decision form accepted; closed version 409 has no code", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const payload = {
    decisions: FIXTURE_MAPPING_DECISIONS_REQUEST.decisions.map((d) => ({ ...d, objectiveId: w.unmapped.id })),
  };
  const res = await app.inject({ method: "PATCH", url: mappingsUrl(w.version.id), headers: w.teacher, payload });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assertMappingsShape(body, FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED, "PATCH");
  // [deviation] plan ids, not a count (syncLinkedWeeklyPlanMappings → plansUpdated).
  assert.ok(Array.isArray(body.weeklyPlansUpdated) && body.weeklyPlansUpdated.every((id: unknown) => typeof id === "string"));
  assert.deepEqual(body.summary, FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.summary);
  const decided = body.units[0].objectives[1];
  const frozenDecided = FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED.units[0]!.objectives[1]!;
  assert.deepEqual(decided.skillRefs, frozenDecided.skillRefs);
  assert.deepEqual([decided.mappingStatus, decided.mappingSource, decided.steering, decided.needsReview], ["confirmed", "teacher", true, false]);

  // The single-decision form of the same body.
  const single = await app.inject({ method: "PATCH", url: mappingsUrl(w.version.id), headers: w.teacher, payload: { objectiveId: w.unmapped.id, action: "no_match" } });
  assert.equal(single.statusCode, 200, single.body);
  assert.equal(single.json().units[0].objectives[1].mappingStatus, "unmapped");
  assert.equal(single.json().units[0].objectives[1].needsReview, false, "a teacher's explicit no-match is a decision, not on the review list");

  // [deviation] a closed version answers 409 with no machine code.
  const s: any = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(s.curriculumVersions).set({ status: "ARCHIVED" }).where(eq(s.curriculumVersions.id, w.version.id));
  const closed = await app.inject({ method: "PATCH", url: mappingsUrl(w.version.id), headers: w.teacher, payload });
  assert.equal(closed.statusCode, 409);
  assert.deepEqual(Object.keys(closed.json()), ["error"]);
});

test("learner settings: the four frozen keys, D-28 defaults, the fixture PUT, the typed 400; teacher and child 403", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const url = `/api/family/learner-settings/${w.learner.id}`;
  const frozenKeys = Object.keys(FIXTURE_LEARNER_ALIGNMENT_SETTINGS);
  const subset = (body: Record<string, unknown>) => Object.fromEntries(frozenKeys.map((k) => [k, body[k]]));

  const fresh = await app.inject({ method: "GET", url, headers: w.parent });
  assert.equal(fresh.statusCode, 200, fresh.body);
  for (const k of frozenKeys) assert.ok(k in fresh.json(), `GET carries ${k}`);
  assertSameShape(subset(fresh.json()), FIXTURE_LEARNER_ALIGNMENT_SETTINGS as any, "GET subset");
  assert.deepEqual(fresh.json().alignmentEffective, { teacherAlignment: PLATFORM_ALIGNMENT_DEFAULTS.teacherAlignment, source: "platform_default" });
  assert.deepEqual(fresh.json().holidayLearningEffective, { holidayLearning: PLATFORM_ALIGNMENT_DEFAULTS.holidayLearning, source: "platform_default" });

  const put = await app.inject({ method: "PUT", url, headers: w.parent, payload: FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST });
  assert.equal(put.statusCode, 200, put.body);
  assert.deepEqual(subset(put.json()), { ...FIXTURE_LEARNER_ALIGNMENT_SETTINGS, learnerId: w.learner.id }, "the fixture is exactly what the fixture PUT answers");
  const reread = await app.inject({ method: "GET", url, headers: w.parent });
  assert.deepEqual(subset(reread.json()), { ...FIXTURE_LEARNER_ALIGNMENT_SETTINGS, learnerId: w.learner.id });

  const bad = await app.inject({ method: "PUT", url, headers: w.parent, payload: { alignmentPreferences: { teacherAlignment: "maybe" } } });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(bad.json(), FIXTURE_ALIGNMENT_PREFERENCES_INVALID);

  // Decision 3 (workstream G): the settings READ is decided on the canonical
  // learner read policy, so a caller with no relationship (a teacher with no
  // link to this learner; a LEARNER token whose sub is not this learners row
  // and that carries no learnerId claim) gets the policy's typed denial.
  for (const who of ["teacher", "child"] as const) {
    const r = await app.inject({ method: "GET", url, headers: w[who] });
    assert.equal(r.statusCode, 403, who);
    assert.deepEqual(r.json(), { error: "Access denied", code: "policy.denied_no_grant" }, who);
  }
});
