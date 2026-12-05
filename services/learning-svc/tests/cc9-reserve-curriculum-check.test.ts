/**
 * CC9 (audit S4): offline reserve lessons follow the class curriculum.
 *
 * The real prepare route fills the reserve (the nightly filler's path) while
 * the brain-svc resolver serves a published class curriculum, and every row
 * records the unit it was planned for. The offline envelope route then checks
 * each row against the live curriculum before a device receives it:
 *   - the class is still on the unit: the rows are offered;
 *   - pacing moved the unit, or the assignment ended: the rows are withheld
 *     and invalidated with reason curriculum_changed;
 *   - the resolver cannot be reached at sync: the rows are offered, as before;
 *   - a row with no recorded pin (filled before CC9) is offered, as before.
 *
 * LABEL: ci-local-synthetic. ai-svc and brain-svc are fetch stubs (STUB
 * GENERATION, canned content, no model). Skipped when DATABASE_URL is unset.
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, seedFamily, type Family, type Harness } from "./helpers/k12-7-harness.js";
import { stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV } from "../src/services/lesson-script-mode.js";

const SKIP = dbSuiteSkip();
process.env.NODE_ENV = "test";

const GRADE = "11";
const DELIVERY = "10";
const TUTOR = "nova";
const VERSION = "c9c9c9c9-0000-4000-8000-000000000001";
const UNIT_1 = "c9c9c9c9-0000-4000-8000-0000000000a1";
const UNIT_2 = "c9c9c9c9-0000-4000-8000-0000000000a2";

let h: Harness;
const realFetch = globalThis.fetch;
/** What the brain-svc stub answers for curriculum-context (`on` is the request's date); null answers 503. */
let brainContext: ((learnerId: string, tenantId: string, on: string | null) => Record<string, unknown>) | null = null;
const learnersSeeded: string[] = [];
const TOUCHED_ENV = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_KILL_ENV, GENERATED_LESSONS_FLAG_ENV, "AIVO_LESSON_RESERVE_REFILL"];
const SAVED_ENV: Record<string, string | undefined> = {};
let reserve: typeof import("../src/services/lesson-reserve.js");
let runner: typeof import("../src/services/lesson-reserve-runner.js");

const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);

/** A published class curriculum on `unitId` (an unmapped teacher objective, so the walk is the learner's own). */
function classOn(unitId: string, versionId: string = VERSION) {
  return (learnerId: string, tenantId: string) => ({
    learnerId,
    tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceId: "asg-cc9",
    curriculumVersionId: versionId,
    sourceStatus: "published",
    gradeLevel: GRADE,
    activeUnit: unitId === UNIT_1 ? "Unit one" : `Unit ${unitId.slice(-4)}`,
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
      curriculumVersionId: versionId,
      assignmentId: "asg-cc9",
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  });
}

