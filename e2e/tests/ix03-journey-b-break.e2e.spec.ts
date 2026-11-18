/**
 * IX03 journey (b) — A CALENDAR BREAK PREVIEWS NEXT TERM AT THE CHILD'S
 * LEVEL, AND THE FIRST SCHOOL DAY RETURNS TO THE CLASS, end to end against
 * the REAL services (contract §C.7 b; item 2 + BX08 + B.9).
 *
 *   a grade-5 math class whose teacher has published the year's syllabus
 *   (a term-1 unit and a term-2 unit, each coded objective confirmed to a
 *   grade-5 skill) and one child enrolled in grade 5 whose math is
 *   delivered at 3 → the district turns on classroom sync + LMS calendars
 *   for ITSELF (override rows; the fleet flags stay "false") → "Sync now"
 *   imports the Canvas grading periods and the all-day "Winter Break"
 *   events into the classroom's calendar, which lays the child's pacing
 *   plan → on the break day the child's lesson previews NEXT term (never
 *   this term's unit) ONE STEP AHEAD OF THEIR OWN LEVEL (delivery 3 + 1 =
 *   band 4, not enrolled 5 + 1) from the teacher's syllabus, and the
 *   child's copy carries no level and no class claim the server did not
 *   make → the plan reaches its first school day back in term 2 on the
 *   class unit; the district then corrects its dates, the next sync imports
 *   them, and on today's first school day the lesson is aligned to the
 *   class objective again → an unchanged calendar is not re-published and
 *   a hand-entered classroom calendar is never overwritten.
 *
 * "Today" is the LEARNER's day: the Canvas course (and so the imported
 * calendar) runs on the learner's zone, brain-svc reads the date in the
 * calendar's zone, and every date below is computed in that zone — never
 * UTC. The zone is picked at run time so the learner's day is never the
 * UTC day (learnerZone), and the break starts or ends on the learner's
 * today (canvasCalendar), so a UTC-day reader lands on a school day. The
 * effective date brain reads and the one learning-svc stores are asserted
 * on every lesson.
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

/**
 * The learner's (= the Canvas course's) timezone: every day boundary below.
 * Both zones change day at 10:00 UTC: before it Honolulu (UTC−10) is a day
 * BEHIND the UTC day, from it Kiritimati (UTC+14) is a day AHEAD, so the
 * learner's day is never the UTC day. IX03_B_LEARNER_TZ forces one of the
 * two (local reproduction of the other branch).
 */
const LEARNER_ZONES = { behind: "Pacific/Honolulu", ahead: "Pacific/Kiritimati" } as const;
function learnerZone(now: Date): string {
  const forced = process.env.IX03_B_LEARNER_TZ;
  if (forced) {
    if (!Object.values(LEARNER_ZONES).includes(forced as never)) throw new Error(`IX03_B_LEARNER_TZ must be one of ${Object.values(LEARNER_ZONES).join(", ")}`);
    return forced;
  }
  return now.getUTCHours() < 10 ? LEARNER_ZONES.behind : LEARNER_ZONES.ahead;
}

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
/**
 * This term's unit, laid on Term 1 and also confirmed: the decoy a break
 * day must NOT preview (a resolver that took the version's first unit, not
 * next term's, would serve it). Its skill has no prerequisite and no
 * authored lesson on its path.
 */
const TERM1_OBJECTIVE_CODE = "5.G.A.1";
const TERM1_OBJECTIVE_SKILL_ID = "ccss-math.5.G.A.1";
const TERM1_OBJECTIVE_TEXT = "Graph points on the coordinate plane to solve problems.";
const TERM1_UNIT_TITLE = "The Coordinate Plane";
const MATH_TUTOR = "nova";

const SYLLABUS = [
  "Grade 5 Mathematics",
  "",
  `Unit 1: ${TERM1_UNIT_TITLE} (4 weeks). Objectives: ${TERM1_OBJECTIVE_TEXT} ${TERM1_OBJECTIVE_CODE}`,
  `Unit 2: ${UNIT_TITLE} (6 weeks). Objectives: ${OBJECTIVE_TEXT} ${OBJECTIVE_CODE}`,
  "",
].join("\n");

