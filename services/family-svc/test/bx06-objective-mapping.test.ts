/**
 * BX06 — the teacher's syllabus chooses the lesson (family-svc half).
 *
 * Real Postgres (migration 0346 applied by provisionTestDatabase). External
 * services are stubbed at the fetch boundary only — ai-svc map-objectives
 * (contract D), brain-svc unit pacing (contract F), the ai-svc term parser —
 * DB behaviour is never mocked. Pins:
 *   - a validated 4.NBT.B.4 objective publishes mapped to the graph skill
 *     ccss-math.4.NBT.B.4, confirmed, source 'standard';
 *   - a code-less objective with a stubbed model proposal → proposed/model,
 *     with any off-candidate skill id the model returns dropped;
 *   - ai-svc 503 self_hosted_unavailable → unmapped + on the review list
 *     (publish still succeeds);
 *   - GET/PATCH …/mappings: confirm / replace (real skill only) / no-match
 *     round trip, with teacher-role, ownership and live-relationship
 *     refusals;
 *   - pacing on publish: brain-svc dates recorded / a brain failure is a
 *     degraded state that never blocks publish;
 *   - weekly plans map their objectives at create and update;
 *   - parse mode + per-objective standards from the term parser;
 *   - the parent-owned teacherAlignment write is a closed enum.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { distributeUnitStandards, parseModeOf } from "../src/lib/curriculum-parse.js";
import {
  candidateSkills,
  deterministicMapping,
  mappingSteers,
  normalizeStandardCode,
  readSkillRefs,
  standardCodesInText,
} from "../src/lib/objective-mapping.js";
import {
  effectiveTeacherAlignment,
  validateAlignmentPreferencesPatch,
} from "../src/routes/parent-dashboard.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const realFetch = globalThis.fetch;

// ---------------------------------------------------------------------------
// Pure helpers (always run)
// ---------------------------------------------------------------------------

test("deterministic: validated 4.NBT.B.4 → confirmed standard mapping; unvalidated → proposed", () => {
  const confirmed = deterministicMapping(
    { id: "o1", text: "Add and subtract multi-digit whole numbers", standards: [{ code: "4.NBT.B.4", validated: true }] },
    { tenantId: null, subject: "math", grade: "4" },
  );
  assert.ok(confirmed);
  assert.equal(confirmed!.mappingStatus, "confirmed");
  assert.equal(confirmed!.mappingSource, "standard");
  assert.deepEqual(confirmed!.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);

  const pending = deterministicMapping(
    { id: "o2", text: "Add big numbers", standards: [{ code: "CCSS.MATH.CONTENT.4.NBT.B.4", validated: false }] },
    { tenantId: null, subject: "Math", grade: "Grade 4" },
  );
  assert.equal(pending!.mappingStatus, "proposed");
  assert.equal(pending!.skillRefs[0]!.skillId, "ccss-math.4.NBT.B.4");

  // CCSS short form (no cluster letter) is the same standard.
  const short = deterministicMapping(
    { id: "o3", text: "x", standards: [{ code: "4.NBT.4", validated: true }] },
    { tenantId: null, subject: "math", grade: "4" },
  );
  assert.equal(short!.skillRefs[0]!.skillId, "ccss-math.4.NBT.B.4");

  // A grade-less fragment ("NBT.A.1", which the heuristic parser emits next
  // to "3.NBT.A.1") must not match another grade's skill (2.NBT.A.1). Since
  // the 2026-11-06 graph promotion, grade 3 HAS its own NBT.A.1 skill
  // (k12w1-math-k-8's ccss-math.3.NBT.A.1), so the fragment maps there —
  // AT the class grade, never across grades.
  const fragment = deterministicMapping(
    { id: "o5", text: "Place value", standards: [{ code: "NBT.A.1", validated: true }] },
    { tenantId: null, subject: "math", grade: "3" },
  );
  assert.ok(fragment);
  assert.deepEqual(fragment!.skillRefs, [{ graph: "k12w1-math-k-8", skillId: "ccss-math.3.NBT.A.1" }]);

  // No code, no match → the model step decides (null here).
  assert.equal(
    deterministicMapping({ id: "o4", text: "Enjoy maths", standards: [] }, { tenantId: null, subject: "math", grade: "4" }),
    null,
  );
});

test("helpers: code normalization, text codes, candidates bounded to subject+grade, steering policy", () => {
  assert.equal(normalizeStandardCode("CCSS.MATH.CONTENT.4.NBT.B.4"), "4.NBT.B.4");
  assert.equal(normalizeStandardCode("4.NBT.B.4 — Add multi-digit numbers"), "4.NBT.B.4");
  assert.deepEqual(standardCodesInText("Students add multi-digit numbers (4.NBT.B.4) and read RL.4.1"), [
    "4.NBT.B.4",
    "RL.4.1",
  ]);
  const cands = candidateSkills("math", "4");
  assert.ok(cands.length > 0 && cands.length <= 50);
  assert.ok(cands.every((c) => c.grade === "4"));
  assert.ok(cands.some((c) => c.skill_id === "ccss-math.4.NBT.B.4"));
  assert.equal(mappingSteers("confirmed", false), true);
  assert.equal(mappingSteers("proposed", false), false);
  assert.equal(mappingSteers("proposed", true), true);
  assert.equal(mappingSteers("unmapped", true), false);
  assert.deepEqual(readSkillRefs(["ccss-math.4.NBT.B.4", { graph: "g", skillId: "s" }, { skillId: "" }, 7]), [
    { graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" },
    { graph: "g", skillId: "s" },
  ]);
});

test("parse: per-objective standards + parse mode", () => {
  // Codes named inside an objective attach to THAT objective; a code no
  // objective names is never piled onto the first one — it is kept as a
  // unit-level (proposal-only) code on every objective, so nothing is dropped.
  const dist = distributeUnitStandards({
    title: "U",
    learning_objectives: ["Multiply by one digit (4.NBT.B.5)", "Divide with remainders 4.NBT.B.6"],
    standards_addressed: ["4.NBT.B.5", "4.NBT.B.6", "4.OA.A.3"],
  });
  assert.deepEqual(dist, [
    { text: "Multiply by one digit (4.NBT.B.5)", codes: ["4.NBT.B.5"], unitCodes: ["4.OA.A.3"] },
    { text: "Divide with remainders 4.NBT.B.6", codes: ["4.NBT.B.6"], unitCodes: ["4.OA.A.3"] },
  ]);
  const aligned = distributeUnitStandards({
    title: "U",
    learning_objectives: ["a", "b"],
    objective_standards: [["4.NBT.B.4"], ["4.NBT.B.5"]],
    standards_addressed: ["4.NBT.B.4", "4.NBT.B.5"],
  });
  assert.deepEqual(aligned.map((o) => o.codes), [["4.NBT.B.4"], ["4.NBT.B.5"]]);
  const structured = distributeUnitStandards({
    title: "U",
    objectives: [{ text: "x", standard_codes: ["4.NF.B.3"] }, { text: "y" }],
  });
  assert.deepEqual(structured.map((o) => o.codes), [["4.NF.B.3"], []]);
  assert.equal(parseModeOf({ parse_mode: "model" }), "model");
  assert.equal(parseModeOf({ parser: "llm" }), "model");
  assert.equal(parseModeOf({ parser: "heuristic" }), "heuristic");
  assert.equal(parseModeOf({}), null);
});

test("alignment preferences: closed keys and enum", () => {
  assert.deepEqual(validateAlignmentPreferencesPatch({ teacherAlignment: "off" }), {
    ok: true,
    set: { teacherAlignment: "off" },
    clear: [],
  });
  assert.equal(validateAlignmentPreferencesPatch({ teacherAlignment: "maybe" }).ok, false);
  assert.equal(validateAlignmentPreferencesPatch({ holiday: "on" }).ok, false);
  assert.equal(validateAlignmentPreferencesPatch(["on"]).ok, false);
  assert.deepEqual(effectiveTeacherAlignment({}, {}), { teacherAlignment: "on", source: "platform_default" });
  assert.deepEqual(effectiveTeacherAlignment({}, { teacherAlignmentDefault: "off" }), {
    teacherAlignment: "off",
    source: "tenant_default",
  });
  assert.deepEqual(effectiveTeacherAlignment({ teacherAlignment: "on" }, { teacherAlignmentDefault: "off" }), {
    teacherAlignment: "on",
    source: "learner",
  });
});

// ---------------------------------------------------------------------------
// DB-backed
// ---------------------------------------------------------------------------

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const { registerParentDashboardRoutes } = await import("../src/routes/parent-dashboard.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false, bodyLimit: 32 * 1024 * 1024 });
  (app as any).db = db;
  await registerCurriculumWorkspaceRoutes(app);
  await registerWeeklyPlanRoutes(app);
  await registerParentDashboardRoutes(app);
  await app.ready();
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

async function world(db: any, opts: { proposedSteer?: boolean } = {}) {
  const s = await import("@aivo/db");
  const [tenant] = await db
    .insert(s.tenants)
    .values({
      name: uniq("bx06"),
      type: "B2B_DISTRICT",
      settings: opts.proposedSteer ? { teacherObjectiveProposedMappingsSteer: true } : {},
    } as any)
    .returning();
  const mk = async (role: string, name: string) =>
    (
      await db
        .insert(s.users)
        .values({ tenantId: tenant.id, name, role, email: `${uniq(role.toLowerCase())}@test.local`, emailVerified: true } as any)
        .returning()
    )[0];
  const parent = await mk("PARENT", "Parent");
  const teacher = await mk("TEACHER", "Ms Rivera");
  const otherTeacher = await mk("TEACHER", "Mr Other");
  const learnerUser = await mk("LEARNER", "Kid");
  const [learner] = await db
    .insert(s.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Kid", gradeLevel: "4" } as any)
    .returning();
  const [rel] = await db
    .insert(s.learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: teacher.email,
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      source: "parent_invited",
    } as any)
    .returning();
  return { tenant, parent, teacher, otherTeacher, learner, rel };
}

/** A NEEDS_REVIEW grade-4 math syllabus owned by the teacher. */
async function draftVersion(db: any, w: any, objectives: Array<{ text: string; codes?: Array<[string, string]> }>) {
  const s = await import("@aivo/db");
  const [source] = await db
    .insert(s.curriculumSources)
    .values({
      tenantId: w.tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Ms Rivera",
      authorityRef: w.teacher.id,
      sourceType: "teacher_upload",
      createdBy: w.teacher.id,
    } as any)
    .returning();
  const [version] = await db
    .insert(s.curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: w.tenant.id,
      title: "Grade 4 Math — Fall",
      subject: "math",
      gradeLevel: "4",
      status: "NEEDS_REVIEW",
      createdBy: w.teacher.id,
    } as any)
    .returning();
  const [unit] = await db
    .insert(s.curriculumVersionUnits)
    .values({ versionId: version.id, orderIndex: 0, title: "Place value & operations", durationWeeks: 3 } as any)
    .returning();
  const objectiveIds: string[] = [];
  for (let i = 0; i < objectives.length; i++) {
    const [obj] = await db
      .insert(s.curriculumUnitObjectives)
      .values({ unitId: unit.id, orderIndex: i, objectiveText: objectives[i]!.text } as any)
      .returning();
    objectiveIds.push(obj.id);
    for (const [code, status] of objectives[i]!.codes ?? []) {
      await db
        .insert(s.curriculumObjectiveStandards)
        .values({ objectiveId: obj.id, standardCode: code, framework: "CCSS-Math", validationStatus: status } as any);
    }
  }
  return { version, unit, objectiveIds };
}

