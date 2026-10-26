/**
 * IX03 journey (b) — A CALENDAR BREAK PREVIEWS NEXT TERM AT THE CHILD'S
 * LEVEL, AND THE FIRST SCHOOL DAY RETURNS TO THE CLASS, end to end against
 * the REAL services (contract §C.7 b; item 2 + BX08 + B.9).
 *
 *   a grade-5 math class whose teacher has published next term's syllabus
 *   (one term-2 unit, its coded objective confirmed to a grade-5 skill) and
 *   one child enrolled in grade 5 whose math is delivered at 3 → the
 *   district turns on classroom sync + LMS calendars for ITSELF (override
 *   rows; the fleet flags stay "false") → "Sync now" imports the Canvas
 *   grading periods and the all-day "Winter Break" events into the
 *   classroom's calendar, which lays the child's pacing plan → on the break
 *   day the child's lesson previews next term ONE STEP AHEAD OF THEIR OWN
 *   LEVEL (delivery 3 + 1 = band 4, not enrolled 5 + 1) from the teacher's
 *   syllabus, and the child's copy carries no level and no class claim the
 *   server did not make → the district's calendar moves on, the next sync
 *   imports it, and on the first school day the lesson is aligned to the
 *   class objective again → an unchanged calendar is not re-published and a
 *   hand-entered classroom calendar is never overwritten.
 *
 * "Today" is the LEARNER's day: the Canvas course (and so the imported
 * calendar) runs on LEARNER_TZ, brain-svc reads the date in the calendar's
 * zone, and every date below is computed in that zone — never UTC. The
 * zone sits 10 hours behind UTC so a UTC day anywhere in the chain shows.
 *
 * Every arrow is real HTTP to a real service; the sidecar only seeds rows
 * with no public creation API, flips the per-tenant override (the stored
 * effect of the operator's flag PATCH) and reads persisted provenance back.
 *
 * Run:  pnpm e2e:ix03   (from the repo root)
 */
import { test, expect } from "@playwright/test";
import {
  GRADE_GAP_PATTERN,
  confirmMapping,
  enableTenantFlags,
  http,
  ix03Stack,
  prepareLesson,
  publishClassSyllabus,
  publishClassroomCalendar,
  runClassroomSync,
  runTag,
  seedCanvasConnection,
  seedClassroom,
  seedDistrict,
  seedServableLearner,
  seedTeacher,
  type Ix03Stack,
  type SeededDistrict,
  type SeededLearner,
  type SeededUser,
  type StubCanvasConfig,
} from "../utils/ix03-stack/client";
import {
  BREAK_LEVEL_FIELDS,
  BREAK_PREVIEW_GOAL_PREFIX,
  FIXTURE_BREAK_TARGET_PROVENANCE_ADULT,
  FIXTURE_LESSON_BREAK_PROVENANCE,
} from "../../packages/ui-state-contracts/src/payloads";

const STACK_ENABLED = process.env.E2E_IX03_STACK === "1";

/** The learner's (= the Canvas course's) timezone: every day boundary below. */
const LEARNER_TZ = "Pacific/Honolulu";

/**
 * Next term's coded objective. The graph's grade-5 skill for it has a
 * grade-4 prerequisite (ccss-math.5.NBT.B.5 ← ccss-math.4.NBT.B.4), and no
 * hand-written nova lesson sits on that path, so every lesson is generated
 * for the walked skill and its grade band is the walk's.
 */
const OBJECTIVE_CODE = "5.NBT.B.5";
const OBJECTIVE_SKILL_ID = "ccss-math.5.NBT.B.5";
const OBJECTIVE_TEXT = "Multiply multi-digit whole numbers using the standard algorithm.";
/** The objective skill's grade-4 prerequisite: the preview band's step toward it. */
const BRIDGE_SKILL_ID = "ccss-math.4.NBT.B.4";
const UNIT_TITLE = "Multi-Digit Multiplication";
const MATH_TUTOR = "nova";

const SYLLABUS = [
  "Grade 5 Mathematics — Term 2",
  "",
  `Unit 1: ${UNIT_TITLE} (6 weeks). Objectives: ${OBJECTIVE_TEXT} ${OBJECTIVE_CODE}`,
  "",
].join("\n");

/** Words a child's copy never carries (copy rule). */
const AI_NAMING = /\bthe AI\b|\bartificial intelligence\b/i;
/** A claim that the lesson comes from the child's class. */
const CLASS_CLAIM = /from your class|your class|class goal|class topic/i;
/** The grade fields learnerSessionProvenance drops on every break day. */
const BREAK_GRADE_FIELDS = ["gradeLevel", "upcomingGradeLevel", "planGradeLevel"];

// ── learner-local calendar arithmetic (tiny, pure) ─────────────────────────

