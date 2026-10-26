/**
 * IX03 journey (a) — THE TEACHER'S SYLLABUS CHOOSES THE CHILD'S LESSON, end
 * to end against the REAL services (contract §C.7 a; BX06 + B.12).
 *
 *   a grade-4 math class with a classroom calendar, its lead teacher and two
 *   children (math delivered at 4 and at 3) → the teacher uploads a syllabus
 *   and the REAL ai-svc parses it on the self-hosted path (the fake gateway
 *   answers 503 → heuristic) → published to the class, this week's coded
 *   objective (4.OA.A.3) maps as a proposal that does not steer → the
 *   teacher confirms it and it steers → the child at the class level gets a
 *   lesson BOUND to it, labelled "from the class" → the child below the class
 *   level gets a BRIDGE toward it with no grade gap in their copy → the
 *   teacher's taught-vs-labelled view says taught for one, building toward
 *   (with that child's own level, teacher-only) for the other.
 *
 * Every arrow is real HTTP to a real service; the sidecar only seeds the rows
 * that have no public creation API and reads persisted provenance back. The
 * child-visible copy rule is asserted on the wire: the child never sees
 * grade-gap language or "the AI", and a class claim appears only when the
 * server's objectiveBinding says bound/bridge with classClaimAllowed.
 *
 * Run:  pnpm e2e:ix03   (from the repo root)
 */
import { test, expect } from "@playwright/test";
import {
  AIVO_MODEL_IDS,
  GRADE_GAP_PATTERN,
  comparableKeyPaths,
  confirmMapping,
  http,
  isoDay,
  ix03Stack,
  prepareLesson,
  publishClassroomCalendar,
  publishVersionToClassroom,
  runTag,
  seedClassroom,
  seedDistrict,
  seedServableLearner,
  seedTeacher,
  uploadClassSyllabus,
  walkLessonToCompletion,
  type Ix03Stack,
  type SeededDistrict,
  type SeededLearner,
  type SeededUser,
} from "../utils/ix03-stack/client";
import { FIXTURE_CURRICULUM_VERSION_MAPPINGS, FIXTURE_TEACHER_OBJECTIVE_COVERAGE, FIXTURE_CLASS_OBJECTIVE_COVERAGE } from "../../packages/ui-state-contracts/src/payloads";

const STACK_ENABLED = process.env.E2E_IX03_STACK === "1";

/**
 * This week's coded objective. Chosen because the math graph has a grade-4
 * skill for it whose prerequisite sits at grade 3 (ccss-math.4.OA.A.3 ←
 * ccss-math.3.OA.A.1): the sequencer walks [delivery .. enrolled grade], so a
 * child delivered at 4 takes the objective itself (the grade-3 prerequisite is
 * below their window — assumed), while a child delivered at 3 still has that
 * prerequisite in-window and unmastered — a bridge toward it. No authored
 * nova template sits on that path, so both lessons are generated for the
 * walked skill (see the served-role check below).
 */
const OBJECTIVE_CODE = "4.OA.A.3";
const OBJECTIVE_SKILL_ID = "ccss-math.4.OA.A.3";
/** The math tutor (lesson-shell tutor key). */
const MATH_TUTOR = "nova";

const SYLLABUS = [
  "Grade 4 Mathematics — Term 1",
  "",
  "Unit 1: Multi-Step Word Problems (6 weeks). Objectives: Solve multistep word problems with whole numbers using the four operations. 4.OA.A.3",
  "Unit 2: Fractions With Like Denominators (4 weeks). Objectives: Add and subtract fractions that have the same denominator. 4.NF.B.3",
  "",
].join("\n");

/** Words a child's copy never carries (copy rule). */
const AI_NAMING = /\bthe AI\b|\bartificial intelligence\b/i;
/** A claim that the lesson comes from the child's class. */
const CLASS_CLAIM = /from your class|your class|class goal|class topic/i;
/** Level fields that never reach a learner payload (copy rule, contract §0.2). */
const LEVEL_KEYS = ["previewBand", "deliveryLevel", "enrolledGrade", "capped", "basis"];