type MapStub = (body: any) => { status: number; body: unknown };

/** fetch boundary: ai-svc map-objectives + parse-term, brain-svc pacing. */
function stub(opts: {
  map?: MapStub;
  pacing?: (url: string) => { status: number; body: unknown };
  parse?: () => { status: number; body: unknown };
  calls?: string[];
}) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    opts.calls?.push(url);
    const mk = (r: { status: number; body: unknown }) =>
      new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
    if (url.includes("/api/ai/curriculum/map-objectives")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      return mk(
        opts.map?.(body) ?? {
          status: 503,
          body: { status: "self_hosted_unavailable", error: { code: "self_hosted_unavailable", retryable: true } },
        },
      );
    }
    if (url.includes("/unit-pacing")) return mk(opts.pacing?.(url) ?? { status: 503, body: { error: "down" } });
    if (url.includes("/api/ai/curriculum/parse-term")) return mk(opts.parse?.() ?? { status: 503, body: {} });
    return mk({ status: 200, body: { status: "sent" } });
  }) as typeof fetch;
}

/** Model stub: proposes `skillId` for every objective (+ an off-list id that must be dropped). */
function proposing(skillId: string, confidence = 0.82): MapStub {
  return (body) => {
    for (const o of body.objectives) {
      // The candidate list is bounded and grade-scoped.
      const cands = body.candidates[o.id];
      assert.ok(Array.isArray(cands) && cands.length > 0 && cands.length <= 50);
      assert.equal(typeof body.tenant_id, "string");
      assert.equal(o.grade, "4");
    }
    return {
      status: 200,
      body: {
        status: "ok",
        mappings: body.objectives.map((o: any) => ({
          objective_id: o.id,
          proposals: [
            { skill_id: "made-up.skill", confidence: 0.99 },
            { skill_id: skillId, confidence },
          ],
        })),
      },
    };
  };
}