/** The calendar day in `tz` right now, YYYY-MM-DD. */
function dayIn(tz: string, at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}
function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
/** 0 = Monday … 6 = Sunday (brain-svc's date.weekday()). */
function weekdayOf(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}
function firstWeekdayOnOrAfter(day: string): string {
  let d = day;
  while (weekdayOf(d) >= 5) d = addDays(d, 1);
  return d;
}

let stack: Ix03Stack;

interface World {
  run: string;
  /** The learner-local day the calendar was seeded around. */
  today: string;
  district: SeededDistrict;
  teacher: SeededUser;
  classroomId: string;
  child: SeededLearner;
  versionId: string;
  objectiveId: string;
  course: { id: number; name: string; courseCode: string };
  connectionId: string;
  lmsCalendarId: string;
  breakId: string;
  /** The first school day after the break (brain's first_school_day_after). */
  firstSchoolDay: string;
  breakSessionId: string;
  /** The break-day prepare READY body (what the child's client rendered). */
  breakPrepare: any;
}
const w = {} as World;

/**
 * The Canvas course calendar, `shift` days from the seeded layout: Term 1
 * [today-60, today-3], Term 2 [today+4, today+90], one all-day "Winter
 * Break" event per day today-2..today+3 (Canvas stores one row per day; the
 * adapter merges them into one span), plus an all-day school event the
 * closure classifier must skip and a timed class session the adapter drops.
 */
function canvasCalendar(shift: number): StubCanvasConfig {
  const at = (n: number) => addDays(w.today, n + shift);
  return {
    timeZone: LEARNER_TZ,
    enrollmentTerm: null,
    gradingPeriods: [
      { id: 7101, title: "Term 1", startDate: at(-60), endDate: at(-3) },
      { id: 7102, title: "Term 2", startDate: at(4), endDate: at(90) },
    ],
    events: [
      ...[-2, -1, 0, 1, 2, 3].map((n) => ({ id: 7200 + n + 2, title: "Winter Break", date: at(n) })),
      { id: 7300, title: "Picture Day", date: at(-20) },
      { id: 7301, title: "Math block", date: at(-10), allDay: false },
    ],
  };
}

async function brainCalendar(classroomId: string): Promise<any> {
  const got = await http("GET", `${stack.brainUrl}/api/brain/pacing/calendars/CLASSROOM/${classroomId}`, { serviceToken: stack.internalToken });
  expect(got.status, JSON.stringify(got.json).slice(0, 400)).toBe(200);
  return got.json.calendar;
}

async function classroomCalendarRows(classroomId: string): Promise<Array<{ id: string; source: string }>> {
  return stack.sql<{ id: string; source: string }>(
    `SELECT id, source FROM school_calendars WHERE scope_type = 'CLASSROOM' AND scope_id = $1 ORDER BY created_at DESC`,
    [classroomId],
  );
}

async function calendarCursor(): Promise<any> {
  const [row] = await stack.sql<{ cursor: any; status: string }>(
    `SELECT cursor, status FROM integration_sync_cursors WHERE connection_id = $1 AND resource_type = 'CALENDAR' AND course_key = $2`,
    [w.connectionId, String(w.course.id)],
  );
  expect(row, "the course's CALENDAR cursor row").toBeTruthy();
  return row;
}

async function persisted(sessionId: string): Promise<any> {
  const [row] = await stack.sql<any>(
    `SELECT s.curriculum_provenance, s.delivery_mode, s.curriculum_source,
            s.session_data->'lessonShell'->>'servedRole' AS served_role,
            d.grade_target, d.delivery_level, d.selected_skill_id
       FROM lesson_sessions s
       LEFT JOIN adaptive_next_action_decisions d ON d.lesson_session_id = s.id
      WHERE s.id = $1
      ORDER BY d.created_at DESC NULLS LAST
      LIMIT 1`,
    [sessionId],
  );
  expect(row, `lesson_sessions row ${sessionId}`).toBeTruthy();
  return row;
}

/**
 * The grade band (and delivery level) of the lesson actually served: an
 * authored template's own `gradeBand`, else the generated cell's id
 * (`gen-<tutor>-<skill>-g<gradeTarget>-d<deliveryLevel>`,
 * lesson-script-generator.ts templateId) — a generated lesson stores no band.
 */
function servedBand(shell: any): { band: string | null; delivery: string | null } {
  const cell = /-g([^-]+)-d([^-]+)$/.exec(String(shell?.templateId ?? ""));
  return {
    band: shell?.lessonGradeBand ?? (String(shell?.templateId ?? "").startsWith("gen-") && cell ? cell[1]! : null),
    delivery: cell ? cell[2]! : null,
  };
}

/** Every key anywhere inside a JSON value. */
function keysIn(value: unknown): Set<string> {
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
  walk(value);
  return keys;
}

