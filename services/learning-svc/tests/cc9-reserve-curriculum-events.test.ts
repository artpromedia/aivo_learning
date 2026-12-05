/**
 * CC9 (audit S4), event side: POST /api/learning/internal/curriculum-event
 * withdraws ready reserve lessons the class curriculum has left.
 *
 * The real prepare route fills the reserve (the nightly filler's path) while
 * the brain-svc resolver serves a published class curriculum, so every row
 * records the version and unit it was planned for. Each case then sends one
 * event through the real app and reads the rows back:
 *   - ended: rows written for the version are invalidated (curriculum_changed);
 *     a replay moves nothing; another version's event moves nothing;
 *   - superseded: only rows planned after the old assignment's last day;
 *   - published / scheduled: rows of the subject written for another version,
 *     planned on or after the new assignment's first day;
 *   - CLASSROOM scope reaches enrolled learners and stops at the tenant;
 *   - a platform (tenant-less) event and a row with no recorded pin are left;
 *   - pacing.plan.rebased compares with the live unit, keeps a lesson filled
 *     ahead for a later day, and answers 503 while the resolver is down.
 *
 * LABEL: ci-local-synthetic. ai-svc and brain-svc are fetch stubs (STUB
 * GENERATION, canned content, no model). Skipped when DATABASE_URL is unset.
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, seedFamily, type Family, type Harness } from "./helpers/k12-7-harness.js";
import { stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV } from "../src/services/lesson-script-mode.js";
import { MAX_REBASED_LEARNERS, parseReserveCurriculumEvent } from "../src/services/reserve-curriculum-events.js";

const SKIP = dbSuiteSkip();
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";

const PATH = "/api/learning/internal/curriculum-event";
const GRADE = "11";
const DELIVERY = "10";
const TUTOR = "nova";
const VERSION = "c9e0c9e0-0000-4000-8000-000000000001";
const OTHER_VERSION = "c9e0c9e0-0000-4000-8000-000000000002";
const UNIT_1 = "c9e0c9e0-0000-4000-8000-0000000000a1";
const UNIT_2 = "c9e0c9e0-0000-4000-8000-0000000000a2";
const SERVICE = { "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!, "x-internal-service": "family-svc" };

let h: Harness;
const realFetch = globalThis.fetch;
let brainContext: ((learnerId: string, tenantId: string) => Record<string, unknown>) | null = null;
const learnersSeeded: string[] = [];
const families: Family[] = [];
const TOUCHED_ENV = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_KILL_ENV, GENERATED_LESSONS_FLAG_ENV, "AIVO_LESSON_RESERVE_REFILL"];
const SAVED_ENV: Record<string, string | undefined> = {};
let reserve: typeof import("../src/services/lesson-reserve.js");
let runner: typeof import("../src/services/lesson-reserve-runner.js");

const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

function classOn(unitId: string) {
  return (learnerId: string, tenantId: string) => ({
    learnerId,
    tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceId: "asg-cc9e",
    curriculumVersionId: VERSION,
    sourceStatus: "published",
    gradeLevel: GRADE,
    activeUnit: unitId === UNIT_1 ? "Unit one" : "Unit two",
    activeUnitId: unitId,
    timezone: "America/Chicago",
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    objectiveDetails: [],
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: "school_sync",
      curriculumSource: "teacher_uploaded_plan",
      gradeLevel: GRADE,
      unitId,
      objectiveIds: [],
      curriculumVersionId: VERSION,
      assignmentId: "asg-cc9e",
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  });
}

async function clearSuiteCache() {
  if (learnersSeeded.length === 0) return;
  await h.db.execute(sql`
    DELETE FROM generated_lesson_scripts
     WHERE status = 'active'
       AND grounding_key IN (SELECT grounding_key FROM lesson_reserve_items WHERE learner_id IN (${sql.join(learnersSeeded.map((id) => sql`${id}::uuid`), sql`, `)}))`);
}

before(async () => {
  if (SKIP) return;
  for (const key of TOUCHED_ENV) SAVED_ENV[key] = process.env[key];
  h = await bootHarness();
  reserve = await import("../src/services/lesson-reserve.js");
  runner = await import("../src/services/lesson-reserve-runner.js");
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      return new Response(
        JSON.stringify({
          content: JSON.stringify(stubLessonForWireBody(body)),
          model: "stub-generation", prompt_tokens: 10, completion_tokens: 200,
          quality_score: 0.95, quality_gate_passed: true, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/curriculum-context") && brainContext) {
      const u = new URL(url);
      const learnerId = u.searchParams.get("learnerId") ?? u.pathname.split("/").find((part) => /^[0-9a-f-]{36}$/i.test(part)) ?? "";
      const fam = families.find((f) => f.learnerId === learnerId) ?? families[families.length - 1];
      return new Response(JSON.stringify(brainContext(fam?.learnerId ?? learnerId, fam?.tenantId ?? "")), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const key of TOUCHED_ENV) {
    if (SAVED_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED_ENV[key];
  }
  if (SKIP) return;
  await reserve.reserveIdle();
  await clearSuiteCache();
  await h?.close();
});

beforeEach(async () => {
  if (SKIP) return;
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  process.env[GENERATED_LESSONS_FLAG_ENV] = "true";
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  brainContext = classOn(UNIT_1);
  await clearSuiteCache();
});

async function items(fam: Family): Promise<any[]> {
  return rowsOf(await h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${fam.learnerId}::uuid AND tutor_slug = ${TUTOR} ORDER BY plan_day, created_at`));
}

/** A learner whose reserve was filled on UNIT_1 of VERSION, with at least two rows. */
async function filledLearner(): Promise<{ fam: Family; ids: string[] }> {
  const fam = await seedFamily(h, { label: "cc9e", grade: GRADE, deliveryLevel: DELIVERY });
  await h.db.update(h.dbm.learnerProfiles).set({ baselineCompletedAt: new Date() } as any).where(h.orm.eq(h.dbm.learnerProfiles.learnerId, fam.learnerId));
  learnersSeeded.push(fam.learnerId);
  families.push(fam);
  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, trigger: "nightly" });
  await clearSuiteCache();
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  const rows = await items(fam);
  assert.ok(rows.length >= 2, `the filler stored at least two reserve lessons (${rows.length})`);
  for (const row of rows) {
    assert.equal(row.state, "ready");
    assert.deepEqual(row.quality_gate_result.reserveCurriculumPin, { curriculumVersionId: VERSION, unitId: UNIT_1 });
  }
  return { fam, ids: rows.map((row) => row.id) };
}