let stack: Ix03Stack;

interface World {
  district: SeededDistrict;
  teacher: SeededUser;
  classroomId: string;
  atLevel: SeededLearner; // math delivered at 4 (the class level)
  below: SeededLearner; // math delivered at 3
  versionId: string;
  objectiveId: string;
  atLevelSessionId: string;
  belowSessionId: string;
}
const w = {} as World;

function objectivesOf(mappings: any): any[] {
  return (mappings.units as any[]).flatMap((u) => u.objectives as any[]);
}

function codedObjective(mappings: any): any {
  const hit = objectivesOf(mappings).find((o) => (o.standards as any[]).some((s) => s.code === OBJECTIVE_CODE));
  expect(hit, `the ${OBJECTIVE_CODE} objective in ${JSON.stringify(mappings).slice(0, 800)}`).toBeTruthy();
  return hit;
}

/** The child-visible copy rule over one prepare READY body. */
function assertChildCopy(body: any): void {
  const copy = JSON.stringify({ lessonGoal: body.lessonGoal ?? null, whyLesson: body.whyLesson ?? null });
  expect(copy, "grade-gap language in the child's copy").not.toMatch(GRADE_GAP_PATTERN);
  expect(copy, "the child never sees 'the AI'").not.toMatch(AI_NAMING);
  const binding = body.objectiveBinding;
  const claimAllowed = !!binding && (binding.state === "bound" || binding.state === "bridge") && binding.classClaimAllowed === true;
  if (!claimAllowed) expect(copy, "a class claim the server did not make").not.toMatch(CLASS_CLAIM);
  // The learner payload carries the binding verdict only — never its ids/levels.
  expect(Object.keys(binding ?? {}).sort()).toEqual(["classClaimAllowed", "state"]);
  const keys = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        keys.add(k);
        walk(x);
      }
    }
  };
  walk({ lessonGoal: body.lessonGoal, whyLesson: body.whyLesson, objectiveBinding: body.objectiveBinding, curriculum: body.curriculum });
  for (const k of LEVEL_KEYS) expect(keys.has(k), `level field ${k} on the learner payload`).toBe(false);
}

async function persistedProvenance(sessionId: string): Promise<any> {
  const [row] = await stack.sql<{ curriculum_provenance: any; delivery_level: string | null; status: string; served_role: string | null }>(
    `SELECT curriculum_provenance, delivery_level, status, session_data->'lessonShell'->>'servedRole' AS served_role
       FROM lesson_sessions WHERE id = $1`,
    [sessionId],
  );
  expect(row, `lesson_sessions row ${sessionId}`).toBeTruthy();
  return row;
}

/**
 * Taught vs labelled: the persisted binding (what the teacher's coverage
 * counts) must agree with the lesson actually SERVED — a bound verdict over a
 * lesson that teaches the prerequisite would count a warm-up as "taught".
 */
function expectServedMatchesBinding(row: any, state: "bound" | "bridge"): void {
  expect(row.served_role, "served lesson role").toBe(state === "bound" ? "target" : "bridge");
}