/** The assignment ended: the resolver answers with no class curriculum. */
function noClassCurriculum(learnerId: string, tenantId: string) {
  return {
    learnerId,
    tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "degraded_fallback",
    curriculumSource: "grade_level_fallback",
    gradeLevel: GRADE,
    resolutionState: "resolved",
    objectiveDetails: [],
    provenance: { curriculumSource: "grade_level_fallback", degradationReason: "no_published_curriculum" },
    degradationReason: "no_published_curriculum",
    fallbackUsed: true,
  };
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
      return new Response(JSON.stringify(brainContext(fam?.learnerId ?? learnerId, fam?.tenantId ?? "", u.searchParams.get("on"))), {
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
  // No background refill: each test counts the rows it filled.
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  brainContext = classOn(UNIT_1);
  await clearSuiteCache();
});

const families: Family[] = [];

async function seedLearner(): Promise<Family> {
  const fam = await seedFamily(h, { label: "cc9", grade: GRADE, deliveryLevel: DELIVERY });
  await h.db.update(h.dbm.learnerProfiles).set({ baselineCompletedAt: new Date() } as any).where(h.orm.eq(h.dbm.learnerProfiles.learnerId, fam.learnerId));
  learnersSeeded.push(fam.learnerId);
  families.push(fam);
  return fam;
}

async function items(fam: Family): Promise<any[]> {
  return rowsOf(await h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${fam.learnerId}::uuid AND tutor_slug = ${TUTOR} ORDER BY plan_day, created_at`));
}

async function fill(fam: Family) {
  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, trigger: "nightly" });
  await clearSuiteCache();
  return r;
}

const envelopes = (fam: Family) =>
  call(h, fam.parentToken, "GET", `/api/learning/lesson-reserve/envelopes?learnerId=${fam.learnerId}&tutorSlug=${TUTOR}`);

/** Fill for UNIT_1 and check what the rows recorded. */
async function filledOnUnitOne(): Promise<{ fam: Family; ids: string[] }> {
  const fam = await seedLearner();
  const r = await fill(fam);
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  const rows = await items(fam);
  assert.ok(rows.length > 0, `the filler stored reserve lessons (${JSON.stringify(r)})`);
  for (const row of rows) {
    assert.equal(row.state, "ready");
    assert.deepEqual(row.quality_gate_result.reserveCurriculumPin, { curriculumVersionId: VERSION, unitId: UNIT_1 }, "the row records the class unit it was planned for");
  }
  // The envelope route reads top-level `passed` flags on the quality, safety
  // and grounding results, which a real fill does not write (it records its
  // verdicts under quality_gate_result.gateReceipts), so today it offers no
  // filled row at all. That predates CC9 and is reported in the coordination
  // log for a decision. Mark the rows the way the route reads them so these
  // tests check the curriculum rule alone.
  await h.db.execute(sql`
    UPDATE lesson_reserve_items
       SET quality_gate_result = quality_gate_result || '{"passed": true}'::jsonb,
           safety_gate_result = '{"passed": true}'::jsonb,
           grounding_receipt = coalesce(grounding_receipt, '{}'::jsonb) || '{"passed": true}'::jsonb
     WHERE learner_id = ${fam.learnerId}::uuid`);
  return { fam, ids: rows.map((row) => row.id) };
}

test("[stub generation] the class is still on the unit: every filled row is offered and stays ready", { skip: SKIP, timeout: 120_000 }, async () => {
  const { fam, ids } = await filledOnUnitOne();
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.envelopes.length, ids.length);
  assert.ok((await items(fam)).every((row) => row.state === "ready"));
});

test("[stub generation] pacing moved the class to the next unit: the rows are withheld and invalidated curriculum_changed", { skip: SKIP, timeout: 120_000 }, async () => {
  const { fam, ids } = await filledOnUnitOne();
  brainContext = classOn(UNIT_2);
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.envelopes.length, 0, "no lesson for the unit the class has left reaches the device");
  const rows = await items(fam);
  assert.equal(rows.length, ids.length);
  for (const row of rows) {
    assert.equal(row.state, "invalidated");
    assert.equal(row.invalidated_reason, "curriculum_changed");
  }
});

test("[stub generation] the assignment ended (no class curriculum now): the rows are withheld and invalidated", { skip: SKIP, timeout: 120_000 }, async () => {
  const { fam } = await filledOnUnitOne();
  brainContext = noClassCurriculum;
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.envelopes.length, 0);
  assert.ok((await items(fam)).every((row) => row.state === "invalidated" && row.invalidated_reason === "curriculum_changed"));
});

test("[stub generation] the resolver cannot be reached at sync: the rows are offered as before and stay ready", { skip: SKIP, timeout: 120_000 }, async () => {
  const { fam, ids } = await filledOnUnitOne();
  brainContext = null;
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.envelopes.length, ids.length);
  assert.ok((await items(fam)).every((row) => row.state === "ready"));
});

test("[stub generation] a row with no recorded pin (filled before CC9) is offered as before; pinned rows of the old unit are not", { skip: SKIP, timeout: 120_000 }, async () => {
  const { fam, ids } = await filledOnUnitOne();
  const legacy = ids[0];
  await h.db.execute(sql`UPDATE lesson_reserve_items SET quality_gate_result = quality_gate_result - 'reserveCurriculumPin' WHERE id = ${legacy}::uuid`);
  brainContext = classOn(UNIT_2);
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  assert.deepEqual(res.body.envelopes.map((e: any) => e.reserveItemId ?? e.id), [legacy]);
  const rows = await items(fam);
  assert.equal(rows.find((row) => row.id === legacy).state, "ready");
  assert.ok(rows.filter((row) => row.id !== legacy).every((row) => row.invalidated_reason === "curriculum_changed"));
});

test("reserveCurriculumStale compares units and never judges an unknown side", { skip: false }, async () => {
  const { reserveCurriculumStale, reserveCurriculumPinOf } = await import("../src/services/lesson-reserve.js");
  const pin = (unitId: string | null) => ({ curriculumVersionId: "v", unitId });
  assert.equal(reserveCurriculumStale(pin("u1"), pin("u1")), false);
  assert.equal(reserveCurriculumStale(pin("u1"), pin("u2")), true);
  assert.equal(reserveCurriculumStale(pin("u1"), pin(null)), true, "the class curriculum ended");
  assert.equal(reserveCurriculumStale(pin(null), pin("u1")), true, "a class curriculum was published");
  assert.equal(reserveCurriculumStale(pin(null), pin(null)), false);
  assert.equal(reserveCurriculumStale(null, pin("u2")), false, "no recorded pin: not judged");
  assert.equal(reserveCurriculumStale(pin("u1"), null), false, "live curriculum unknown: not judged");
  assert.equal(reserveCurriculumPinOf({ passed: true }), null);
  assert.deepEqual(reserveCurriculumPinOf({ reserveCurriculumPin: { curriculumVersionId: "v", unitId: "" } }), { curriculumVersionId: "v", unitId: null });
});

test("every reason the service can write is allowed by the table's constraint (migration 0475)", { skip: false }, async () => {
  const { readFileSync } = await import("node:fs");
  const { RESERVE_INVALIDATION_REASONS } = await import("../src/services/lesson-reserve.js");
  const migration = readFileSync(new URL("../../../packages/db/drizzle/0475_lesson_reserve_curriculum_changed.sql", import.meta.url), "utf8");
  for (const reason of RESERVE_INVALIDATION_REASONS) {
    assert.ok(migration.includes(`'${reason}'`), `chk_lesson_reserve_invalidated_reason must allow ${reason}`);
  }
});

test("nextUnitStartDay: the next unit's first school day, only when the unit ends within three school days", { skip: false }, async () => {
  const { nextUnitStartDay } = await import("../src/services/reserve-next-unit.js");
  // Wed 12 to Wed 19 March 2031, the weekend skipped.
  const days = ["2031-03-12", "2031-03-13", "2031-03-14", "2031-03-17", "2031-03-18", "2031-03-19"];
  const at = (currentPacingEnd: string | null, nextPacingStart: string | null = null, schoolDays: string[] = days) =>
    nextUnitStartDay({ schoolDays, currentPacingEnd, nextPacingStart });
  assert.equal(at("2031-03-13", "2031-03-17"), "2031-03-17", "ends on the second school day");
  assert.equal(at("2031-03-14"), "2031-03-17", "ends on the third school day; the next has no start of its own");
  assert.equal(at("2031-03-15"), "2031-03-17", "ends on the Saturday before the fourth school day");
  assert.equal(at("2031-03-12"), "2031-03-13", "ends today");
  assert.equal(at("2031-03-13", "2031-03-18"), "2031-03-18", "the next unit is paced from a later day");
  assert.equal(at("2031-03-17"), null, "ends on the fourth school day: not within the next three");
  assert.equal(at("2031-03-10"), null, "ended before today: the class has already left it");
  assert.equal(at(null), null, "no pacing end");
  assert.equal(at("2031-03-13", null, days.slice(0, 3)), null, "too few school days known to judge");
  assert.equal(at("2031-03-13", "2031-04-30"), null, "the next unit starts after the known school days");
});

test("reserveRowNotYetDue: only a lesson filled ahead whose day has not come", { skip: false }, async () => {
  const { reserveRowNotYetDue, reserveCurriculumPinOf } = await import("../src/services/lesson-reserve.js");
  const today = "2031-03-12";
  assert.equal(reserveRowNotYetDue(null, today), false);
  assert.equal(reserveRowNotYetDue({ curriculumVersionId: "v", unitId: "u" }, today), false);
  assert.equal(reserveRowNotYetDue({ curriculumVersionId: "v", unitId: "u", effectiveOn: "2031-03-13" }, today), true);
  assert.equal(reserveRowNotYetDue({ curriculumVersionId: "v", unitId: "u", effectiveOn: today }, today), false, "due today");
  assert.deepEqual(
    reserveCurriculumPinOf({ reserveCurriculumPin: { curriculumVersionId: "v", unitId: "u", effectiveOn: "2031-03-13" } }),
    { curriculumVersionId: "v", unitId: "u", effectiveOn: "2031-03-13" },
  );
});

test("[stub generation] the unit ends within three school days: the next unit's lessons are filled ahead and wait for their day", { skip: SKIP, timeout: 180_000 }, async () => {
  const fam = await seedLearner();
  const days = await reserve.upcomingSchoolDays(h.db, fam.learnerId, 6);
  assert.ok(days.length >= 4, "the learner has school days ahead");
  const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  // A real class version: unit A ends on the second school day, unit B is paced from the third.
  const [source] = await h.db.insert(h.dbm.curriculumSources).values({ tenantId: fam.tenantId, authorityType: "classroom_teacher", authorityRef: fam.parentId, authorityName: "CC9 teacher", sourceType: "teacher_supplied" }).returning();
  const [version] = await h.db.insert(h.dbm.curriculumVersions).values({ sourceId: source.id, tenantId: fam.tenantId, subject: "math", gradeLevel: GRADE, title: `CC9 ahead ${fam.learnerId.slice(0, 8)}`, status: "PUBLISHED", createdBy: fam.parentId }).returning();
  const [unitA] = await h.db.insert(h.dbm.curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Unit A", pacingStart: plusDays(days[0]!, -30), pacingEnd: days[1] }).returning();
  const [unitB] = await h.db.insert(h.dbm.curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 1, title: "Unit B", pacingStart: days[2], pacingEnd: plusDays(days[2]!, 30) }).returning();
  const onA = classOn(unitA.id, version.id);
  const onB = classOn(unitB.id, version.id);
  brainContext = (learnerId, tenantId, on) => (on && on >= days[2]! ? onB : onA)(learnerId, tenantId);

  const r = await fill(fam);
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  assert.equal(r.nextUnitOn, days[2], JSON.stringify(r));
  assert.ok(r.nextUnitFilled > 0, JSON.stringify(r));
  const planDays = new Map(
    rowsOf(await h.db.execute(sql`SELECT id::text AS id, plan_day::text AS d FROM lesson_reserve_items WHERE learner_id = ${fam.learnerId}::uuid`)).map((x: any) => [x.id, x.d]),
  );
  const rows = await items(fam);
  const ahead = rows.filter((row) => row.quality_gate_result?.reserveCurriculumPin?.unitId === unitB.id);
  const current = rows.filter((row) => row.quality_gate_result?.reserveCurriculumPin?.unitId === unitA.id);
  assert.equal(ahead.length, r.nextUnitFilled);
  assert.ok(current.length > 0);
  for (const row of ahead) {
    assert.equal(row.state, "ready");
    assert.deepEqual(row.quality_gate_result.reserveCurriculumPin, { curriculumVersionId: version.id, unitId: unitB.id, effectiveOn: days[2] });
    assert.ok(planDays.get(row.id)! >= days[2]!, "a lesson filled ahead is planned from its due day");
  }
  for (const row of current) {
    assert.equal(row.state, "ready", "filling ahead withdrew none of today's lessons");
    assert.deepEqual(row.quality_gate_result.reserveCurriculumPin, { curriculumVersionId: version.id, unitId: unitA.id });
  }

  // A second drive keeps both: neither the off-plan rule nor the same-objective rule judges a lesson filled ahead.
  await fill(fam);
  const again = new Map((await items(fam)).map((row) => [row.id, row]));
  for (const row of [...ahead, ...current]) assert.equal(again.get(row.id)!.state, "ready", row.id);

  // Offline sync today (the class is on unit A): unit B's lessons are not sent and stay ready.
  await h.db.execute(sql`
    UPDATE lesson_reserve_items
       SET quality_gate_result = quality_gate_result || '{"passed": true}'::jsonb,
           safety_gate_result = '{"passed": true}'::jsonb,
           grounding_receipt = coalesce(grounding_receipt, '{}'::jsonb) || '{"passed": true}'::jsonb
     WHERE learner_id = ${fam.learnerId}::uuid`);
  const res = await envelopes(fam);
  assert.equal(res.status, 200, res.raw);
  const offered = new Set(res.body.envelopes.map((e: any) => e.reserveItemId ?? e.id));
  assert.ok(ahead.every((row) => !offered.has(row.id)), "a lesson for the next unit is not sent before its day");
  assert.ok(current.some((row) => offered.has(row.id)), "today's lessons are sent");
  const afterSync = new Map((await items(fam)).map((row) => [row.id, row]));
  for (const row of ahead) assert.equal(afterSync.get(row.id)!.state, "ready", "withheld, not withdrawn");
});