function send(eventType: string, payload: unknown, headers: Record<string, string> = SERVICE) {
  return h.app.inject({ method: "POST", url: PATH, headers: { "content-type": "application/json", ...headers }, payload: JSON.stringify({ eventType, payload }) });
}

function assignment(fam: Family, over: Record<string, unknown> = {}) {
  return {
    assignmentId: "asg-cc9e",
    curriculumVersionId: VERSION,
    tenantId: fam.tenantId,
    scopeType: "LEARNER",
    scopeId: fam.learnerId,
    subject: "math",
    // The rest of the payload packages/db's publication enqueues; the route
    // reads only the fields above and must accept these.
    gradeLevel: GRADE,
    authorityLevel: "teacher",
    effectiveFrom: today(),
    effectiveTo: null,
    ...over,
  };
}

const states = async (fam: Family) => (await items(fam)).map((row) => [row.state, row.invalidated_reason ?? null]);
const allReady = async (fam: Family) => (await items(fam)).every((row) => row.state === "ready");
const allWithdrawn = async (fam: Family) =>
  (await items(fam)).every((row) => row.state === "invalidated" && row.invalidated_reason === "curriculum_changed");

test("the event parser names every problem the drain should dead-letter, and accepts both envelopes", () => {
  assert.deepEqual(parseReserveCurriculumEvent("curriculum.assignment.revoked", {}), { ok: false, problems: ["unsupported eventType: curriculum.assignment.revoked"] });
  assert.deepEqual(parseReserveCurriculumEvent("", {}), { ok: false, problems: ["eventType is required"] });
  const bad = parseReserveCurriculumEvent("curriculum.assignment.ended", { scopeType: "PLANET", tenantId: "x" });
  assert.equal(bad.ok, false);
  assert.equal((bad as { problems: string[] }).problems.length, 6);
  const tooMany = parseReserveCurriculumEvent("pacing.plan.rebased", {
    tenantId: VERSION,
    subject: "math",
    learnerIds: Array.from({ length: MAX_REBASED_LEARNERS + 1 }, () => VERSION),
  });
  assert.equal(tooMany.ok, false);
  const ok = parseReserveCurriculumEvent("curriculum.assignment.superseded", {
    assignmentId: "a", curriculumVersionId: VERSION, tenantId: null, scopeType: "CLASSROOM", scopeId: "c", subject: "math", effectiveTo: "2026-12-04",
  });
  assert.equal(ok.ok, true);
  assert.equal((ok as any).event.effectiveTo, "2026-12-04");
  const rebased = parseReserveCurriculumEvent("pacing.plan.rebased", { tenantId: VERSION, learnerIds: [UNIT_1, UNIT_1], subject: "math" });
  assert.deepEqual((rebased as any).event.learnerIds, [UNIT_1]);
});