test("publish: validated 4.NBT.B.4 → confirmed/standard; code-less objective → proposed/model; pacing recorded", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Fluently add and subtract multi-digit whole numbers", codes: [["4.NBT.B.4", "valid"]] },
    { text: "Add fractions that share a denominator" },
  ]);
  const calls: string[] = [];
  stub({
    calls,
    map: proposing("ccss-math.4.NF.B.3"),
    pacing: () => ({
      status: 200,
      body: { units: [{ unitId: "u", pacingStart: "2026-09-07", pacingEnd: "2026-09-25" }], calendarId: "cal-1", skippedBreakWeeks: 1 },
    }),
  });
  const res = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(res.statusCode, 200, res.body);
  const out = res.json();
  assert.equal(out.mapping.state, "ok");
  assert.equal(out.mapping.summary.confirmed, 1);
  assert.equal(out.mapping.summary.proposed, 1);
  assert.equal(out.pacing.state, "computed");
  assert.equal(out.pacing.calendarId, "cal-1");
  assert.ok(calls.some((u) => u.includes(`/api/brain/pacing/internal/curriculum-versions/${version.id}/unit-pacing`)));

  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [o1] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, objectiveIds[0]!));
  assert.deepEqual(o1.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  assert.equal(o1.mappingStatus, "confirmed");
  assert.equal(o1.mappingSource, "standard");
  assert.equal(o1.mappedBy, null);
  const [o2] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, objectiveIds[1]!));
  assert.deepEqual(o2.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NF.B.3" }]);
  assert.equal(o2.mappingStatus, "proposed");
  assert.equal(o2.mappingSource, "model");
  assert.ok(Math.abs(o2.mappingConfidence - 0.82) < 1e-6);

  // Published version surfaces pacing + mapping state on its detail.
  const detail = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions/${version.id}`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
  });
  assert.equal(detail.json().pacing.state, "computed");
  assert.equal(detail.json().mappingSummary.reviewObjectiveIds.length, 1);
  assert.equal(detail.json().units[0].objectives[0].mappingStatus, "confirmed");

  // Review screen: the proposal is listed for review and does NOT steer
  // under the default policy.
  const review = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions/${version.id}/mappings`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
  });
  assert.equal(review.statusCode, 200, review.body);
  const objs = review.json().units[0].objectives;
  assert.equal(objs[0].steering, true);
  assert.equal(objs[0].skillRefs[0].title, "Add and subtract multi-digit numbers");
  assert.equal(objs[1].steering, false);
  assert.deepEqual(review.json().reviewList, [objectiveIds[1]]);
  assert.equal(review.json().policy.proposedMappingsSteer, false);
});

test("publish: ai-svc self_hosted_unavailable → unmapped + review list; brain failure is retried, never blocking", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db, { proposedSteer: true });
  const { version, objectiveIds } = await draftVersion(db, w, [{ text: "Explain patterns in the world" }]);
  stub({}); // map-objectives 503 self_hosted_unavailable; pacing 503
  const res = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().published, true);
  assert.equal(res.json().mapping.state, "self_hosted_unavailable");
  assert.equal(res.json().mapping.summary.unmapped, 1);
  assert.equal(res.json().pacing.state, "pending");
  assert.equal(res.json().pacing.attempts, 0);
  assert.ok(Date.parse(res.json().pacing.nextAttemptAt) > Date.now());

  const review = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions/${version.id}/mappings`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
  });
  const body = review.json();
  assert.deepEqual(body.reviewList, [objectiveIds[0]]);
  assert.equal(body.units[0].objectives[0].mappingStatus, "unmapped");
  assert.equal(body.units[0].objectives[0].steering, false);
  assert.equal(body.policy.proposedMappingsSteer, true);
  const detail = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions/${version.id}`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
  });
  assert.equal(detail.json().pacing.state, "pending");
});