/** Words a child's copy never carries (copy rule). */
const AI_NAMING = /\bthe AI\b|\bartificial intelligence\b/i;
/** A claim that the lesson comes from the child's class. */
const CLASS_CLAIM = /from your class|your class|class goal|class topic/i;
/** The grade fields learnerSessionProvenance drops from every learner read, break day or not. */
const BREAK_GRADE_FIELDS = ["gradeLevel", "upcomingGradeLevel", "planGradeLevel"];
/**
 * Every name a level travels under: the contract's (B.9 adult keys + the
 * grade fields above), the planner's / quality gate's names for the same
 * grade window and the learner whyLesson card's goal.gradeBand (kept as a
 * key, always null). None may carry a value at any depth of a child's read,
 * on a break day or a school day (IX03).
 */
const LEARNER_LEVEL_KEYS = new Set<string>([
  ...BREAK_LEVEL_FIELDS,
  ...BREAK_GRADE_FIELDS,
  "targetGradeLevel",
  "gradeTarget",
  "targetGrade",
  "objectiveGradeBand",
  "gradeBand",
]);
/** A generated lesson's id names its cell: `gen-<tutor>-<skill>-g<gradeTarget>-d<deliveryLevel>`. */
const GENERATED_CELL_ID = /^gen-.+-g[^-]+-d[^-]+$/;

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
  /** The learner's (= the course's) zone for this run (learnerZone). */
  tz: string;
  /** The learner-local day the calendar was seeded around. */
  today: string;
  /** The UTC day at seeding — what a UTC-day reader would take for today. */
  utcDay: string;
  /**
   * The first break day, in days from today: -5 when the learner is a day
   * behind UTC (the break ENDS today; the UTC day opens Term 2), 0 when a
   * day ahead (the break STARTS today; the UTC day closes Term 1).
   */
  breakStart: number;
  district: SeededDistrict;
  teacher: SeededUser;
  classroomId: string;
  child: SeededLearner;
  versionId: string;
  objectiveId: string;
  term1ObjectiveId: string;
  course: { id: number; name: string; courseCode: string };
  connectionId: string;
  lmsCalendarId: string;
  /** The child's active pacing plan laid by the import (during the break). */
  pacingPlanId: string;
  breakId: string;
  /** The first school day after the break (brain's first_school_day_after). */
  firstSchoolDay: string;
  breakSessionId: string;
  /** The break-day prepare READY body (what the child's client rendered). */
  breakPrepare: any;
}
const w = {} as World;

/**
 * The day to hand the stub for a grading-period bound. The stub writes each
 * bound as noon UTC (stub-canvas.ts `instant`), which in a zone 12+ hours
 * ahead of UTC is already the next local day; it gets the day whose noon
 * UTC falls on `day` in the learner's zone (the same day for Honolulu).
 */
function stubPeriodDay(day: string): string {
  return addDays(day, -daysBetween(day, dayIn(w.tz, new Date(`${day}T12:00:00Z`))));
}

/**
 * The Canvas course calendar, `shift` days from the seeded layout (b =
 * w.breakStart): Term 1 [today-60, today+b-1], Term 2 [today+b+6,
 * today+90], one all-day "Winter Break" event per day today+b..today+b+5
 * (Canvas stores one row per day; the adapter merges them into one span),
 * plus an all-day school event the closure classifier must skip and a
 * TIMED partial-day closure that only the adapter's all-day filter keeps
 * out (brain's classify_closure reads "No school p.m." as a break and would
 * close the whole day).
 */