test("the route takes only a listed service with the service token", { skip: SKIP, timeout: 120_000 }, async () => {
  const payload = { assignmentId: "a", curriculumVersionId: VERSION, tenantId: VERSION, scopeType: "LEARNER", scopeId: UNIT_1, subject: "math" };
  assert.equal((await send("curriculum.assignment.ended", payload, { "x-internal-service": "web-bff", "x-service-token": SERVICE["x-service-token"] })).statusCode, 403);
  assert.equal((await send("curriculum.assignment.ended", payload, { "x-internal-service": "family-svc", "x-service-token": "wrong" })).statusCode, 401);
  const invalid = await send("curriculum.assignment.ended", { ...payload, scopeType: "PLANET" });
  assert.equal(invalid.statusCode, 400, invalid.body);
  assert.equal(JSON.parse(invalid.body).code, "invalid_event");
  // identity-svc's drain delivers district publishes (packages/db enqueues a
  // learning-svc twin of every brain-svc curriculum row).
  const district = await send("curriculum.assignment.ended", payload, { ...SERVICE, "x-internal-service": "identity-svc" });
  assert.equal(district.statusCode, 200, district.body);
});

test("[stub generation] ended: the version's lessons are withdrawn; a replay and another version's event move nothing", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  const other = await send("curriculum.assignment.ended", assignment(fam, { curriculumVersionId: OTHER_VERSION }));
  assert.equal(other.statusCode, 200, other.body);
  assert.equal(JSON.parse(other.body).invalidated, 0);
  assert.ok(await allReady(fam));

  const res = await send("curriculum.assignment.ended", assignment(fam));
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(JSON.parse(res.body), { eventType: "curriculum.assignment.ended", status: "applied", invalidated: ids.length, learners: 1 });
  assert.ok(await allWithdrawn(fam), JSON.stringify(await states(fam)));

  const replay = await send("curriculum.assignment.ended", assignment(fam));
  assert.equal(replay.statusCode, 200);
  assert.equal(JSON.parse(replay.body).invalidated, 0);
});