test("unit pacing retries on backoff and emits one held teacher notice after exhaustion", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version } = await draftVersion(db, w, [{ text: "Explain patterns in the world" }]);
  const calls: string[] = [];
  const originalCommsUrl = process.env.COMMS_SVC_URL;
  process.env.COMMS_SVC_URL = "http://comms.test";
  try {
    stub({ calls });
    const published = await app.inject({
      method: "POST",
      url: `/api/teacher/curriculum/versions/${version.id}/publish`,
      headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
      payload: { learnerIds: [w.learner.id] },
    });
    assert.equal(published.statusCode, 200, published.body);
    let pacing = published.json().pacing;
    assert.equal(pacing.state, "pending");
    assert.equal(pacing.attempts, 0);
    assert.equal(Date.parse(pacing.nextAttemptAt) - Date.parse(pacing.requestedAt), 5 * 60 * 1000);

    const { sweepUnitPacing } = await import("../src/lib/unit-pacing.js");
    const backoffs = [30 * 60 * 1000, 2 * 60 * 60 * 1000, 12 * 60 * 60 * 1000, 24 * 60 * 60 * 1000];
    for (let retry = 1; retry <= 5; retry++) {
      const now = new Date(Date.parse(pacing.nextAttemptAt) + 1000);
      stub({ calls });
      const swept = await sweepUnitPacing(db, { warn() {} }, now, [version.id]);
      assert.equal(swept.retried, 1);
      const detail = await app.inject({
        method: "GET",
        url: `/api/teacher/curriculum/versions/${version.id}`,
        headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
      });
      pacing = detail.json().pacing;
      if (retry < 5) {
        assert.equal(pacing.state, "pending");
        assert.equal(pacing.attempts, retry);
        assert.equal(Date.parse(pacing.nextAttemptAt) - now.getTime(), backoffs[retry - 1]!);
      } else {
        assert.equal(pacing.state, "failed");
        assert.equal(pacing.attempts, 5);
        assert.equal(pacing.nextAttemptAt, null);
      }
    }

    assert.equal(calls.some((url) => url.includes("comms.test")), false, "unsupported copy is never dispatched");
    const { emailOutbox } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const notices = await db
      .select({ status: emailOutbox.status, lastError: emailOutbox.lastError })
      .from(emailOutbox)
      .where(eq(emailOutbox.dedupeKey, `curriculum-pacing-failed|${version.id}`));
    assert.deepEqual(notices, [{ status: "superseded", lastError: "template_required:pacing_failed" }]);
  } finally {
    if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = originalCommsUrl;
  }
});

test("unit pacing records computed dates when brain-svc recovers on retry", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version, unit } = await draftVersion(db, w, [{ text: "Explain patterns in the world" }]);
  const calls: string[] = [];
  const originalCommsUrl = process.env.COMMS_SVC_URL;
  process.env.COMMS_SVC_URL = "http://comms.test";
  try {
    stub({ calls });
    const published = await app.inject({
      method: "POST",
      url: `/api/teacher/curriculum/versions/${version.id}/publish`,
      headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
      payload: { learnerIds: [w.learner.id] },
    });
    assert.equal(published.statusCode, 200, published.body);
    const dueAt = Date.parse(published.json().pacing.nextAttemptAt);
    stub({
      calls,
      pacing: () => ({
        status: 200,
        body: { units: [{ unitId: unit.id, pacingStart: "2026-09-01", pacingEnd: "2026-09-21" }] },
      }),
    });
    const { sweepUnitPacing } = await import("../src/lib/unit-pacing.js");
    const swept = await sweepUnitPacing(db, { warn() {} }, new Date(dueAt + 1000), [version.id]);
    assert.deepEqual(swept, { retried: 1, completed: 1, failed: 0, skipped: 0 });
    const detail = await app.inject({
      method: "GET",
      url: `/api/teacher/curriculum/versions/${version.id}`,
      headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
    });
    assert.equal(detail.json().pacing.state, "computed");
    assert.equal(detail.json().pacing.attempts, 1);
    assert.equal(detail.json().pacing.nextAttemptAt, null);
    assert.equal(calls.some((url) => url.includes("comms.test")), false);

    const { emailOutbox } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const notices = await db
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(eq(emailOutbox.dedupeKey, `curriculum-pacing-failed|${version.id}`));
    assert.equal(notices.length, 0);
  } finally {
    if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = originalCommsUrl;
  }
});

test("pacing that leaves units undated is failed immediately and queues one held notice", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version } = await draftVersion(db, w, [{ text: "Explain patterns in the world" }]);
  const calls: string[] = [];
  const originalCommsUrl = process.env.COMMS_SVC_URL;
  process.env.COMMS_SVC_URL = "http://comms.test";
  try {
    stub({
      calls,
      pacing: () => ({
        status: 200,
        body: {
          units: [
            { unitId: "dated-unit", pacingStart: "2026-09-01", pacingEnd: "2026-09-21" },
            { unitId: "unit-without-dates", pacingStart: null, pacingEnd: null },
          ],
        },
      }),
    });
    const published = await app.inject({
      method: "POST",
      url: `/api/teacher/curriculum/versions/${version.id}/publish`,
      headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
      payload: { learnerIds: [w.learner.id] },
    });
    assert.equal(published.statusCode, 200, published.body);
    assert.equal(published.json().pacing.state, "failed");
    assert.equal(published.json().pacing.reason, "missing_unit_dates");
    assert.equal(published.json().pacing.datedUnits, 1);
    assert.equal(published.json().pacing.totalUnits, 2);
    assert.equal(calls.some((url) => url.includes("comms.test")), false);

    const { emailOutbox } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const notices = await db
      .select({ status: emailOutbox.status, lastError: emailOutbox.lastError })
      .from(emailOutbox)
      .where(eq(emailOutbox.dedupeKey, `curriculum-pacing-failed|${version.id}`));
    assert.deepEqual(notices, [{ status: "superseded", lastError: "template_required:pacing_failed" }]);
  } finally {
    if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = originalCommsUrl;
  }
});