function classClaimAllowed(binding: any): boolean {
  return !!binding && (binding.state === "bound" || binding.state === "bridge") && binding.classClaimAllowed === true;
}

/**
 * The copy rule over what a child's client renders: no grade-gap words, no
 * "the AI", no level field, and a class claim (goal line or "Why this
 * lesson" card) only when the server's binding says it may make one.
 */
function assertChildCopy(where: string, copy: { lessonGoal?: unknown; whyLesson?: unknown; objectiveBinding?: any; rest?: unknown }): void {
  const text = JSON.stringify({ lessonGoal: copy.lessonGoal ?? null, whyLesson: copy.whyLesson ?? null });
  expect(text, `${where}: grade-gap language in the child's copy`).not.toMatch(GRADE_GAP_PATTERN);
  expect(text, `${where}: the child never sees 'the AI'`).not.toMatch(AI_NAMING);
  if (!classClaimAllowed(copy.objectiveBinding)) expect(text, `${where}: a class claim the server did not make`).not.toMatch(CLASS_CLAIM);
  const keys = keysIn({ lessonGoal: copy.lessonGoal, whyLesson: copy.whyLesson, objectiveBinding: copy.objectiveBinding, rest: copy.rest });
  for (const k of BREAK_LEVEL_FIELDS) expect(keys.has(k), `${where}: level field ${k} reached the child`).toBe(false);
  if (copy.objectiveBinding) expect(Object.keys(copy.objectiveBinding).sort(), `${where}: learner binding shape`).toEqual(["classClaimAllowed", "state"]);
}

/** The learner-copy break blocks (B.9 FIXTURE_LESSON_BREAK_PROVENANCE) on one read. */
function assertLearnerBreakProvenance(where: string, prov: any): void {
  expect(prov, `${where}: curriculumProvenance`).toBeTruthy();
  expect(Object.keys(prov.breakTarget ?? {}).sort(), `${where}: learner breakTarget keys`).toEqual(
    Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakTarget).sort(),
  );
  expect(prov.breakTarget).toEqual({ mode: "holiday_prep", nextTermSource: "teacher_syllabus", breakId: w.breakId, firstSchoolDay: w.firstSchoolDay });
  if (prov.breakPreview !== undefined && prov.breakPreview !== null) {
    expect(Object.keys(prov.breakPreview).sort(), `${where}: learner breakPreview keys`).toEqual(
      Object.keys(FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview!).sort(),
    );
  }
  const keys = keysIn(prov);
  for (const k of [...BREAK_LEVEL_FIELDS, ...BREAK_GRADE_FIELDS]) expect(keys.has(k), `${where}: ${k} in the learner provenance`).toBe(false);
  if (prov.objectiveBinding) expect(Object.keys(prov.objectiveBinding).sort()).toEqual(["classClaimAllowed", "state"]);
}

/** The "Why this lesson" card names a class goal only when the binding allows it — and then it is NEXT term's objective. */
function assertWhyLessonClaim(where: string, whyLesson: any, binding: any): void {
  const objectiveText = whyLesson?.goal?.objectiveText ?? null;
  if (!classClaimAllowed(binding)) {
    expect(objectiveText, `${where}: the card names a class goal the binding does not allow`).toBeNull();
  } else if (objectiveText !== null) {
    expect(objectiveText, `${where}: the card's class goal is next term's objective`).toBe(OBJECTIVE_TEXT);
  }
}

/** Card contexts whose heading reads "Your class is working on" (apps/web messages en.json learner.whyLesson). */
const PRESENT_TENSE_CLASS_CONTEXTS = new Set<string | undefined>([undefined, "in_school"]);

/**
 * No class claim on a break day: the class is on break, and the server's
 * own claim is that the unit comes NEXT ("A head start on what's next").
 * A card that names next term's unit under "Your class is working on", or a
 * learner provenance whose `unit` feeds the legacy chip's "Your class is
 * working on {unit}" line, says something the server never said.
 */
function assertNoClassGoalOnBreakDay(where: string, whyLesson: any, prov: any): void {
  if (whyLesson && PRESENT_TENSE_CLASS_CONTEXTS.has(whyLesson.contextKind)) {
    expect(
      { unitTitle: whyLesson.goal?.unitTitle ?? null, objectiveText: whyLesson.goal?.objectiveText ?? null },
      `${where}: on a break day the card names next term's unit under "Your class is working on" — a class claim the server did not make`,
    ).toEqual({ unitTitle: null, objectiveText: null });
  }
  if (prov) {
    expect(
      { unit: prov.unit ?? null, objectiveText: prov.objectiveText ?? null },
      `${where}: on a break day the learner provenance names next term's unit (the legacy chip renders "Your class is working on {unit}")`,
    ).toEqual({ unit: null, objectiveText: null });
  }
}