test("[stub generation] superseded: lessons planned through the old assignment's last day stay; later ones are withdrawn", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  await h.db.execute(sql`UPDATE lesson_reserve_items SET plan_day = ${today()}::date WHERE id = ${ids[0]}::uuid`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET plan_day = ${plusDays(5)}::date WHERE id IN (${sql.join(ids.slice(1).map((id) => sql`${id}::uuid`), sql`, `)})`);
  const res = await send("curriculum.assignment.superseded", assignment(fam, { effectiveTo: plusDays(2) }));
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(JSON.parse(res.body).invalidated, ids.length - 1);
  const rows = await items(fam);
  for (const row of rows) {
    if (row.id === ids[0]) assert.equal(row.state, "ready", "the lesson for a day the old assignment still covers stays");
    else assert.equal(row.invalidated_reason, "curriculum_changed");
  }
});

test("[stub generation] published: lessons of the subject written for another version are withdrawn; the same version's stay; another subject's event moves nothing", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  const same = await send("curriculum.assignment.published", assignment(fam));
  assert.equal(JSON.parse(same.body).invalidated, 0, same.body);
  const reading = await send("curriculum.assignment.published", assignment(fam, { curriculumVersionId: OTHER_VERSION, subject: "ela" }));
  assert.equal(reading.statusCode, 200, reading.body);
  assert.equal(JSON.parse(reading.body).invalidated, 0, "a reading assignment does not touch the math tutor's lessons");
  assert.ok(await allReady(fam));

  const res = await send("curriculum.assignment.published", assignment(fam, { curriculumVersionId: OTHER_VERSION }));
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(JSON.parse(res.body).invalidated, ids.length);
  assert.ok(await allWithdrawn(fam));
});

test("[stub generation] scheduled: only lessons planned on or after the new assignment's first day are withdrawn", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  await h.db.execute(sql`UPDATE lesson_reserve_items SET plan_day = ${today()}::date WHERE id = ${ids[0]}::uuid`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET plan_day = ${plusDays(6)}::date WHERE id IN (${sql.join(ids.slice(1).map((id) => sql`${id}::uuid`), sql`, `)})`);
  const res = await send("curriculum.assignment.scheduled", assignment(fam, { curriculumVersionId: OTHER_VERSION, effectiveFrom: plusDays(3) }));
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(JSON.parse(res.body).invalidated, ids.length - 1);
  assert.equal((await items(fam)).find((row) => row.id === ids[0]).state, "ready");
});

test("[stub generation] CLASSROOM scope reaches the enrolled learner and stops at the event's tenant", { skip: SKIP, timeout: 240_000 }, async () => {
  const { fam: enrolled } = await filledLearner();
  const { fam: elsewhere } = await filledLearner();
  const { schools, classrooms, classroomEnrollments } = h.dbm as any;
  const [school] = await h.db.insert(schools).values({ tenantId: enrolled.tenantId, name: `cc9e school ${Date.now()}` }).returning();
  const [room] = await h.db.insert(classrooms).values({ schoolId: school.id, tenantId: enrolled.tenantId, name: "cc9e room", subject: "math" }).returning();
  await h.db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: enrolled.learnerId });
  // A classmate's sibling in the same tenant, not in the class, with copies of the same lessons.
  const { users, learners } = h.dbm as any;
  const [siblingUser] = await h.db
    .insert(users)
    .values({ tenantId: enrolled.tenantId, name: "Synthetic Sibling", email: `cc9e-s-${Date.now()}@test.local`, role: "LEARNER" })
    .returning();
  const [sibling] = await h.db
    .insert(learners)
    .values({ tenantId: enrolled.tenantId, userId: siblingUser.id, parentId: enrolled.parentId, name: "Synthetic Sibling", gradeLevel: GRADE })
    .returning();
  learnersSeeded.push(sibling.id);
  await h.db.execute(sql`
    INSERT INTO lesson_reserve_items
    SELECT (jsonb_populate_record(NULL::lesson_reserve_items,
              to_jsonb(r) || jsonb_build_object('id', gen_random_uuid(), 'learner_id', ${sibling.id}::uuid))).*
      FROM lesson_reserve_items r WHERE r.learner_id = ${enrolled.learnerId}::uuid`);
  const siblingFam = { ...enrolled, learnerId: sibling.id };
  try {
    assert.ok((await items(siblingFam)).length > 0);
    const res = await send("curriculum.assignment.ended", assignment(enrolled, { scopeType: "CLASSROOM", scopeId: room.id }));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(JSON.parse(res.body).learners, 1);
    assert.ok(await allWithdrawn(enrolled));
    assert.ok(await allReady(siblingFam), "a learner of the same tenant who is not in the class keeps every lesson");
    assert.ok(await allReady(elsewhere), "a learner of another tenant with the same version keeps every lesson");
  } finally {
    await h.db.execute(sql`DELETE FROM lesson_reserve_items WHERE learner_id = ${sibling.id}::uuid`);
    await h.db.delete(classroomEnrollments).where(h.orm.eq(classroomEnrollments.classroomId, room.id));
    await h.db.delete(classrooms).where(h.orm.eq(classrooms.id, room.id));
    await h.db.delete(schools).where(h.orm.eq(schools.id, school.id));
  }
});