test("PATCH mappings: confirm / replace / no-match round trip + refusals", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Add fractions with like denominators" },
    { text: "Something the graphs do not teach" },
    { text: "Multiply by one digit" },
  ]);
  stub({ map: proposing("ccss-math.4.NF.B.3") });
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  const url = `/api/teacher/curriculum/versions/${version.id}/mappings`;
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");

  // Refusals: wrong role, not the owner, unknown skill, subject mismatch,
  // confirm with nothing to confirm (after no-match), foreign objective.
  const asParent = await app.inject({ method: "PATCH", url, headers: await auth(w.parent, w.tenant.id, "PARENT"), payload: { objectiveId: objectiveIds[0], action: "confirm" } });
  assert.equal(asParent.statusCode, 403);
  const asOther = await app.inject({ method: "PATCH", url, headers: await auth(w.otherTeacher, w.tenant.id, "TEACHER"), payload: { objectiveId: objectiveIds[0], action: "confirm" } });
  assert.equal(asOther.statusCode, 404);
  const otherGet = await app.inject({ method: "GET", url, headers: await auth(w.otherTeacher, w.tenant.id, "TEACHER") });
  assert.equal(otherGet.statusCode, 404);
  const unknown = await app.inject({ method: "PATCH", url, headers: teacherH, payload: { objectiveId: objectiveIds[2], action: "replace", skillId: "ccss-math.4.NOPE.Z.9" } });
  assert.equal(unknown.statusCode, 422);
  assert.equal(unknown.json().code, "unknown_skill");
  const mismatch = await app.inject({ method: "PATCH", url, headers: teacherH, payload: { objectiveId: objectiveIds[2], action: "replace", skillId: "ccss-ela.4.RL.3" } });
  assert.ok([422].includes(mismatch.statusCode), mismatch.body);
  const foreign = await app.inject({ method: "PATCH", url, headers: teacherH, payload: { objectiveId: randomUUID(), action: "confirm" } });
  assert.equal(foreign.statusCode, 404);

  // Atomic batch: confirm the proposal, replace with a real skill, no-match.
  const ok = await app.inject({
    method: "PATCH",
    url,
    headers: teacherH,
    payload: {
      decisions: [
        { objectiveId: objectiveIds[0], action: "confirm" },
        { objectiveId: objectiveIds[1], action: "no_match" },
        { objectiveId: objectiveIds[2], action: "replace", skillId: "ccss-math.4.OA.A.3" },
      ],
    },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  const objs = ok.json().units[0].objectives;
  assert.equal(objs[0].mappingStatus, "confirmed");
  assert.equal(objs[0].mappingSource, "model"); // provenance of the skill kept
  assert.equal(objs[0].steering, true);
  assert.equal(objs[1].mappingStatus, "unmapped");
  assert.equal(objs[1].mappingSource, "teacher");
  assert.equal(objs[1].needsReview, false); // a no-match is a decision
  assert.deepEqual(objs[2].skillRefs.map((r: any) => r.skillId), ["ccss-math.4.OA.A.3"]);
  assert.equal(objs[2].mappingSource, "teacher");
  assert.deepEqual(ok.json().reviewList, []);
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [o0] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, objectiveIds[0]!));
  assert.equal(o0.mappedBy, w.teacher.id);
  const nothing = await app.inject({ method: "PATCH", url, headers: teacherH, payload: { objectiveId: objectiveIds[1], action: "confirm" } });
  assert.equal(nothing.statusCode, 409);
  assert.equal(nothing.json().code, "nothing_to_confirm");

  // Revoked relationship → the publish-path gate refuses reads and writes.
  await db.update(s.learnerTeachers).set({ status: "REVOKED" } as any).where(eq(s.learnerTeachers.id, w.rel.id));
  const revokedGet = await app.inject({ method: "GET", url, headers: teacherH });
  assert.equal(revokedGet.statusCode, 403);
  const revokedPatch = await app.inject({ method: "PATCH", url, headers: teacherH, payload: { objectiveId: objectiveIds[0], action: "no_match" } });
  assert.equal(revokedPatch.statusCode, 403);
  const [still] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, objectiveIds[0]!));
  assert.equal(still.mappingStatus, "confirmed");
});

test("batch mapping confirmation exposes proposed attention and confirms explicit IDs or all proposals", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Compare equivalent fractions", codes: [["4.NF.B.3", "pending"]] },
    { text: "Add fractions with like denominators" },
    { text: "Explain fraction equivalence", codes: [["4.NF.B.4", "invalid"]] },
  ]);
  const s = await import("@aivo/db");
  await db
    .update(s.curriculumUnitObjectives)
    .set({
      skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NF.B.3" }],
      mappingSource: "model",
      mappingStatus: "proposed",
      mappingConfidence: 0.82,
    } as any)
    .where(inArray(s.curriculumUnitObjectives.id, objectiveIds));

  const detailUrl = `/api/teacher/curriculum/versions/${version.id}`;
  const before = await app.inject({ method: "GET", url: detailUrl, headers: teacherH });
  assert.equal(before.statusCode, 200, before.body);
  assert.deepEqual(before.json().mappingAttention, { needsConfirmation: 3, objectiveIds });
  assert.deepEqual(before.json().unverifiedStandards, ["4.NF.B.3", "4.NF.B.4"]);

  const batchUrl = `/api/teacher/curriculum/versions/${version.id}/mappings/confirm-batch`;
  const explicit = await app.inject({
    method: "POST",
    url: batchUrl,
    headers: teacherH,
    payload: { objectiveIds: objectiveIds.slice(0, 2) },
  });
  assert.equal(explicit.statusCode, 200, explicit.body);
  assert.deepEqual(explicit.json().confirmedObjectiveIds, objectiveIds.slice(0, 2));
  assert.equal(explicit.json().mappingAttention.needsConfirmation, 1);

  const all = await app.inject({ method: "POST", url: batchUrl, headers: teacherH, payload: { all: true } });
  assert.equal(all.statusCode, 200, all.body);
  assert.deepEqual(all.json().confirmedObjectiveIds, [objectiveIds[2]]);
  assert.equal(all.json().mappingAttention.needsConfirmation, 0);
});