/** Fail with the cause instead of a confusing mismatch if the learner's day rolls over mid-lane. */
function expectSameLearnerDay(): void {
  expect(dayIn(LEARNER_TZ), `the learner's day (${LEARNER_TZ}) rolled over during the lane — re-run`).toBe(w.today);
}

test.describe("IX03 (b) a calendar break previews next term at the child's level — real services", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!STACK_ENABLED, "real-service IX03 journey — run via `pnpm e2e:ix03` (playwright.ix03.config.ts)");

  test.beforeAll(() => {
    stack = ix03Stack();
  });

  // ── 1 ──────────────────────────────────────────────────────────────────
  test("the district turns on classroom sync and LMS calendars for itself only; Canvas terms and Winter Break import and lay the child's pacing plan", async () => {
    w.run = runTag("ix03-b");
    w.today = dayIn(LEARNER_TZ);
    w.district = await seedDistrict(stack, { name: w.run });
    const { tenantId, schoolId } = w.district;
    w.teacher = await seedTeacher(stack, { tenantId, schoolId, name: `${w.run}-teacher` });
    w.classroomId = await seedClassroom(stack, { tenantId, schoolId, teacherId: w.teacher.id, gradeLevel: "5", subject: "math", name: "Grade 5 Math (IX03 b)" });
    // Enrolled in grade 5, math delivered at 3: the preview must follow the
    // child's level (3 + 1), not the enrolled grade (5 + 1).
    w.child = await seedServableLearner(stack, { tenantId, schoolId, classroomId: w.classroomId, gradeLevel: "5", deliveryLevels: { math: "3" }, name: "Cam" });

    // Next term's syllabus, published to the class before any calendar
    // exists (its unit has no dates yet). Effective from the school year's
    // start, in the learner's day — the units PUT pins the unit to term 2.
    const syllabus = await publishClassSyllabus(stack, {
      teacherToken: w.teacher.token,
      classroomId: w.classroomId,
      text: SYLLABUS,
      subject: "math",
      gradeLevel: "5",
      title: "Grade 5 Math — Term 2",
      units: [{ termNumber: 2, title: UNIT_TITLE, durationWeeks: 6, objectives: [{ text: OBJECTIVE_TEXT, standards: [OBJECTIVE_CODE] }] }],
      effectiveFrom: addDays(w.today, -60),
    });
    w.versionId = syllabus.versionId;
    expect(syllabus.publish.published).toBe(true);
    const coded = (syllabus.mappings.units as any[])
      .flatMap((u) => u.objectives as any[])
      .find((o) => (o.standards as any[]).some((s) => s.code === OBJECTIVE_CODE));
    expect(coded, JSON.stringify(syllabus.mappings).slice(0, 800)).toBeTruthy();
    expect((coded.skillRefs as any[]).map((r) => r.skillId)).toEqual([OBJECTIVE_SKILL_ID]);
    w.objectiveId = coded.id;
    const confirmed = await confirmMapping(stack, w.teacher.token, w.versionId, w.objectiveId);
    expect(confirmed.status, JSON.stringify(confirmed.json).slice(0, 600)).toBe(200);
    const after = (confirmed.json.units as any[]).flatMap((u) => u.objectives as any[]).find((o) => o.id === w.objectiveId);
    expect(after).toMatchObject({ mappingStatus: "confirmed", steering: true });

    // No calendar → no pacing plan yet: the import below is what lays it.
    const before = await stack.sql<{ n: number }>(`SELECT count(*)::int AS n FROM learner_pacing_plans WHERE learner_id = $1`, [w.child.learnerId]);
    expect(before[0].n).toBe(0);
    expect(await classroomCalendarRows(w.classroomId)).toEqual([]);

    // D-29: the district's OWN override rows (the fleet env flags stay
    // "false" in the lane, as in both base configmaps).
    await enableTenantFlags(stack, tenantId, { classroomSync: true, classroomSyncCalendars: true });
    w.course = { id: 8800 + Math.floor(Math.random() * 1000), name: "Grade 5 Math", courseCode: `MATH5-${w.run.slice(-4)}` };
    await stack.canvas.configure(canvasCalendar(0));
    const conn = await seedCanvasConnection(stack, { tenantId, admin: w.district.admin, classroomId: w.classroomId, course: w.course });
    w.connectionId = conn.connectionId;

    const sync = await runClassroomSync(stack, w.connectionId, w.district.admin.token);
    expect(sync.status, JSON.stringify(sync.json).slice(0, 800)).toBe(200);
    expect(sync.json.errors, JSON.stringify(sync.json.errors)).toEqual([]);
    expect(sync.json.counts.calendarsPublished, JSON.stringify(sync.json.counts)).toBe(1);

    // The course calendar was read from (stub) Canvas through the network seam.
    const reads = (await stack.canvas.requests()).map((r) => r.path);
    expect(reads.some((p) => p.startsWith(`/api/v1/courses/${w.course.id}/grading_periods`))).toBe(true);
    expect(reads.some((p) => p.startsWith("/api/v1/calendar_events") && p.includes(`course_${w.course.id}`))).toBe(true);

    // brain-svc: an LMS-sourced CLASSROOM calendar in the learner's zone —
    // two terms, the six event rows merged into ONE "Winter Break", the
    // school event skipped by the closure classifier, the timed one dropped.
    const calendar = await brainCalendar(w.classroomId);
    w.lmsCalendarId = calendar.id;
    expect(calendar.source).toBe("lms");
    expect(calendar.sourceRef).toMatchObject({ provider: "canvas_lms", externalCourseId: String(w.course.id), timezoneSource: "provider" });
    expect(calendar.timezone).toBe(LEARNER_TZ);
    expect(calendar.terms).toEqual([
      { termNumber: 1, title: "Term 1", startDate: addDays(w.today, -60), endDate: addDays(w.today, -3) },
      { termNumber: 2, title: "Term 2", startDate: addDays(w.today, 4), endDate: addDays(w.today, 90) },
    ]);
    expect(calendar.breaks).toHaveLength(1);
    expect(calendar.breaks[0]).toMatchObject({ name: "Winter Break", startDate: addDays(w.today, -2), endDate: addDays(w.today, 3) });
    const [brk] = await stack.sql<{ id: string }>(`SELECT id FROM school_calendar_breaks WHERE calendar_id = $1`, [w.lmsCalendarId]);
    w.breakId = brk.id;
    // brain's first_school_day_after: the break ends today+3, Term 2 opens
    // today+4; weekends are not school days.
    w.firstSchoolDay = firstWeekdayOnOrAfter(addDays(w.today, 4));

    // BX08's pacing refresh ran inside the publish (reason calendar_imported).
    const plans = await stack.sql<{ status: string; calendar_id: string | null; subject: string }>(
      `SELECT status, calendar_id, subject FROM learner_pacing_plans WHERE learner_id = $1 AND status = 'active'`,
      [w.child.learnerId],
    );
    expect(plans.length, "an active pacing plan laid by the calendar import").toBeGreaterThan(0);
    expect(plans.some((p) => p.calendar_id === w.lmsCalendarId), JSON.stringify(plans)).toBe(true);
    // …and the syllabus unit was laid onto Term 2 of the imported calendar.
    const [unit] = await stack.sql<{ pacing_start: string | null; term_number: number }>(
      `SELECT to_char(pacing_start, 'YYYY-MM-DD') AS pacing_start, term_number FROM curriculum_version_units WHERE version_id = $1`,
      [w.versionId],
    );
    expect(unit).toEqual({ pacing_start: w.firstSchoolDay, term_number: 2 });

    // Readiness row 4 (per mapped classroom): the classroom has term dates.
    const readiness = await http("GET", `${stack.integrationUrl}/api/classroom-sync/connections/${w.connectionId}/readiness`, { token: w.district.admin.token });
    expect(readiness.status, JSON.stringify(readiness.json).slice(0, 600)).toBe(200);
    const row = (readiness.json.rows as any[]).find((r) => r.key === "calendar");
    expect(row, JSON.stringify(readiness.json.rows)).toMatchObject({ key: "calendar", actionTab: "calendar", state: "READY" });
    expect(row.detail).toContain("1 LMS-imported");

    // Another district (no override row) is refused on the same route: the
    // fleet flag really is off — only the override opened it for this one.
    const other = await seedDistrict(stack, { name: `${w.run}-other` });
    const refused = await runClassroomSync(stack, w.connectionId, other.admin.token);
    expect(refused.status, JSON.stringify(refused.json)).toBe(409);
    expect(refused.json).toMatchObject({ error: "feature_disabled", feature: "classroomSync" });
  });

  // ── 2 ──────────────────────────────────────────────────────────────────
  test("on the break day the lesson previews next term one step ahead of the child's level", async () => {
    expectSameLearnerDay();
    // The resolver's own read (service view): the learner's day, in the
    // calendar's zone, is a break day previewing the teacher's next unit.
    const ctx = await http("GET", `${stack.brainUrl}/api/brain/${w.child.learnerId}/curriculum-context?subject=math`, { serviceToken: stack.internalToken });
    expect(ctx.status, JSON.stringify(ctx.json).slice(0, 600)).toBe(200);
    expect(ctx.json.timezone).toBe(LEARNER_TZ);
    expect(ctx.json.provenance?.effectiveDate, "brain reads the learner's day, not the server's").toBe(w.today);
    expect(ctx.json.deliveryMode).toBe("holiday_prep");
    expect(ctx.json.breakTarget).toMatchObject({
      mode: "holiday_prep",
      breakId: w.breakId,
      breakStart: addDays(w.today, -2),
      breakEnd: addDays(w.today, 3),
      firstSchoolDay: w.firstSchoolDay,
      previewBand: "4",
      nextTermSource: "teacher_syllabus",
      curriculumVersionId: w.versionId,
      unitTitle: UNIT_TITLE,
    });

    const res = await prepareLesson(stack, { token: w.child.learnerToken, learnerId: w.child.learnerId, tutorSlug: MATH_TUTOR });
    expect(res.status, JSON.stringify(res.json).slice(0, 800)).toBe(200);
    expect(res.json.status, JSON.stringify(res.json).slice(0, 800)).toBe("ready");
    w.breakSessionId = res.json.sessionId;
    w.breakPrepare = res.json;
    expect(res.json.curriculum.deliveryMode).toBe("holiday_prep");
    // The goal line is the preview of the teacher's NEXT objective.
    expect(String(res.json.lessonGoal?.goal ?? "").startsWith(BREAK_PREVIEW_GOAL_PREFIX), JSON.stringify(res.json.lessonGoal)).toBe(true);
    expect(res.json.lessonGoal.goal).toBe(`${BREAK_PREVIEW_GOAL_PREFIX}${OBJECTIVE_TEXT}`);

    // The adult record: preview band = delivery 3 + 1 (not enrolled 5 + 1),
    // from the teacher's syllabus; key set == the frozen B.9 adult fixture.
    const row = await persisted(w.breakSessionId);
    expect(row.delivery_mode).toBe("holiday_prep");
    const bt = row.curriculum_provenance?.breakTarget;
    expect(Object.keys(bt ?? {}).sort()).toEqual(Object.keys(FIXTURE_BREAK_TARGET_PROVENANCE_ADULT).sort());
    expect(bt).toEqual({
      mode: "holiday_prep",
      previewBand: "4",
      deliveryLevel: "3",
      enrolledGrade: "5",
      capped: false,
      basis: "delivery_level",
      nextTermSource: "teacher_syllabus",
      breakId: w.breakId,
      firstSchoolDay: w.firstSchoolDay,
    });
    // The planner ran the preview band as the window, at the child's own
    // access level: grade target 4, delivery 3.
    expect(row.grade_target).toBe("4");
    expect(row.delivery_level).toBe("3");
    // A lesson on the teacher's next objective's path, not a current unit.
    const binding = row.curriculum_provenance?.objectiveBinding;
    expect(binding?.objectiveId).toBe(w.objectiveId);
    expect([binding?.walkedSkillId, binding?.destinationSkillId]).toContain(OBJECTIVE_SKILL_ID);

    // The lesson actually served sits at the preview band: the graph's
    // grade-4 step on the objective's path, generated at band 4 for the
    // child's delivery 3, served in the role the binding claims.
    const shell = await stack.sidecarPost("/lesson-shell-state", { sessionId: w.breakSessionId });
    expect(servedBand(shell), JSON.stringify(shell)).toEqual({ band: "4", delivery: "3" });
    expect(shell.skillCode, JSON.stringify(shell)).toBe(BRIDGE_SKILL_ID);
    expect(shell.servedRole).toBe(binding?.state === "bound" ? "target" : "bridge");
  });

  // ── 3 ──────────────────────────────────────────────────────────────────
  test("the child's copy carries no level gap and no class claim the server did not make", async () => {
    const prepared = await persisted(w.breakSessionId);
    const L = stack.learningUrl;
    const token = w.child.learnerToken;

    const shellGet = await http("GET", `${L}/api/learning/lesson-shell/${w.breakSessionId}`, { token });
    expect(shellGet.status, JSON.stringify(shellGet.json).slice(0, 600)).toBe(200);
    const sessionGet = await http("GET", `${L}/api/learning/sessions/${w.breakSessionId}`, { token });
    expect(sessionGet.status, JSON.stringify(sessionGet.json).slice(0, 600)).toBe(200);
    const list = await http("GET", `${L}/api/learning/sessions?learnerId=${w.child.learnerId}`, { token });
    expect(list.status, JSON.stringify(list.json).slice(0, 600)).toBe(200);
    const listed = (list.json as any[]).find((s) => (s.id ?? s.sessionId) === w.breakSessionId);
    expect(listed, "the break session in the child's session list").toBeTruthy();
    // The list row spreads the stored session columns (lesson_sessions has a
    // delivery_level column): no level may ride it to the child's client.
    for (const k of BREAK_LEVEL_FIELDS) expect(listed[k] ?? null, `GET /sessions (list row): ${k}`).toBeNull();

    for (const [where, body] of [
      ["GET /lesson-shell/:id", shellGet.json],
      ["GET /sessions/:id", sessionGet.json],
      ["GET /sessions (list row)", listed],
    ] as const) {
      const prov = body.curriculumProvenance;
      assertLearnerBreakProvenance(where, prov);
      assertChildCopy(where, { whyLesson: body.whyLesson ?? null, objectiveBinding: prov.objectiveBinding, rest: prov });
      assertWhyLessonClaim(where, body.whyLesson ?? null, prov.objectiveBinding);
      assertNoClassGoalOnBreakDay(where, body.whyLesson ?? null, prov);
    }

    // The prepare's own copy: the goal line previews next term and, whatever
    // the binding, never says the class is working on it this week.
    const p = w.breakPrepare;
    assertChildCopy("prepare (break day)", { lessonGoal: p.lessonGoal, whyLesson: p.whyLesson, objectiveBinding: p.objectiveBinding, rest: p.curriculum });
    assertWhyLessonClaim("prepare (break day)", p.whyLesson, p.objectiveBinding);
    assertNoClassGoalOnBreakDay("prepare (break day)", p.whyLesson, null);
    expect(String(p.lessonGoal.goal), "the break-day goal line claims no class topic").not.toMatch(CLASS_CLAIM);
    // One verdict everywhere: the prepare, the learner copy and the stored binding agree.
    const learnerBinding = shellGet.json.curriculumProvenance.objectiveBinding;
    expect(learnerBinding).toEqual(p.objectiveBinding);
    expect(learnerBinding?.state ?? null).toBe(prepared.curriculum_provenance?.objectiveBinding?.state ?? null);
  });

  // ── 4 ──────────────────────────────────────────────────────────────────
  test("the district's calendar moves on: the next sync imports the new dates, and on the first school day the lesson returns to the class objective", async () => {
    expectSameLearnerDay();
    // Same two terms, every date moved so Term 2 opens on the learner's
    // first school day: today when today is a weekday, else this week's
    // Monday (brain's weeks run Monday–Sunday, so a weekend inside a term
    // week is not a break day).
    const schoolDay = weekdayOf(w.today) < 5 ? w.today : addDays(w.today, -weekdayOf(w.today));
    const shift = daysBetween(addDays(w.today, 4), schoolDay);
    await stack.canvas.configure(canvasCalendar(shift));
    const sync = await runClassroomSync(stack, w.connectionId, w.district.admin.token);
    expect(sync.status, JSON.stringify(sync.json).slice(0, 800)).toBe(200);
    expect(sync.json.errors, JSON.stringify(sync.json.errors)).toEqual([]);
    expect(sync.json.counts.calendarsPublished, JSON.stringify(sync.json.counts)).toBe(1);
    const calendar = await brainCalendar(w.classroomId);
    expect(calendar.id).not.toBe(w.lmsCalendarId);
    expect(calendar.source).toBe("lms");
    expect(calendar.terms.map((t: any) => [t.termNumber, t.startDate])).toEqual([
      [1, addDays(w.today, -60 + shift)],
      [2, schoolDay],
    ]);
    expect(calendar.breaks.map((b: any) => [b.name, b.endDate])).toEqual([["Winter Break", addDays(schoolDay, -1)]]);

    const ctx = await http("GET", `${stack.brainUrl}/api/brain/${w.child.learnerId}/curriculum-context?subject=math`, { serviceToken: stack.internalToken });
    expect(ctx.status).toBe(200);
    expect(ctx.json.provenance?.effectiveDate).toBe(w.today);
    expect(ctx.json.breakTarget ?? null, JSON.stringify(ctx.json.breakTarget)).toBeNull();
    expect(ctx.json.deliveryMode, JSON.stringify(ctx.json).slice(0, 600)).toBe("school_sync");

    const res = await prepareLesson(stack, { token: w.child.learnerToken, learnerId: w.child.learnerId, tutorSlug: MATH_TUTOR, startFresh: true });
    expect(res.status, JSON.stringify(res.json).slice(0, 800)).toBe(200);
    expect(res.json.status, JSON.stringify(res.json).slice(0, 800)).toBe("ready");
    const sessionId = res.json.sessionId;
    expect(sessionId).not.toBe(w.breakSessionId);
    expect(["holiday_prep", "summer_bridge"]).not.toContain(res.json.curriculum.deliveryMode);
    expect(res.json.curriculum.deliveryMode).toBe("school_sync");
    expect(String(res.json.lessonGoal?.goal ?? "").startsWith(BREAK_PREVIEW_GOAL_PREFIX), JSON.stringify(res.json.lessonGoal)).toBe(false);
    expect(res.json.lessonGoal?.kind).toBe("objective");
    expect(["bound", "bridge"]).toContain(res.json.objectiveBinding?.state);
    expect(res.json.objectiveBinding?.classClaimAllowed).toBe(true);
    assertChildCopy("prepare (school day)", { lessonGoal: res.json.lessonGoal, whyLesson: res.json.whyLesson, objectiveBinding: res.json.objectiveBinding, rest: res.json.curriculum });
    assertWhyLessonClaim("prepare (school day)", res.json.whyLesson, res.json.objectiveBinding);
    // Back in term, the class claim returns: the goal line builds toward the
    // class's objective and the card names the class's unit again.
    expect(String(res.json.lessonGoal.goal)).toContain(OBJECTIVE_TEXT);
    expect(res.json.whyLesson?.contextKind).toBe("in_school");
    expect(res.json.whyLesson?.goal?.unitTitle).toBe(UNIT_TITLE);

    const row = await persisted(sessionId);
    expect(row.delivery_mode).toBe("school_sync");
    expect(row.curriculum_provenance?.breakTarget ?? null, "no break target on a school day").toBeNull();
    expect(row.curriculum_provenance?.breakPreview ?? null).toBeNull();
    const binding = row.curriculum_provenance?.objectiveBinding;
    expect(binding?.state).toBe(res.json.objectiveBinding.state);
    expect(binding?.objectiveId, "the class's term-2 objective").toBe(w.objectiveId);
    expect(binding?.state === "bound" ? binding?.walkedSkillId : binding?.destinationSkillId).toBe(OBJECTIVE_SKILL_ID);
    // The served lesson agrees with the verdict (taught vs labelled).
    expect(row.served_role).toBe(binding?.state === "bound" ? "target" : "bridge");
    // The normal school window is back: [delivery 3 .. enrolled 5].
    expect(row.grade_target).toBe("5");
    expect(row.delivery_level).toBe("3");
  });

  // ── 5 ──────────────────────────────────────────────────────────────────
  test("an unchanged LMS calendar is not re-published and a hand-entered classroom calendar is never overwritten", async () => {
    const before = await classroomCalendarRows(w.classroomId);
    const cursorBefore = (await calendarCursor()).cursor;
    const again = await runClassroomSync(stack, w.connectionId, w.district.admin.token);
    expect(again.status, JSON.stringify(again.json).slice(0, 800)).toBe(200);
    expect(again.json.counts.calendarsUnchanged, JSON.stringify(again.json.counts)).toBe(1);
    expect(again.json.counts.calendarsPublished ?? 0).toBe(0);
    expect(await classroomCalendarRows(w.classroomId), "no new school_calendars row").toEqual(before);
    // Decided locally (same fingerprint, no brain call): the cursor keeps its
    // last DECIDED outcome and calendar, so readiness keeps explaining it.
    expect((await calendarCursor()).cursor).toMatchObject({
      outcome: "published",
      fingerprint: cursorBefore.fingerprint,
      calendarId: before[0]!.id,
      classroomId: w.classroomId,
    });

    // A person hand-enters the classroom's calendar (brain PUT, as the BFF
    // proxies the admin: service token + tenant) → source 'manual'.
    const manual = await publishClassroomCalendar(stack, {
      tenantId: w.district.tenantId,
      classroomId: w.classroomId,
      name: "Grade 5 Math — teacher's own calendar",
      timezone: LEARNER_TZ,
      terms: [{ term_number: 1, title: "Whole year", start_date: addDays(w.today, -70), end_date: addDays(w.today, 200) }],
    });
    const manualId = manual.json.calendarId ?? manual.json.calendar?.id;
    expect(manualId, JSON.stringify(manual.json).slice(0, 400)).toBeTruthy();

    // The district's Canvas calendar changes again; the next sync must not overwrite the person's calendar.
    await stack.canvas.configure(canvasCalendar(7));
    const sync = await runClassroomSync(stack, w.connectionId, w.district.admin.token);
    expect(sync.status, JSON.stringify(sync.json).slice(0, 800)).toBe(200);
    expect(sync.json.counts.calendarsSkipped, JSON.stringify(sync.json.counts)).toBe(1);
    expect(sync.json.counts.calendarsPublished ?? 0).toBe(0);
    const cursor = await calendarCursor();
    expect(cursor.cursor).toMatchObject({ outcome: "skipped", reason: "manual_calendar_exists" });
    expect(cursor.status).toBe("IDLE");
    const newest = await brainCalendar(w.classroomId);
    expect(newest.id).toBe(manualId);
    expect(newest.source).toBe("manual");
    expect(newest.terms).toEqual([{ termNumber: 1, title: "Whole year", startDate: addDays(w.today, -70), endDate: addDays(w.today, 200) }]);
    expect((await classroomCalendarRows(w.classroomId))[0]).toEqual({ id: manualId, source: "manual" });
  });
});