test.describe("IX03 (a) the teacher's syllabus chooses the lesson — real services", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!STACK_ENABLED, "real-service IX03 journey — run via `pnpm e2e:ix03` (playwright.ix03.config.ts)");

  test.beforeAll(() => {
    stack = ix03Stack();
  });

  // ── 1 ──────────────────────────────────────────────────────────────────
  test("a class with a calendar, a teacher and two children", async () => {
    w.district = await seedDistrict(stack, { name: runTag("ix03-a") });
    const { tenantId, schoolId } = w.district;
    w.teacher = await seedTeacher(stack, { tenantId, schoolId, name: runTag("ix03-a-teacher") });
    w.classroomId = await seedClassroom(stack, { tenantId, schoolId, teacherId: w.teacher.id, gradeLevel: "4", subject: "math", name: "Grade 4 Math (IX03 a)" });
    w.atLevel = await seedServableLearner(stack, { tenantId, schoolId, classroomId: w.classroomId, gradeLevel: "4", deliveryLevels: { math: "4" }, name: "Ana" });
    w.below = await seedServableLearner(stack, { tenantId, schoolId, classroomId: w.classroomId, gradeLevel: "4", deliveryLevels: { math: "3" }, name: "Ben" });

    // The school's term for this classroom, hand-entered (brain PUT → source manual).
    const cal = await publishClassroomCalendar(stack, {
      tenantId,
      classroomId: w.classroomId,
      name: "Grade 4 Math — 2026-27",
      terms: [{ term_number: 1, title: "Term 1", start_date: isoDay(-21), end_date: isoDay(80) }],
    });
    expect(cal.json.calendarId ?? cal.json.calendar?.id, JSON.stringify(cal.json).slice(0, 400)).toBeTruthy();
    const got = await http("GET", `${stack.brainUrl}/api/brain/pacing/calendars/CLASSROOM/${w.classroomId}`, { serviceToken: stack.internalToken });
    expect(got.status, JSON.stringify(got.json).slice(0, 400)).toBe(200);
    const calendar = got.json.calendar ?? got.json;
    expect(calendar.source ?? "manual").toBe("manual");
    expect((calendar.terms as any[]).length).toBe(1);

    const enrolled = await stack.sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM classroom_enrollments WHERE classroom_id = $1 AND removed_at IS NULL`,
      [w.classroomId],
    );
    expect(enrolled[0].n).toBe(2);
  });

  // ── 2 ──────────────────────────────────────────────────────────────────
  test("the teacher uploads a syllabus and it is parsed on the self-hosted path", async () => {
    await stack.gateway.reset();
    const uploaded = await uploadClassSyllabus(stack, {
      teacherToken: w.teacher.token,
      text: SYLLABUS,
      subject: "math",
      gradeLevel: "4",
      title: "Grade 4 Math — Term 1",
    });
    w.versionId = uploaded.versionId;
    expect(uploaded.version.version.status).toBe("NEEDS_REVIEW");
    // The self-hosted plane had no deployment (503) → the typed heuristic path,
    // recorded on the version — never a hosted model.
    expect(uploaded.version.parseMode).toBe("heuristic");
    expect(uploaded.version.llmSkippedReason).toBe("self_hosted_unavailable");
    const objectives = (uploaded.version.units as any[]).flatMap((u) => u.objectives as any[]);
    expect(objectives.some((o) => (o.standards as any[]).some((s) => s.code === OBJECTIVE_CODE))).toBe(true);

    const calls = await stack.gateway.calls();
    expect(calls.length, "the real ai-svc asked the self-hosted plane first").toBeGreaterThan(0);
    for (const c of calls) expect(AIVO_MODEL_IDS as readonly string[]).toContain(c.modelId);
    expect(calls.filter((c) => c.kind === "violation")).toEqual([]);
    expect(calls.every((c) => c.kind === "unavailable"), JSON.stringify(calls)).toBe(true);
  });

  // ── 3 ──────────────────────────────────────────────────────────────────
  test("published to the class, this week's objective maps as a proposal that does not steer yet", async () => {
    const { publish, mappings } = await publishVersionToClassroom(stack, {
      teacherToken: w.teacher.token,
      versionId: w.versionId,
      classroomId: w.classroomId,
    });
    expect(publish.published).toBe(true);
    expect(publish.pacing?.state, JSON.stringify(publish.pacing)).not.toBe("degraded");
    expect(mappings.status).toBe("PUBLISHED");
    expect(mappings.parseMode).toBe("heuristic");

    const coded = codedObjective(mappings);
    w.objectiveId = coded.id;
    // A code typed in the syllabus is a PROPOSAL (unverified — no catalogue in
    // the lane): it is on the review list and does not steer lessons.
    expect(coded.mappingStatus).toBe("proposed");
    expect(coded.mappingSource).toBe("standard");
    expect(coded.steering).toBe(false);
    expect(coded.needsReview).toBe(true);
    expect((coded.skillRefs as any[]).map((r) => r.skillId)).toEqual([OBJECTIVE_SKILL_ID]);
    expect(mappings.reviewList).toContain(coded.id);
    expect(mappings.policy.proposedMappingsSteer).toBe(false);

    // This week's unit is the coded objective's unit: brain-svc paced it over the classroom calendar.
    const unit = (mappings.units as any[]).find((u) => (u.objectives as any[]).some((o) => o.id === coded.id));
    expect(unit.pacingStart, JSON.stringify(unit)).toBeTruthy();
    expect(unit.pacingStart <= isoDay(0) && isoDay(0) <= unit.pacingEnd, `${unit.pacingStart}..${unit.pacingEnd}`).toBe(true);

    // Frozen contract B.7: the live payload's key set == the fixture's.
    const shape = comparableKeyPaths(mappings, FIXTURE_CURRICULUM_VERSION_MAPPINGS);
    expect(shape.live).toEqual(shape.fixture);
  });

  // ── 4 ──────────────────────────────────────────────────────────────────
  test("the teacher confirms the mapping and it now steers", async () => {
    const decided = await confirmMapping(stack, w.teacher.token, w.versionId, w.objectiveId);
    expect(decided.status, JSON.stringify(decided.json).slice(0, 600)).toBe(200);
    const coded = codedObjective(decided.json);
    expect(coded.id).toBe(w.objectiveId);
    expect(coded.mappingStatus).toBe("confirmed");
    expect(coded.steering).toBe(true);
    expect(coded.needsReview).toBe(false);
    expect(decided.json.reviewList).not.toContain(w.objectiveId);
    expect(typeof decided.json.weeklyPlansUpdated).not.toBe("undefined");
    const [row] = await stack.sql<{ mapping_status: string; mapped_by: string }>(
      `SELECT mapping_status, mapped_by FROM curriculum_unit_objectives WHERE id = $1`,
      [w.objectiveId],
    );
    expect(row).toEqual({ mapping_status: "confirmed", mapped_by: w.teacher.id });
  });

  // ── 5 ──────────────────────────────────────────────────────────────────
  test("a child at the class level gets a lesson bound to this week's objective, from the class", async () => {
    const res = await prepareLesson(stack, { token: w.atLevel.learnerToken, learnerId: w.atLevel.learnerId, tutorSlug: MATH_TUTOR });
    expect(res.status, JSON.stringify(res.json).slice(0, 800)).toBe(200);
    expect(res.json.status, JSON.stringify(res.json).slice(0, 800)).toBe("ready");
    w.atLevelSessionId = res.json.sessionId;
    expect(res.json.objectiveBinding).toEqual({ state: "bound", classClaimAllowed: true });
    expect(res.json.lessonGoal?.role).toBe("target");
    expect(res.json.lessonGoal?.kind).toBe("objective");
    assertChildCopy(res.json);

    const row = await persistedProvenance(w.atLevelSessionId);
    const binding = row.curriculum_provenance?.objectiveBinding;
    expect(binding?.state).toBe("bound");
    expect(binding?.objectiveId).toBe(w.objectiveId);
    expect(binding?.walkedSkillId).toBe(OBJECTIVE_SKILL_ID);
    expectServedMatchesBinding(row, "bound");
  });

  // ── 6 ──────────────────────────────────────────────────────────────────
  test("a child below the class level gets a bridge toward it, with no grade gap in their copy", async () => {
    const res = await prepareLesson(stack, { token: w.below.learnerToken, learnerId: w.below.learnerId, tutorSlug: MATH_TUTOR });
    expect(res.status, JSON.stringify(res.json).slice(0, 800)).toBe(200);
    expect(res.json.status, JSON.stringify(res.json).slice(0, 800)).toBe("ready");
    w.belowSessionId = res.json.sessionId;
    expect(res.json.objectiveBinding).toEqual({ state: "bridge", classClaimAllowed: true });
    expect(res.json.lessonGoal?.role).toBe("bridge");
    expect(res.json.lessonGoal?.warmUp, "a bridge always shows its warm-up trace").toBeTruthy();
    assertChildCopy(res.json);

    const row = await persistedProvenance(w.belowSessionId);
    const binding = row.curriculum_provenance?.objectiveBinding;
    expect(binding?.state).toBe("bridge");
    expect(binding?.objectiveId).toBe(w.objectiveId);
    expect(binding?.destinationSkillId).toBe(OBJECTIVE_SKILL_ID);
    expectServedMatchesBinding(row, "bridge");
  });

  // ── 7 ──────────────────────────────────────────────────────────────────
  test("the teacher sees taught for one child and building toward, with that child's level, for the other", async () => {
    await walkLessonToCompletion(stack, w.atLevelSessionId, w.atLevel.learnerToken);
    await walkLessonToCompletion(stack, w.belowSessionId, w.below.learnerToken);

    const base = `${stack.learningUrl}/api/learning/teacher/classes/${w.classroomId}/objective-coverage?subject=math`;
    const withRows = await http("GET", `${base}&include=students`, { token: w.teacher.token });
    expect(withRows.status, JSON.stringify(withRows.json).slice(0, 800)).toBe(200);
    const body = withRows.json;
    expect(body.objectiveSource).toBe("syllabus_unit");
    expect(body.reason).toBeNull();
    const objective = (body.objectives as any[]).find((o) => o.objectiveId === w.objectiveId);
    expect(objective, JSON.stringify(body.objectives)).toBeTruthy();
    expect(objective.mappingStatus).toBe("confirmed");
    expect(objective.steering).toBe(true);
    expect(objective.counts).toEqual({ taught: 1, building_toward: 1, practice_only: 0, not_started: 0 });
    expect(body.studentRowsVisible).toBe(true);
    const cellOf = (learnerId: string) => {
      const row = (body.students as any[]).find((s) => s.learnerId === learnerId);
      expect(row, `student row ${learnerId}`).toBeTruthy();
      return (row.cells as any[]).find((c) => c.objectiveKey === objective.objectiveKey);
    };
    const taught = cellOf(w.atLevel.learnerId);
    expect(taught.state).toBe("taught");
    expect(taught.deliveryBand).toBeNull();
    const bridge = cellOf(w.below.learnerId);
    expect(bridge.state).toBe("building_toward");
    // Soft so the rest of the view is still proven when only the band is
    // missing — the test still fails (the band is the teacher's whole reason
    // to see the row).
    expect.soft(bridge.deliveryBand, "the bridge cell carries the child's own delivery band").toBe("3");
    const shape = comparableKeyPaths(body, FIXTURE_TEACHER_OBJECTIVE_COVERAGE);
    expect(shape.live).toEqual(shape.fixture);

    // The class view: counts only, never a row (a projector cannot show a child's level).
    const classView = await http("GET", base, { token: w.teacher.token });
    expect(classView.status).toBe(200);
    expect(classView.json.studentRowsVisible).toBe(false);
    expect(classView.json.students).toBeNull();
    expect(JSON.stringify(classView.json)).not.toContain("deliveryBand");
    const classShape = comparableKeyPaths(classView.json, FIXTURE_CLASS_OBJECTIVE_COVERAGE);
    expect(classShape.live).toEqual(classShape.fixture);

    // Per-student rows only to a teacher with a live relationship to THIS class.
    const other = await seedTeacher(stack, { tenantId: w.district.tenantId, schoolId: w.district.schoolId, name: runTag("ix03-a-other") });
    const denied = await http("GET", `${base}&include=students`, { token: other.token });
    expect(denied.status, JSON.stringify(denied.json)).toBe(403);
    expect(denied.json?.error?.code).toBe("not_class_teacher");
    expect(JSON.stringify(denied.json)).not.toContain(w.below.learnerId);
  });
});