test("a teacher decision on a draft is not re-mapped by the automatic pass at publish", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version, objectiveIds } = await draftVersion(db, w, [{ text: "Count to 100" }]);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  // Decide BEFORE publishing (draft mappings are editable too).
  const pre = await app.inject({
    method: "PATCH",
    url: `/api/teacher/curriculum/versions/${version.id}/mappings`,
    headers: teacherH,
    payload: { objectiveId: objectiveIds[0], action: "replace", skillId: "ccss-math.4.NBT.B.4" },
  });
  assert.equal(pre.statusCode, 200, pre.body);
  const calls: string[] = [];
  stub({ calls, map: proposing("ccss-math.4.NF.B.3") });
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: teacherH,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  assert.equal(pub.json().mapping.state, "not_needed");
  assert.ok(!calls.some((u) => u.includes("map-objectives")), "no model call for a teacher-decided objective");
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [o] = await db.select().from(s.curriculumUnitObjectives).where(eq(s.curriculumUnitObjectives.id, objectiveIds[0]!));
  assert.deepEqual(o.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  assert.equal(o.mappingSource, "teacher");
});

test("teacher decisions survive a draft re-save (PATCH → PUT /units → publish)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Count to 100" },
    { text: "Skip-count by fives" },
    { text: "Round numbers to the nearest ten" },
  ]);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  const url = `/api/teacher/curriculum/versions/${version.id}/mappings`;
  const pre = await app.inject({
    method: "PATCH",
    url,
    headers: teacherH,
    payload: {
      decisions: [
        { objectiveId: objectiveIds[0], action: "replace", skillId: "ccss-math.4.NBT.B.4" },
        { objectiveId: objectiveIds[1], action: "no_match" },
        { objectiveId: objectiveIds[2], action: "replace", skillId: "ccss-math.4.OA.A.3" },
      ],
    },
  });
  assert.equal(pre.statusCode, 200, pre.body);

  // The review editor saves wholesale: objective 0 sent back with its id and
  // unchanged text; objective 1 with no id but the same text; objective 2
  // with its id but reworded (its decision no longer applies); one new one.
  const put = await app.inject({
    method: "PUT",
    url: `/api/teacher/curriculum/versions/${version.id}/units`,
    headers: teacherH,
    payload: {
      units: [
        {
          title: "Place value & operations",
          durationWeeks: 3,
          objectives: [
            { id: objectiveIds[0], text: "Count to 100" },
            { text: "  skip-count   by fives " },
            { id: objectiveIds[2], text: "Add fractions that share a denominator" },
            { text: "Multiply by one digit" },
          ],
        },
      ],
    },
  });
  assert.equal(put.statusCode, 200, put.body);
  assert.equal(put.json().mappingDecisions.carried, 2);
  assert.deepEqual(put.json().mappingDecisions.droppedObjectiveIds, [objectiveIds[2]]);
  const saved = put.json().units[0].objectives;
  assert.equal(saved[0].id, objectiveIds[0], "PUT /units keeps the id of a row the request names");
  assert.equal(saved[0].mappingSource, "teacher");
  assert.equal(saved[0].mappingStatus, "confirmed");
  assert.equal(saved[1].mappingSource, "teacher");
  assert.equal(saved[1].mappingStatus, "unmapped");
  assert.equal(saved[2].mappingStatus, "unmapped");
  assert.equal(saved[2].mappingSource, null);

  const calls: string[] = [];
  const offered: string[] = [];
  stub({
    calls,
    map: (body) => {
      for (const o of body.objectives) offered.push(o.text);
      return proposing("ccss-math.4.NF.B.3")(body);
    },
  });
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: teacherH,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  // Only the reworded + the new objective reach the automatic pass.
  assert.deepEqual(offered.sort(), ["Add fractions that share a denominator", "Multiply by one digit"]);

  const s = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");
  const [unit] = await db.select().from(s.curriculumVersionUnits).where(eq(s.curriculumVersionUnits.versionId, version.id));
  const rows = await db
    .select()
    .from(s.curriculumUnitObjectives)
    .where(eq(s.curriculumUnitObjectives.unitId, unit.id))
    .orderBy(asc(s.curriculumUnitObjectives.orderIndex));
  assert.deepEqual(rows[0].skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  assert.equal(rows[0].mappingStatus, "confirmed");
  assert.equal(rows[0].mappingSource, "teacher");
  assert.equal(rows[0].mappedBy, w.teacher.id);
  assert.ok(rows[0].mappedAt instanceof Date);
  assert.deepEqual(rows[1].skillRefs, []);
  assert.equal(rows[1].mappingStatus, "unmapped");
  assert.equal(rows[1].mappingSource, "teacher");
  assert.equal(rows[1].mappedBy, w.teacher.id);
  assert.equal(rows[2].mappingSource, "model");
  assert.equal(rows[2].mappingStatus, "proposed");
  assert.equal(rows[3].mappingSource, "model");
});