function canvasCalendar(shift: number): StubCanvasConfig {
  const at = (n: number) => addDays(w.today, n + shift);
  const b = w.breakStart;
  return {
    timeZone: w.tz,
    enrollmentTerm: null,
    gradingPeriods: [
      { id: 7101, title: "Term 1", startDate: stubPeriodDay(at(-60)), endDate: stubPeriodDay(at(b - 1)) },
      { id: 7102, title: "Term 2", startDate: stubPeriodDay(at(b + 6)), endDate: stubPeriodDay(at(90)) },
    ],
    events: [
      ...[0, 1, 2, 3, 4, 5].map((n) => ({ id: 7200 + n, title: "Winter Break", date: at(b + n) })),
      { id: 7300, title: "Picture Day", date: at(-20) },
      { id: 7301, title: "No school p.m.", date: at(-10), allDay: false },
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
            to_char(s.effective_date, 'YYYY-MM-DD') AS effective_date,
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

function sameVerdict(x: any, verdict: any): boolean {
  return (
    !!x && typeof x === "object" && !!verdict &&
    Object.keys(x).sort().join() === "classClaimAllowed,state" &&
    x.state === verdict.state && x.classClaimAllowed === verdict.classClaimAllowed
  );
}

/**
 * A whole read the child's client receives, at every depth: no
 * value under any LEARNER_LEVEL_KEYS name, no generated-lesson id (its
 * `-g<band>-d<level>` cell IS the level, as servedBand() reads it), and no
 * objectiveBinding but the projected learner verdict (the stored shell's
 * own selection verdict must not ride next to it). Every hit is listed, so
 * one failure reports the whole leak.
 */
function assertNoLevelAnywhere(where: string, body: unknown, verdict: unknown): void {
  const hits: string[] = [];
  const walk = (v: unknown, at: string): void => {
    if (typeof v === "string") {
      if (GENERATED_CELL_ID.test(v)) hits.push(`${at} = ${v}`);
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${at}[${i}]`));
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        const p = `${at}.${k}`;
        if (LEARNER_LEVEL_KEYS.has(k) && x !== null && x !== undefined) hits.push(`${p} = ${JSON.stringify(x)}`);
        else if (k === "objectiveBinding" && !sameVerdict(x, verdict)) hits.push(`${p} = ${JSON.stringify(x)}`);
        walk(x, p);
      }
    }
  };
  walk(body, "");
  expect(hits, `${where}: a level, or a second binding verdict, in the child's read`).toEqual([]);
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
  expect(dayIn(w.tz), `the learner's day (${w.tz}) rolled over during the lane — re-run`).toBe(w.today);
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
    const now = new Date();
    w.tz = learnerZone(now);
    w.today = dayIn(w.tz, now);
    w.utcDay = dayIn("UTC", now);
    w.breakStart = w.tz === LEARNER_ZONES.ahead ? 0 : -5;
    test.info().annotations.push({ type: "learner day", description: `${w.today} in ${w.tz} (UTC day ${w.utcDay})` });
    w.district = await seedDistrict(stack, { name: w.run });
    const { tenantId, schoolId } = w.district;
    w.teacher = await seedTeacher(stack, { tenantId, schoolId, name: `${w.run}-teacher` });
    w.classroomId = await seedClassroom(stack, { tenantId, schoolId, teacherId: w.teacher.id, gradeLevel: "5", subject: "math", name: "Grade 5 Math (IX03 b)" });
    // Enrolled in grade 5, math delivered at 3: the preview must follow the
    // child's level (3 + 1), not the enrolled grade (5 + 1).
    w.child = await seedServableLearner(stack, { tenantId, schoolId, classroomId: w.classroomId, gradeLevel: "5", deliveryLevels: { math: "3" }, name: "Cam" });

    // The year's syllabus, published to the class before any calendar
    // exists (its units have no dates yet). Effective from the school
    // year's start, in the learner's day — the units PUT pins this term's
    // unit to term 1 and next term's to term 2. Both mappings are confirmed,
    // so only the term decides which unit a break day previews.
    const syllabus = await publishClassSyllabus(stack, {
      teacherToken: w.teacher.token,
      classroomId: w.classroomId,
      text: SYLLABUS,
      subject: "math",
      gradeLevel: "5",
      title: "Grade 5 Math",
      units: [
        { termNumber: 1, title: TERM1_UNIT_TITLE, durationWeeks: 4, objectives: [{ text: TERM1_OBJECTIVE_TEXT, standards: [TERM1_OBJECTIVE_CODE] }] },
        { termNumber: 2, title: UNIT_TITLE, durationWeeks: 6, objectives: [{ text: OBJECTIVE_TEXT, standards: [OBJECTIVE_CODE] }] },
      ],
      effectiveFrom: addDays(w.today, -60),
    });
    w.versionId = syllabus.versionId;
    expect(syllabus.publish.published).toBe(true);
    const codedObjective = (code: string) => {
      const o = (syllabus.mappings.units as any[])
        .flatMap((u) => u.objectives as any[])
        .find((x) => (x.standards as any[]).some((s) => s.code === code));
      expect(o, `${code}: ${JSON.stringify(syllabus.mappings).slice(0, 800)}`).toBeTruthy();
      return o;
    };
    const coded = codedObjective(OBJECTIVE_CODE);
    const term1Coded = codedObjective(TERM1_OBJECTIVE_CODE);
    expect((coded.skillRefs as any[]).map((r) => r.skillId)).toEqual([OBJECTIVE_SKILL_ID]);
    expect((term1Coded.skillRefs as any[]).map((r) => r.skillId)).toEqual([TERM1_OBJECTIVE_SKILL_ID]);
    w.objectiveId = coded.id;
    w.term1ObjectiveId = term1Coded.id;
    for (const objectiveId of [w.term1ObjectiveId, w.objectiveId]) {
      const confirmed = await confirmMapping(stack, w.teacher.token, w.versionId, objectiveId);
      expect(confirmed.status, JSON.stringify(confirmed.json).slice(0, 600)).toBe(200);
      const after = (confirmed.json.units as any[]).flatMap((u) => u.objectives as any[]).find((o) => o.id === objectiveId);
      expect(after).toMatchObject({ mappingStatus: "confirmed", steering: true });
    }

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
    // school event skipped by the closure classifier, the timed "No school
    // p.m." dropped by the adapter (brain alone would have closed that day).
    const b = w.breakStart;
    const calendar = await brainCalendar(w.classroomId);
    w.lmsCalendarId = calendar.id;
    expect(calendar.source).toBe("lms");
    expect(calendar.sourceRef).toMatchObject({ provider: "canvas_lms", externalCourseId: String(w.course.id), timezoneSource: "provider" });
    expect(calendar.timezone).toBe(w.tz);
    expect(calendar.terms).toEqual([
      { termNumber: 1, title: "Term 1", startDate: addDays(w.today, -60), endDate: addDays(w.today, b - 1) },
      { termNumber: 2, title: "Term 2", startDate: addDays(w.today, b + 6), endDate: addDays(w.today, 90) },
    ]);
    expect(calendar.breaks, JSON.stringify(calendar.breaks)).toHaveLength(1);
    expect(calendar.breaks[0]).toMatchObject({ name: "Winter Break", startDate: addDays(w.today, b), endDate: addDays(w.today, b + 5) });
    const [brk] = await stack.sql<{ id: string }>(`SELECT id FROM school_calendar_breaks WHERE calendar_id = $1`, [w.lmsCalendarId]);
    w.breakId = brk.id;
    // brain's first_school_day_after: Term 2 opens the day after the break
    // ends; weekends are not school days.
    w.firstSchoolDay = firstWeekdayOnOrAfter(addDays(w.today, b + 6));

    // BX08's pacing refresh ran inside the publish (reason calendar_imported).
    const plans = await stack.sql<{ id: string; status: string; calendar_id: string | null; subject: string }>(
      `SELECT id, status, calendar_id, subject FROM learner_pacing_plans WHERE learner_id = $1 AND status = 'active'`,
      [w.child.learnerId],
    );
    expect(plans.length, "an active pacing plan laid by the calendar import").toBeGreaterThan(0);
    const plan = plans.find((p) => p.calendar_id === w.lmsCalendarId);
    expect(plan, JSON.stringify(plans)).toBeTruthy();
    w.pacingPlanId = plan!.id;
    // …and each syllabus unit was laid onto its own term of the imported
    // calendar (units are laid on Monday–Sunday weeks with a school day).
    const units = await stack.sql<{ title: string; pacing_start: string | null; term_number: number }>(
      `SELECT title, to_char(pacing_start, 'YYYY-MM-DD') AS pacing_start, term_number
         FROM curriculum_version_units WHERE version_id = $1 ORDER BY term_number`,
      [w.versionId],
    );
    expect(units).toEqual([
      { title: TERM1_UNIT_TITLE, pacing_start: firstWeekdayOnOrAfter(addDays(w.today, -60)), term_number: 1 },
      { title: UNIT_TITLE, pacing_start: w.firstSchoolDay, term_number: 2 },
    ]);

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
    // The break starts or ends today, so the UTC day would be a school day.
    const ctx = await http("GET", `${stack.brainUrl}/api/brain/${w.child.learnerId}/curriculum-context?subject=math`, { serviceToken: stack.internalToken });
    expect(ctx.status, JSON.stringify(ctx.json).slice(0, 600)).toBe(200);
    expect(ctx.json.timezone).toBe(w.tz);
    expect(ctx.json.provenance?.effectiveDate, `brain reads the learner's day, not the UTC day (${w.utcDay})`).toBe(w.today);
    expect(ctx.json.deliveryMode).toBe("holiday_prep");
    expect(ctx.json.breakTarget).toMatchObject({
      mode: "holiday_prep",
      breakId: w.breakId,
      breakStart: addDays(w.today, w.breakStart),
      breakEnd: addDays(w.today, w.breakStart + 5),
      firstSchoolDay: w.firstSchoolDay,
      previewBand: "4",
      nextTermSource: "teacher_syllabus",
      curriculumVersionId: w.versionId,
      unitTitle: UNIT_TITLE,
    });
    // The layout's own guard: the UTC day sits across the boundary, so a
    // reader that took it for today would not be on a break day.
    if (w.utcDay !== w.today) {
      const utc = await http("GET", `${stack.brainUrl}/api/brain/${w.child.learnerId}/curriculum-context?subject=math&on=${w.utcDay}`, { serviceToken: stack.internalToken });
      expect(utc.status).toBe(200);
      expect(utc.json.deliveryMode, `the UTC day ${w.utcDay} must not be a break day`).not.toBe("holiday_prep");
    }

    const res = await prepareLesson(stack, { token: w.child.learnerToken, learnerId: w.child.learnerId, tutorSlug: MATH_TUTOR });
    expect(res.status, JSON.stringify(res.json).slice(0, 800)).toBe(200);
    expect(res.json.status, JSON.stringify(res.json).slice(0, 800)).toBe("ready");
    w.breakSessionId = res.json.sessionId;
    w.breakPrepare = res.json;
    expect(res.json.curriculum.deliveryMode).toBe("holiday_prep");
    // The goal line is the preview of the teacher's NEXT objective.
    expect(String(res.json.lessonGoal?.goal ?? "").startsWith(BREAK_PREVIEW_GOAL_PREFIX), JSON.stringify(res.json.lessonGoal)).toBe(true);
    expect(res.json.lessonGoal.goal).toBe(`${BREAK_PREVIEW_GOAL_PREFIX}${OBJECTIVE_TEXT}`);
    // Next term's unit, never this term's (both are laid and confirmed).
    const copy = JSON.stringify({ lessonGoal: res.json.lessonGoal, whyLesson: res.json.whyLesson });
    for (const term1 of [TERM1_UNIT_TITLE, TERM1_OBJECTIVE_TEXT]) expect(copy, "the break day previews this term's unit").not.toContain(term1);

    // The adult record: preview band = delivery 3 + 1 (not enrolled 5 + 1),
    // from the teacher's syllabus; key set == the frozen B.9 adult fixture.
    // learning-svc stamps the session with the learner's day too.
    const row = await persisted(w.breakSessionId);
    expect(row.delivery_mode).toBe("holiday_prep");
    expect(row.effective_date, `the stored effective date is the learner's day, not the UTC day (${w.utcDay})`).toBe(w.today);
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

    // Each read whole, at every depth — the list row spreads the stored
    // session columns and session_data (lesson_sessions.delivery_level, the
    // shell's adaptation profile, template id and selection verdict, the
    // quality gate's grade window): no level may ride any of it to the
    // child's client.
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
      assertNoLevelAnywhere(where, body, prov.objectiveBinding);
    }

    // The prepare's own copy: the goal line previews next term and, whatever
    // the binding, never says the class is working on it this week.
    const p = w.breakPrepare;
    assertNoLevelAnywhere("prepare (break day)", p, p.objectiveBinding);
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
    // The plan laid DURING the break reaches its own first school day, the
    // calendar unchanged: brain's read for that day is back in term 2, on
    // the class's term-2 unit and objective, paced by the syllabus on that
    // plan. Soft, so the correction below still runs and reports.
    const B = `${stack.brainUrl}/api/brain/${w.child.learnerId}/curriculum-context?subject=math`;
    const natural = await http("GET", `${B}&on=${w.firstSchoolDay}`, { serviceToken: stack.internalToken });
    expect(natural.status, JSON.stringify(natural.json).slice(0, 600)).toBe(200);
    const why = `first school day ${w.firstSchoolDay}: ${JSON.stringify(natural.json).slice(0, 600)}`;
    expect.soft(natural.json.deliveryMode, why).toBe("school_sync");
    expect.soft(natural.json.breakTarget ?? null, why).toBeNull();
    expect.soft(natural.json, why).toMatchObject({ termNumber: 2, calendarState: "instruction", activeUnit: UNIT_TITLE, calendar: { calendarId: w.lmsCalendarId } });
    expect.soft(natural.json.provenance, why).toMatchObject({
      effectiveDate: w.firstSchoolDay,
      unitSelection: "syllabus_pacing",
      pacingPlanId: w.pacingPlanId,
      termNumber: 2,
      unit: UNIT_TITLE,
      resolutionState: "resolved",
    });
    expect.soft(natural.json.provenance?.pacingWeekId, "a pacing week covers the first school day").toBeTruthy();
    expect.soft(natural.json.provenance?.objectiveIds, why).toEqual([w.objectiveId]);

    // Then the district CORRECTS its dates (same two terms, Term 2 moved
    // earlier) so Term 2 opens on the learner's school day now: today when
    // today is a weekday, else this week's Monday (brain's weeks run
    // Monday–Sunday, so a weekend inside a term week is not a break day).
    // The plan laid during the break is re-laid onto the corrected term.
    const schoolDay = weekdayOf(w.today) < 5 ? w.today : addDays(w.today, -weekdayOf(w.today));
    const shift = daysBetween(addDays(w.today, w.breakStart + 6), schoolDay);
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

    const ctx = await http("GET", B, { serviceToken: stack.internalToken });
    expect(ctx.status).toBe(200);
    expect(ctx.json.provenance?.effectiveDate, `brain reads the learner's day, not the UTC day (${w.utcDay})`).toBe(w.today);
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
    // A school day carries no level to the child either: the prepare and
    // every learner read of the session, the list row included.
    assertNoLevelAnywhere("prepare (school day)", res.json, res.json.objectiveBinding);
    const L = stack.learningUrl;
    const token = w.child.learnerToken;
    const list = await http("GET", `${L}/api/learning/sessions?learnerId=${w.child.learnerId}`, { token });
    expect(list.status, JSON.stringify(list.json).slice(0, 600)).toBe(200);
    for (const [where, read] of [
      ["GET /lesson-shell/:id (school day)", await http("GET", `${L}/api/learning/lesson-shell/${sessionId}`, { token })],
      ["GET /sessions/:id (school day)", await http("GET", `${L}/api/learning/sessions/${sessionId}`, { token })],
    ] as const) {
      expect(read.status, `${where}: ${JSON.stringify(read.json).slice(0, 600)}`).toBe(200);
      assertNoLevelAnywhere(where, read.json, res.json.objectiveBinding);
    }
    const listed = (list.json as any[]).find((s) => (s.id ?? s.sessionId) === sessionId);
    expect(listed, "the school-day session in the child's session list").toBeTruthy();
    assertNoLevelAnywhere("GET /sessions (list row, school day)", listed, res.json.objectiveBinding);

    const row = await persisted(sessionId);
    expect(row.delivery_mode).toBe("school_sync");
    expect(row.effective_date, `the stored effective date is the learner's day, not the UTC day (${w.utcDay})`).toBe(w.today);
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
      timezone: w.tz,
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

  // ── 6 ──────────────────────────────────────────────────────────────────
  test("per-tenant gating isolates District Readiness Center and Instructional Focus overlays across districts", async () => {
    const insertRawCanvasConn = async (tenantId: string, adminId: string) => {
      const { credentials } = await stack.sidecarPost("/integration/encrypt-credentials", {
        credentials: { apiToken: "e2e-ix03-canvas-token" },
      });
      const [conn] = await stack.sql<{ id: string }>(
        `INSERT INTO integration_connections (tenant_id, connector_id, connector_name, connector_type, status, credentials, config, connected_by, connected_at)
         VALUES ($1, 'canvas_lms', 'Canvas', 'lms', 'active', $2::jsonb, $3::jsonb, $4, now()) RETURNING id`,
        [
          tenantId,
          JSON.stringify(credentials),
          JSON.stringify({ canvasUrl: `https://${stack.canvasHost}`, syncMode: "classwork" }),
          adminId,
        ],
      );
      return conn.id;
    };

    const disabledDistrict = await seedDistrict(stack, { name: `ix03-disabled-${w.run}` });
    const disabledConnId = await insertRawCanvasConn(disabledDistrict.tenantId, disabledDistrict.admin.id);
    const disabledTeacher = await seedTeacher(stack, {
      tenantId: disabledDistrict.tenantId,
      schoolId: disabledDistrict.schoolId,
      name: `ix03-dis-t-${w.run}`,
    });
    const disabledClassId = await seedClassroom(stack, {
      tenantId: disabledDistrict.tenantId,
      schoolId: disabledDistrict.schoolId,
      teacherId: disabledTeacher.id,
      gradeLevel: "5",
      subject: "math",
      name: "Disabled District Math",
    });
    const disabledLearner = await seedServableLearner(stack, {
      tenantId: disabledDistrict.tenantId,
      schoolId: disabledDistrict.schoolId,
      classroomId: disabledClassId,
      gradeLevel: "5",
      deliveryLevels: { math: "5" },
      name: "Disabled District Child",
    });

    const readinessOnlyDistrict = await seedDistrict(stack, { name: `ix03-readiness-only-${w.run}` });
    await enableTenantFlags(stack, readinessOnlyDistrict.tenantId, {
      districtReadinessCenter: true,
      classroomSync: false,
    });
    const readinessConnId = await insertRawCanvasConn(
      readinessOnlyDistrict.tenantId,
      readinessOnlyDistrict.admin.id,
    );

    const focusDistrict = await seedDistrict(stack, { name: `ix03-focus-pilot-${w.run}` });
    await enableTenantFlags(stack, focusDistrict.tenantId, {
      classroomSync: true,
      classroomSyncFocus: true,
    });
    const focusTeacher = await seedTeacher(stack, {
      tenantId: focusDistrict.tenantId,
      schoolId: focusDistrict.schoolId,
      name: `ix03-focus-t-${w.run}`,
    });
    const focusClassId = await seedClassroom(stack, {
      tenantId: focusDistrict.tenantId,
      schoolId: focusDistrict.schoolId,
      teacherId: focusTeacher.id,
      gradeLevel: "5",
      subject: "math",
      name: "Focus Pilot Math",
    });
    const focusLearner = await seedServableLearner(stack, {
      tenantId: focusDistrict.tenantId,
      schoolId: focusDistrict.schoolId,
      classroomId: focusClassId,
      gradeLevel: "5",
      deliveryLevels: { math: "5" },
      name: "Focus Pilot Child",
    });

    // Disabled district: readiness endpoint blocked with 409 feature_disabled
    const blockedReadiness = await http(
      "GET",
      `${stack.integrationUrl}/api/classroom-sync/connections/${disabledConnId}/readiness`,
      { token: disabledDistrict.admin.token },
    );
    expect(blockedReadiness.status, JSON.stringify(blockedReadiness.json)).toBe(409);
    expect(blockedReadiness.json).toMatchObject({
      error: "feature_disabled",
      feature: "districtReadinessCenter",
    });

    // Readiness-only district: readiness endpoint allowed (200) even while classroomSync remains false
    const allowedReadiness = await http(
      "GET",
      `${stack.integrationUrl}/api/classroom-sync/connections/${readinessConnId}/readiness`,
      { token: readinessOnlyDistrict.admin.token },
    );
    expect(allowedReadiness.status, JSON.stringify(allowedReadiness.json)).toBe(200);

    // Sync now on readiness-only district is still gated OFF because classroomSync is false
    const blockedSync = await runClassroomSync(stack, readinessConnId, readinessOnlyDistrict.admin.token);
    expect(blockedSync.status).toBe(409);
    expect(blockedSync.json).toMatchObject({ error: "feature_disabled", feature: "classroomSync" });

    // Internal instructional-focus overlay: disabled on disabledDistrict, enabled on focusDistrict
    const focusOff = await fetch(
      `${stack.integrationUrl}/api/internal/classroom-sync/learners/${disabledLearner.learnerId}/instructional-focus`,
      { headers: { authorization: `Bearer ${stack.internalToken}` } },
    );
    expect(focusOff.status).toBe(200);
    expect(await focusOff.json()).toEqual({
      learnerId: disabledLearner.learnerId,
      focusEnabled: false,
      entries: [],
    });

    const focusOn = await fetch(
      `${stack.integrationUrl}/api/internal/classroom-sync/learners/${focusLearner.learnerId}/instructional-focus`,
      { headers: { authorization: `Bearer ${stack.internalToken}` } },
    );
    expect(focusOn.status).toBe(200);
    expect(await focusOn.json()).toMatchObject({
      learnerId: focusLearner.learnerId,
      focusEnabled: true,
    });
  });
});