test("[stub generation] a platform event (no tenant) is acknowledged and moves nothing; a row with no pin is never judged", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  const platform = await send("curriculum.assignment.ended", assignment(fam, { tenantId: null }));
  assert.equal(platform.statusCode, 200, platform.body);
  assert.deepEqual(JSON.parse(platform.body), { eventType: "curriculum.assignment.ended", status: "skipped", reason: "platform_scope" });
  assert.ok(await allReady(fam));

  await h.db.execute(sql`UPDATE lesson_reserve_items SET quality_gate_result = quality_gate_result - 'reserveCurriculumPin' WHERE id = ${ids[0]}::uuid`);
  const res = await send("curriculum.assignment.ended", assignment(fam));
  assert.equal(JSON.parse(res.body).invalidated, ids.length - 1);
  assert.equal((await items(fam)).find((row) => row.id === ids[0]).state, "ready");
});

test("[stub generation] pacing.plan.rebased: lessons of the unit the class left are withdrawn; a lesson filled ahead waits; the same unit stays", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam, ids } = await filledLearner();
  const rebased = { tenantId: fam.tenantId, learnerIds: [fam.learnerId], subject: "math" };
  const headers = { ...SERVICE, "x-internal-service": "brain-svc" };
  const unchanged = await send("pacing.plan.rebased", rebased, headers);
  assert.equal(unchanged.statusCode, 200, unchanged.body);
  assert.equal(JSON.parse(unchanged.body).invalidated, 0);

  await h.db.execute(sql`
    UPDATE lesson_reserve_items
       SET quality_gate_result = jsonb_set(quality_gate_result, '{reserveCurriculumPin,effectiveOn}', to_jsonb(${plusDays(4)}::text))
     WHERE id = ${ids[0]}::uuid`);
  brainContext = classOn(UNIT_2);
  const res = await send("pacing.plan.rebased", rebased, headers);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(JSON.parse(res.body).invalidated, ids.length - 1);
  for (const row of await items(fam)) {
    if (row.id === ids[0]) assert.equal(row.state, "ready", "a lesson filled ahead for a later day is not judged against today's unit");
    else assert.equal(row.invalidated_reason, "curriculum_changed");
  }
});

test("[stub generation] pacing.plan.rebased while the resolver is down: 503 retryable and every lesson stays", { skip: SKIP, timeout: 180_000 }, async () => {
  const { fam } = await filledLearner();
  brainContext = null;
  const res = await send("pacing.plan.rebased", { tenantId: fam.tenantId, learnerIds: [fam.learnerId], subject: "math" }, { ...SERVICE, "x-internal-service": "brain-svc" });
  assert.equal(res.statusCode, 503, res.body);
  assert.deepEqual(JSON.parse(res.body), { code: "live_curriculum_unavailable", retryable: true, invalidated: 0, unresolvedLearners: 1 });
  assert.ok(await allReady(fam));
});