test("a syllabus mapping decision reaches every live weekly plan that copied it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Fluently add multi-digit numbers", codes: [["4.NBT.B.4", "valid"]] },
    { text: "Multiply by one digit", codes: [["4.NBT.B.5", "valid"]] },
  ]);
  stub({});
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: teacherH,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  const mkPlan = async (weeksAhead: number) => {
    const r = await app.inject({
      method: "POST",
      url: "/api/teacher/weekly-plans",
      headers: teacherH,
      payload: {
        contextType: "LEARNER",
        contextId: w.learner.id,
        subject: "math",
        weekOf: new Date(Date.now() + weeksAhead * 7 * 24 * 3600_000).toISOString().slice(0, 10),
        curriculumVersionId: version.id,
        objectives: [
          { text: "Add multi-digit numbers", syllabusObjectiveId: objectiveIds[0] },
          { text: "Multiply by one digit", syllabusObjectiveId: objectiveIds[1] },
          { text: "Count by tens" },
        ],
      },
    });
    assert.equal(r.statusCode, 201, r.body);
    return r.json().plan;
  };
  const live = await mkPlan(3);
  const withdrawn = await mkPlan(5);
  assert.equal(live.objectives[0].mappingStatus, "confirmed");
  assert.deepEqual(live.objectives[0].skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(s.weeklyPlans).set({ state: "WITHDRAWN" } as any).where(eq(s.weeklyPlans.id, withdrawn.id));
  const [liveBefore] = await db.select().from(s.weeklyPlans).where(eq(s.weeklyPlans.id, live.id));

  const decide = await app.inject({
    method: "PATCH",
    url: `/api/teacher/curriculum/versions/${version.id}/mappings`,
    headers: teacherH,
    payload: {
      decisions: [
        { objectiveId: objectiveIds[0], action: "no_match" },
        { objectiveId: objectiveIds[1], action: "replace", skillId: "ccss-math.4.OA.A.3" },
      ],
    },
  });
  assert.equal(decide.statusCode, 200, decide.body);
  assert.deepEqual(decide.json().weeklyPlansUpdated, [live.id]);

  const [liveAfter] = await db.select().from(s.weeklyPlans).where(eq(s.weeklyPlans.id, live.id));
  const [o0, o1, o2] = liveAfter.objectives as any[];
  // no-match: the plan copy no longer steers (learning-svc: confirmed/proposed + refs).
  assert.equal(o0.mappingStatus, "unmapped");
  assert.equal(o0.mappingSource, "teacher");
  assert.deepEqual(o0.skillRefs, []);
  assert.equal(mappingSteers(o0.mappingStatus, true) && o0.skillRefs.length > 0, false);
  assert.equal(o0.syllabusObjectiveId, objectiveIds[0]);
  assert.deepEqual(o0.standardCodes, ["4.NBT.B.4"]);
  // replace: the plan now teaches the teacher's chosen skill.
  assert.equal(o1.mappingStatus, "confirmed");
  assert.equal(o1.mappingSource, "teacher");
  assert.deepEqual(o1.skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.OA.A.3" }]);
  // An unlinked plan objective keeps its own mapping.
  assert.deepEqual(o2, (liveBefore.objectives as any[])[2]);
  assert.equal(liveAfter.revision, Number(liveBefore.revision) + 1);
  const lastEvent = (liveAfter.statusEvents as any[]).at(-1);
  assert.equal(lastEvent.reason, "syllabus_mapping_decided");
  assert.equal(lastEvent.actorId, w.teacher.id);

  // Finished history is not rewritten.
  const [wAfter] = await db.select().from(s.weeklyPlans).where(eq(s.weeklyPlans.id, withdrawn.id));
  assert.equal((wAfter.objectives as any[])[0].mappingStatus, "confirmed");

  // A later plan correction that leaves the objectives alone keeps the
  // synced copy (it builds on the bumped revision, not the stale one).
  const later = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${live.id}`,
    headers: teacherH,
    payload: { resourceLinks: [] },
  });
  assert.equal(later.statusCode, 200, later.body);
  const [final] = await db.select().from(s.weeklyPlans).where(eq(s.weeklyPlans.id, live.id));
  assert.equal((final.objectives as any[])[0].mappingStatus, "unmapped");
  assert.equal(final.revision, Number(liveBefore.revision) + 2);
});

test("weekly plans map their objectives on create and on update", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  stub({ map: proposing("ccss-math.4.NF.B.3", 0.7) });
  const weekOf = new Date(Date.now() + 14 * 24 * 3600_000).toISOString().slice(0, 10);
  const create = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: teacherH,
    payload: {
      contextType: "LEARNER",
      contextId: w.learner.id,
      subject: "math",
      weekOf,
      objectives: ["Add multi-digit numbers with regrouping (4.NBT.B.4)", "Add fractions with the same denominator"],
    },
  });
  assert.equal(create.statusCode, 201, create.body);
  const objs = create.json().plan.objectives;
  assert.equal(objs[0].mappingSource, "standard");
  assert.equal(objs[0].mappingStatus, "proposed"); // typed code: never catalogue-validated
  assert.deepEqual(objs[0].skillRefs, [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }]);
  assert.deepEqual(objs[0].standardCodes, ["4.NBT.B.4"]);
  assert.equal(objs[1].mappingSource, "model");
  assert.equal(objs[1].mappingStatus, "proposed");
  assert.equal(objs[1].mappingConfidence, 0.7);
  assert.equal(create.json().plan.state, "READY");

  // A plan objective citing a confirmed syllabus objective inherits it.
  const { version, objectiveIds } = await draftVersion(db, w, [
    { text: "Fluently add multi-digit numbers", codes: [["4.NBT.B.4", "valid"]] },
  ]);
  const pub = await app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${version.id}/publish`,
    headers: teacherH,
    payload: { learnerIds: [w.learner.id] },
  });
  assert.equal(pub.statusCode, 200, pub.body);
  stub({}); // model now unavailable: an unlinked objective goes unmapped
  const patch = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${create.json().plan.id}`,
    headers: teacherH,
    payload: { objectives: [{ text: "Practice adding big numbers" }] },
  });
  assert.equal(patch.statusCode, 200, patch.body);
  assert.equal(patch.json().plan.objectives[0].mappingStatus, "unmapped");
  assert.equal(patch.json().mapping.state, "self_hosted_unavailable");

  const linked = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: teacherH,
    payload: {
      contextType: "LEARNER",
      contextId: w.learner.id,
      subject: "math",
      weekOf: new Date(Date.now() + 28 * 24 * 3600_000).toISOString().slice(0, 10),
      curriculumVersionId: version.id,
      objectives: [{ text: "Add multi-digit numbers", syllabusObjectiveId: objectiveIds[0] }],
    },
  });
  assert.equal(linked.statusCode, 201, linked.body);
  const lo = linked.json().plan.objectives[0];
  assert.equal(lo.syllabusObjectiveId, objectiveIds[0]);
  assert.equal(lo.mappingStatus, "confirmed");
  assert.equal(lo.mappingSource, "standard");
  assert.deepEqual(lo.standardCodes, ["4.NBT.B.4"]);

  // A cited syllabus objective outside the linked version is refused.
  const bad = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: teacherH,
    payload: {
      contextType: "LEARNER",
      contextId: w.learner.id,
      subject: "math",
      weekOf: new Date(Date.now() + 42 * 24 * 3600_000).toISOString().slice(0, 10),
      objectives: [{ text: "x y z", syllabusObjectiveId: objectiveIds[0] }],
    },
  });
  assert.equal(bad.statusCode, 422, bad.body);
});

test("term parser: parse_mode stored and returned; per-objective standards attach to their objective", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const teacherH = await auth(w.teacher, w.tenant.id, "TEACHER");
  stub({
    parse: () => ({
      status: 200,
      body: {
        subject: "math",
        total_terms: 1,
        unit_count: 1,
        parse_mode: "heuristic",
        llm_skipped_reason: "self_hosted_unavailable",
        terms: [
          {
            term_number: 1,
            units: [
              {
                title: "Operations",
                duration_weeks: 2,
                learning_objectives: ["Add multi-digit numbers (4.NBT.B.4)", "Multiply by one digit (4.NBT.B.5)"],
                standards_addressed: ["4.NBT.B.4", "4.NBT.B.5"],
              },
            ],
          },
        ],
      },
    }),
  });
  const upload = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/documents",
    headers: teacherH,
    payload: {
      filename: `g4-${RUN}.txt`,
      contentType: "text/plain",
      contentBase64: Buffer.from(`Unit 1 Operations ${RUN}: add multi-digit numbers 4.NBT.B.4; multiply 4.NBT.B.5`).toString("base64"),
      subject: "math",
      gradeLevel: "4",
    },
  });
  assert.equal(upload.statusCode, 201, upload.body);
  const { runOneParseJob } = await import("../src/lib/curriculum-parse.js");
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const docId = upload.json().document.id;
  for (let i = 0; i < 30; i++) {
    const [d] = await db.select().from(s.curriculumDocuments).where(eq(s.curriculumDocuments.id, docId));
    if (d.parseStatus === "parsed") break;
    await runOneParseJob(db);
    await new Promise((r) => setTimeout(r, 100));
  }
  const [version] = await db.select().from(s.curriculumVersions).where(eq(s.curriculumVersions.documentId, docId));
  assert.ok(version, "draft version created");
  assert.equal(version.parseMode, "heuristic");
  const detail = await app.inject({ method: "GET", url: `/api/teacher/curriculum/versions/${version.id}`, headers: teacherH });
  assert.equal(detail.json().parseMode, "heuristic");
  assert.equal(detail.json().llmSkippedReason, "self_hosted_unavailable");
  const objs = detail.json().units[0].objectives;
  assert.deepEqual(objs[0].standards.map((x: any) => x.code), ["4.NBT.B.4"]);
  assert.deepEqual(objs[1].standards.map((x: any) => x.code), ["4.NBT.B.5"]);
  const list = await app.inject({ method: "GET", url: "/api/teacher/curriculum/versions", headers: teacherH });
  assert.equal(list.json().versions.find((v: any) => v.id === version.id).parseMode, "heuristic");
});

test("teacherAlignment: parent-owned closed-enum write, validated and merged", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const url = `/api/family/learner-settings/${w.learner.id}`;
  const parentH = await auth(w.parent, w.tenant.id, "PARENT");

  const initial = await app.inject({ method: "GET", url, headers: parentH });
  assert.equal(initial.statusCode, 200);
  assert.deepEqual(initial.json().alignmentEffective, { teacherAlignment: "on", source: "platform_default" });

  for (const bad of [{ teacherAlignment: "maybe" }, { teacherAlignment: true }, { holidayLearning: "on" }, "off"]) {
    const r = await app.inject({ method: "PUT", url, headers: parentH, payload: { alignmentPreferences: bad } });
    assert.equal(r.statusCode, 400, `${JSON.stringify(bad)} → ${r.body}`);
    assert.equal(r.json().code, "invalid_alignment_preferences");
  }
  const teacherWrite = await app.inject({
    method: "PUT",
    url,
    headers: await auth(w.teacher, w.tenant.id, "TEACHER"),
    payload: { alignmentPreferences: { teacherAlignment: "off" } },
  });
  assert.equal(teacherWrite.statusCode, 403);

  const off = await app.inject({ method: "PUT", url, headers: parentH, payload: { alignmentPreferences: { teacherAlignment: "off" } } });
  assert.equal(off.statusCode, 200, off.body);
  assert.deepEqual(off.json().alignmentPreferences, { teacherAlignment: "off" });
  assert.deepEqual(off.json().alignmentEffective, { teacherAlignment: "off", source: "learner" });

  // Another settings write leaves the alignment preference alone.
  const other = await app.inject({ method: "PUT", url, headers: parentH, payload: { learningGoals: { dailyGoalMinutes: 20 } } });
  assert.deepEqual(other.json().alignmentPreferences, { teacherAlignment: "off" });

  // null clears back to the tenant default.
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(s.tenants).set({ settings: { teacherAlignmentDefault: "off" } } as any).where(eq(s.tenants.id, w.tenant.id));
  const cleared = await app.inject({ method: "PUT", url, headers: parentH, payload: { alignmentPreferences: { teacherAlignment: null } } });
  assert.deepEqual(cleared.json().alignmentPreferences, {});
  assert.deepEqual(cleared.json().alignmentEffective, { teacherAlignment: "off", source: "tenant_default" });
});
