/**
 * BX08 item 4 — the break-time half of the instructional-target plane.
 *
 * Precedence on a learner's lesson launch (contract E.1):
 *   1. an ACTIVE, parent-approved holiday-plan item — the explicit
 *      `holidayPlanItemId` launch, or (no id) today's first planned item for
 *      this subject found by `findTodaysHolidayItem`, with "today" taken in
 *      the PLAN's timezone, never UTC;
 *   2. the brain-svc resolver's break-mode target (`context.breakTarget`:
 *      holiday_prep / summer_bridge, a preview one step ahead of the child's
 *      own delivery level) — even when the child opened a tutor normally;
 *   3. the normal school target.
 *
 * Everything here is deterministic and model-free. The parse helpers are
 * pure; the lookups read `holiday_learning_plans` / `_items`, the plan's
 * `school_calendars` row and the learner's `holiday_learning_preferences`
 * (timezone only).
 */
import { and, asc, eq } from "drizzle-orm";
import type { ResolvedHolidayContext } from "@aivo/aivo-intelligence-contracts";
import type { CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import { holidayLearningPlanItems, holidayLearningPlans, holidayLearningPreferences, schoolCalendars } from "@aivo/db";
import { canonicalSubjectKey, normalizeGradeBand, umbrellaSubjectKeys } from "@aivo/scoring";
import { flattenSkillRefs, normalizeMappingStatus, type MappingStatus } from "./objective-skill-mapping.js";

/** Contract §0.2 fallback when no calendar names a timezone. */
export const DEFAULT_LEARNER_TIMEZONE = "America/Chicago";

/** Sources that carry an authoritative published (teacher/school/district) plan. */
const AUTHORITATIVE_SOURCES = new Set(["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]);

const BREAK_MODES = new Set(["holiday_prep", "summer_bridge"]);
const BREAK_KINDS = new Set(["holiday", "break", "summer"]);

function asStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object";
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
}

/** YYYY-MM-DD for `now` in `timezone` (en-CA formats ISO dates). A bad
 *  timezone falls back to the platform default, never to UTC. */
export function todayInTimezone(timezone: string | null | undefined, now: Date = new Date()): string {
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return fmt(timezone || DEFAULT_LEARNER_TIMEZONE);
  } catch {
    return fmt(DEFAULT_LEARNER_TIMEZONE);
  }
}

// ---------------------------------------------------------------------------
// The resolver's break-mode block (contract B.1) — parsed defensively
// ---------------------------------------------------------------------------

export interface BreakTargetObjective {
  id: string | null;
  text: string | null;
  standardCodes: string[];
  focusStandardCodes: string[];
  /** The objective's STEERING skill refs (BX06 rule B, as brain-svc serves them). */
  skillRefs: string[];
  mappingStatus: MappingStatus | null;
}

export interface BreakTarget {
  mode: "holiday_prep" | "summer_bridge";
  subject: string | null;
  breakId: string | null;
  breakName: string | null;
  breakKind: "holiday" | "break" | "summer" | null;
  breakStart: string | null;
  breakEnd: string | null;
  firstSchoolDay: string | null;
  calendarId: string | null;
  timezone: string | null;
  /** next_delivery_band(...) verbatim: the child's delivery level + 1, capped at enrolled + 1. */
  previewBand: string | null;
  deliveryLevel: string | null;
  enrolledGrade: string | null;
  capped: boolean;
  basis: string | null;
  nextTermSource: "teacher_syllabus" | "skill_graph" | null;
  curriculumVersionId: string | null;
  assignmentId: string | null;
  unitId: string | null;
  unitTitle: string | null;
  objectives: BreakTargetObjective[];
  standards: string[];
  focusStandardCodes: string[];
  skillRefs: string[];
  reviewTopics: string[];
  reviewStandards: string[];
  summerBridgeOptIn: boolean;
}

/**
 * The resolver's `breakTarget`, or null when absent/malformed. A
 * summer_bridge block without the parent opt-in is refused (the wire
 * contract forbids it — next-grade work is never inferred).
 */
export function breakTargetFrom(context: Record<string, unknown> | null): BreakTarget | null {
  const raw = context?.breakTarget;
  if (!raw || typeof raw !== "object") return null;
  const bt = raw as Record<string, unknown>;
  const mode = asStr(bt.mode);
  if (!mode || !BREAK_MODES.has(mode)) return null;
  const summerBridgeOptIn = bt.summerBridgeOptIn === true;
  if (mode === "summer_bridge" && !summerBridgeOptIn) return null;
  const kind = asStr(bt.breakKind);
  const source = asStr(bt.nextTermSource);
  const objectives: BreakTargetObjective[] = (Array.isArray(bt.objectives) ? bt.objectives : [])
    .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
    .map((o) => {
      const skillRefs = flattenSkillRefs(o.skillRefs);
      return {
        id: asStr(o.id),
        text: asStr(o.text),
        standardCodes: strList(o.standardCodes),
        focusStandardCodes: strList(o.focusStandardCodes),
        skillRefs,
        mappingStatus:
          o.mappingStatus === undefined || o.mappingStatus === null
            ? null
            : normalizeMappingStatus(o.mappingStatus, skillRefs),
      };
    });
  return {
    mode: mode as BreakTarget["mode"],
    subject: asStr(bt.subject),
    breakId: asStr(bt.breakId),
    breakName: asStr(bt.breakName),
    breakKind: kind && BREAK_KINDS.has(kind) ? (kind as BreakTarget["breakKind"]) : null,
    breakStart: asStr(bt.breakStart),
    breakEnd: asStr(bt.breakEnd),
    firstSchoolDay: asStr(bt.firstSchoolDay),
    calendarId: asStr(bt.calendarId),
    timezone: asStr(bt.timezone),
    previewBand: asStr(bt.previewBand),
    deliveryLevel: asStr(bt.deliveryLevel),
    enrolledGrade: asStr(bt.enrolledGrade),
    capped: bt.capped === true,
    basis: asStr(bt.basis),
    nextTermSource: source === "teacher_syllabus" || source === "skill_graph" ? source : null,
    curriculumVersionId: asStr(bt.curriculumVersionId),
    assignmentId: asStr(bt.assignmentId),
    unitId: asStr(bt.unitId),
    unitTitle: asStr(bt.unitTitle),
    objectives,
    standards: strList(bt.standards),
    focusStandardCodes: strList(bt.focusStandardCodes),
    skillRefs: flattenSkillRefs(bt.skillRefs),
    reviewTopics: strList(bt.reviewTopics),
    reviewStandards: strList(bt.reviewStandards),
    summerBridgeOptIn,
  };
}

/**
 * The planner's preview window for a break target (contract E.1): the walk
 * runs at exactly the preview band. Null when the resolver could not name a
 * band (terminal / unresolvable) — the break lesson is then review at the
 * child's own level.
 */
export interface PreviewWindow {
  band: string;
  mode: BreakTarget["mode"];
  nextTermSource: BreakTarget["nextTermSource"];
  deliveryLevel: string | null;
  enrolledGrade: string | null;
  capped: boolean;
  basis: string | null;
  /**
   * The planner's adult verdict: the preview objective is the class's own
   * published syllabus (teacher_syllabus from an authoritative source) — a
   * skill-graph preview is not class work. Child copy never names a class
   * goal on a break day (IX03, `breakDayClassGoalWithheld`).
   */
  classClaim: boolean;
}

export function previewWindowFor(
  bt: BreakTarget | null,
  context: Record<string, unknown> | null,
): PreviewWindow | null {
  if (!bt) return null;
  const band = normalizeGradeBand(bt.previewBand);
  if (!band) return null;
  return {
    band,
    mode: bt.mode,
    nextTermSource: bt.nextTermSource,
    deliveryLevel: bt.deliveryLevel,
    enrolledGrade: bt.enrolledGrade,
    capped: bt.capped,
    basis: bt.basis,
    classClaim: bt.nextTermSource === "teacher_syllabus" && AUTHORITATIVE_SOURCES.has(asStr(context?.curriculumSource) ?? ""),
  };
}

/**
 * Break target → the planner's canonical input (contract E.1.2). The FIRST
 * objective is the target, carrying its OWN steering refs and focus codes
 * (falling back to the block's union only when it has none) so the binding
 * verdict can never pair one objective's text with another's skill.
 *
 * The source type is the resolver's published source ONLY for a
 * teacher_syllabus preview; a skill-graph preview is standards-catalogue
 * content (`jurisdictional_curriculum`) and never claims the class plan.
 * Teacher binding (`withTeacherObjectiveBinding`) is applied by the caller.
 */
export function breakTargetForPlanner(
  context: Record<string, unknown> | null,
  bt: BreakTarget | null,
): CanonicalCurriculumTargetLike | null {
  if (!bt) return null;
  const first = bt.objectives.find((o) => o.text !== null) ?? null;
  if (!first && !bt.unitTitle) return null;
  const resolverSource = asStr(context?.curriculumSource);
  const teacherSyllabus = bt.nextTermSource === "teacher_syllabus" && resolverSource !== null && AUTHORITATIVE_SOURCES.has(resolverSource);
  const focusCodes = first?.focusStandardCodes.length
    ? first.focusStandardCodes
    : first?.standardCodes.length
      ? first.standardCodes
      : bt.focusStandardCodes;
  return {
    curriculumVersionId: teacherSyllabus ? bt.curriculumVersionId : null,
    unitId: teacherSyllabus ? bt.unitId : null,
    unitTitle: bt.unitTitle,
    objectiveId: first?.id ?? null,
    objectiveText: first?.text ?? null,
    standardCodes: focusCodes,
    framework: asStr(context?.framework),
    gradeTarget: normalizeGradeBand(bt.previewBand),
    sourceType: teacherSyllabus ? resolverSource : "jurisdictional_curriculum",
    skillRefs: first ? first.skillRefs : bt.skillRefs,
    mappingStatus: first?.mappingStatus ?? null,
  };
}

/** The wire `holiday` leg for a break target (contract E.1). */
export function breakHolidayContext(bt: BreakTarget): ResolvedHolidayContext {
  return {
    holidayPlanId: null,
    holidayPlanItemId: null,
    mode: bt.mode,
    priorUnitReview: true,
    upcomingUnitPreview: bt.objectives.length > 0,
    summerBridgeOptIn: bt.summerBridgeOptIn,
  };
}

/** The wire `holiday` leg for a parent-approved plan item. */
export function planItemHolidayContext(
  launch: { planId: string; itemId: string },
  summerBridgeOptIn = false,
): ResolvedHolidayContext {
  return {
    holidayPlanId: launch.planId,
    holidayPlanItemId: launch.itemId,
    mode: "plan_item",
    priorUnitReview: false,
    upcomingUnitPreview: false,
    summerBridgeOptIn,
  };
}

/** The adult provenance record of a break-mode target (resolver's, or rebuilt). */
export function breakTargetProvenance(
  context: Record<string, unknown> | null,
  bt: BreakTarget,
): Record<string, unknown> {
  const prov = (context?.provenance as Record<string, unknown> | undefined) ?? {};
  const fromResolver = prov.breakTarget;
  if (fromResolver && typeof fromResolver === "object") return fromResolver as Record<string, unknown>;
  return {
    mode: bt.mode,
    previewBand: bt.previewBand,
    deliveryLevel: bt.deliveryLevel,
    enrolledGrade: bt.enrolledGrade,
    capped: bt.capped,
    basis: bt.basis,
    nextTermSource: bt.nextTermSource,
    breakId: bt.breakId,
    firstSchoolDay: bt.firstSchoolDay,
  };
}

/**
 * Whether the PERSISTED objective binding lets child copy name the class's
 * goal ("Your class is working on …", "from your class"): the planner bound
 * the lesson to the class objective or bridged to it, with
 * `classClaimAllowed` (BX06). Nothing else — no binding, `unbound`, or a
 * binding whose class claim was refused — names a class goal.
 */
export function bindingClaimsClassGoal(prov: Record<string, unknown> | null | undefined): boolean {
  const binding = prov?.objectiveBinding as { state?: unknown; classClaimAllowed?: unknown } | null | undefined;
  return (
    isRecord(binding) &&
    binding.classClaimAllowed === true &&
    (binding.state === "bound" || binding.state === "bridge")
  );
}

/** A break day on the PERSISTED provenance: any resolver break block, or the planner's preview record. */
function isBreakDay(prov: Record<string, unknown> | null | undefined): boolean {
  return !!prov && (isRecord(prov.breakTarget) || isRecord(prov.breakPreview));
}

/**
 * Child copy on a break day (contract §0.7, IX03 product decision): no
 * class goal, whatever the binding. On a break day the resolver's content
 * and its `unit` describe the NEXT term's preview while its
 * `curriculumSource` is still the current tier, and the class is on break —
 * so even a bound teacher-syllabus preview is not what the class is working
 * on now. The child's claim is the goal line's own ("A head start on what's
 * next"). Reads the PERSISTED provenance blob; the adult binding keeps the
 * planner's verdict.
 */
export function breakDayClassGoalWithheld(prov: Record<string, unknown> | null | undefined): boolean {
  return isBreakDay(prov);
}

/**
 * Whether the persisted binding's objective is one of the CLASS's own
 * current objectives (the resolver's `objectiveIds`). A holiday launch's
 * binding is computed against the ITEM's objective (borrowing the class's
 * standard codes), so a `bound` verdict there says the walk matched a class
 * code — not that the lesson teaches the class objective.
 */
function bindingNamesClassObjective(prov: Record<string, unknown> | null | undefined): boolean {
  const objectiveId = asStr((prov?.objectiveBinding as { objectiveId?: unknown } | null | undefined)?.objectiveId);
  return objectiveId !== null && strList(prov?.objectiveIds).includes(objectiveId);
}

/**
 * A parent-approved holiday-plan launch — on a break day OR a school day —
 * teaches the ITEM's own objective, not the class's, while the persisted
 * `unit` and `curriculumSource` are still the class's. So it names a class
 * goal only when `bindingClaimsClassGoal` AND the bound objective is one of
 * the class's own (`bindingNamesClassObjective`). `holidayLaunch` is the
 * prepare's word before the row is read back; a later read sees the
 * persisted `holiday` leg.
 */
export function holidayClassGoalWithheld(
  prov: Record<string, unknown> | null | undefined,
  opts: { holidayLaunch?: boolean } = {},
): boolean {
  const launch = opts.holidayLaunch === true || isRecord(prov?.holiday);
  return launch && !(bindingClaimsClassGoal(prov) && bindingNamesClassObjective(prov));
}

/**
 * The one class-goal rule for child copy on a lesson that is not the class's
 * current objective by construction: a break day names no class goal, and a
 * holiday-plan launch names one only when `bindingClaimsClassGoal` binds one
 * of the class's own objectives.
 *
 * Applied inside `assembleWhyLessonDescriptor` (why-lesson.ts), so every
 * reader of the card — the Lesson Shell's prepare and GET and the sessions
 * GET — decides it the same way: no card, or (holiday-plan launch) the
 * holiday card with no class goal; and by `learnerSessionProvenance` for
 * the legacy chip.
 */
export function classGoalWithheld(
  prov: Record<string, unknown> | null | undefined,
  opts: { holidayLaunch?: boolean } = {},
): boolean {
  return breakDayClassGoalWithheld(prov) || holidayClassGoalWithheld(prov, opts);
}

/**
 * BX06's school-day verdict on the persisted provenance: a teacher target
 * that did not steer (teacherAlignment off, or an objective with no steering
 * skill), or a planner binding whose class claim was refused, keeps the
 * class goal off child copy — the lesson is practice. The same test
 * `assembleWhyLessonDescriptor` applies before it names a class goal.
 */
export function teacherVerdictWithholdsClassGoal(prov: Record<string, unknown> | null | undefined): boolean {
  const teacherTarget = prov?.teacherTarget as { steering?: unknown } | null | undefined;
  const binding = prov?.objectiveBinding as { classClaimAllowed?: unknown } | null | undefined;
  return (
    (isRecord(teacherTarget) && teacherTarget.steering === false) ||
    (isRecord(binding) && binding.classClaimAllowed === false)
  );
}

/**
 * THE copy rule for every child surface that would say "Your class is
 * working on …" / "from your class" (the "Why this lesson" card, the legacy
 * chip, the learner home mission): only when the persisted binding binds or
 * bridges the class objective with `classClaimAllowed`
 * (`bindingClaimsClassGoal`), and nothing else withholds it — any break
 * day or a holiday-plan launch (`classGoalWithheld`), or a negative BX06
 * verdict (`teacherVerdictWithholdsClassGoal`). No binding at all names no
 * class goal: a legacy canonical, a code-only target the walk never
 * matched, or a session written without a verdict.
 */
export function learnerMayNameClassGoal(
  prov: Record<string, unknown> | null | undefined,
  opts: { holidayLaunch?: boolean } = {},
): boolean {
  return bindingClaimsClassGoal(prov) && !classGoalWithheld(prov, opts) && !teacherVerdictWithholdsClassGoal(prov);
}

/** Adult-only level fields of the persisted break blocks. */
const BREAK_LEVEL_FIELDS = ["previewBand", "deliveryLevel", "enrolledGrade", "capped", "basis"] as const;

/** Grade fields of the resolver provenance (the enrolled / upcoming / plan grade). */
const GRADE_FIELDS = ["gradeLevel", "upcomingGradeLevel", "planGradeLevel"] as const;

/**
 * The learner client's copy of a session's PERSISTED provenance, which every
 * learner-reachable session read (`GET /api/learning/sessions/:id` and the
 * session list and create responses in routes/sessions.ts, the Lesson Shell
 * GET) returns in place of the raw blob. The legacy "Why this lesson?" chip
 * (web WhyLessonChip, mobile `pickWhyLessonSentence`) builds "Your class is
 * working on {unit}, this lesson helps you with it!" from `curriculumSource`
 * + `unit`, and it renders whenever the card is null — so whenever the
 * copy rule does not let the child see a class goal (`learnerMayNameClassGoal`:
 * no class-claiming binding, any break day, a holiday-plan launch, a
 * negative BX06 verdict) `unit` and `objectiveText` are dropped and the chip
 * falls back to its plain line. The grade fields are dropped on EVERY day
 * (IX03): the enrolled / upcoming / plan grade beside a lesson served at the
 * child's own level is a readable grade gap, so the chip's standards line
 * ("This matches what {grade} graders learn") falls back to its plain line
 * too. The level fields of `breakTarget` / `breakPreview` are dropped, so
 * the copy hands the child's client no delivery-level-vs-enrolled-grade
 * gap, and the preview's `classClaimAllowed` is the copy rule's verdict
 * (false on every break day), as is the objective binding's, which is
 * projected to the prepare's learner shape ({state, classClaimAllowed};
 * skill ids and path distance stay on adult surfaces). The teacher target
 * is cut to its steering verdict and the BX10 state-standard focus (adult
 * provenance) is dropped. Any other blob is returned as is; the stored blob
 * is never mutated. These routes serve this copy to EVERY caller (BX08), a
 * parent's read of the child's session included; the full blob stays on the
 * row for the adult surfaces that read it (the teacher coverage view, the
 * N5 data export).
 */
export function learnerSessionProvenance(
  prov: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!prov) return null;
  const dropGoal = !learnerMayNameClassGoal(prov);
  const adultBlocks =
    isBreakDay(prov) || isRecord(prov.objectiveBinding) || isRecord(prov.teacherTarget) || "stateStandard" in prov;
  const hasGoal = "unit" in prov || "objectiveText" in prov;
  const hasGrade = GRADE_FIELDS.some((field) => field in prov);
  if (!(dropGoal && hasGoal) && !adultBlocks && !hasGrade) return prov;
  const out: Record<string, unknown> = { ...prov };
  if (dropGoal) {
    delete out.unit;
    delete out.objectiveText;
  }
  for (const field of GRADE_FIELDS) delete out[field];
  for (const key of ["breakTarget", "breakPreview"]) {
    const block = out[key];
    if (!isRecord(block)) continue;
    const copy: Record<string, unknown> = { ...block };
    for (const field of BREAK_LEVEL_FIELDS) delete copy[field];
    if ("classClaimAllowed" in copy) copy.classClaimAllowed = !dropGoal;
    out[key] = copy;
  }
  // `classClaimAllowed` here is the copy rule's verdict (a holiday item
  // bound only through the class's codes may not claim the class).
  const binding = out.objectiveBinding;
  if (isRecord(binding)) out.objectiveBinding = { state: binding.state ?? null, classClaimAllowed: !dropGoal };
  const teacherTarget = out.teacherTarget;
  if (isRecord(teacherTarget)) out.teacherTarget = { steering: teacherTarget.steering === true };
  delete out.stateStandard;
  return out;
}

// ---------------------------------------------------------------------------
// Holiday-plan item lookups (precedence 1)
// ---------------------------------------------------------------------------

/** Item statuses still to be done today ("moved" = moved TO its plannedDate). */
const OPEN_ITEM_STATUSES = new Set(["planned", "moved"]);

/** FAM-HOL migration 0419: unverified legacy client-authored items are quarantined from learner delivery. */
export function isHolidayItemQuarantined(adaptationPlan: unknown): boolean {
  if (!adaptationPlan || typeof adaptationPlan !== "object") return false;
  const flag = (adaptationPlan as Record<string, unknown>).quarantined;
  return flag === true || flag === "true";
}

export interface TodaysHolidayItem {
  itemId: string;
  planId: string;
  plannedDate: string;
  timezone: string;
}

/**
 * The timezone a holiday plan's "today" is read in — the one order every
 * learner-runtime reader uses, following family-svc's twin
 * (routes/holiday-plans.ts): the plan's own timezone, else its governing
 * calendar's (`schoolCalendars` via `plan.calendarId`), else the learner's
 * (`learnerTimezone`: a value, or a lazy read so a plan that names its own
 * zone costs no query), else America/Chicago. Never UTC, never the server's.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function holidayPlanTimezone(
  db: any,
  plan: { timezone?: unknown; calendarId?: unknown },
  learnerTimezone?: string | null | (() => Promise<string | null>),
): Promise<string> {
  const own = asStr(plan.timezone);
  if (own) return own;
  const calendarId = asStr(plan.calendarId);
  if (calendarId) {
    const [cal] = await db
      .select({ timezone: schoolCalendars.timezone })
      .from(schoolCalendars)
      .where(eq(schoolCalendars.id, calendarId))
      .limit(1);
    const fromCalendar = asStr(cal?.timezone);
    if (fromCalendar) return fromCalendar;
  }
  const learner = typeof learnerTimezone === "function" ? await learnerTimezone() : learnerTimezone;
  return asStr(learner) ?? DEFAULT_LEARNER_TIMEZONE;
}

/**
 * The learner's planning timezone without a resolver round trip: the zone
 * family-svc stored on the learner's holiday preferences (taken from the
 * effective calendar when the parent saved them). Null when none is saved.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function learnerPlanningTimezone(db: any, learnerId: string): Promise<string | null> {
  const [prefs] = await db
    .select({ timezone: holidayLearningPreferences.timezone })
    .from(holidayLearningPreferences)
    .where(eq(holidayLearningPreferences.learnerId, learnerId))
    .limit(1);
  return asStr(prefs?.timezone);
}

/**
 * The learner's ACTIVE plan whose date range covers today — in the learner's
 * timezone, never UTC — and its first open item for that date whose
 * canonical subject matches the launch subject, by `orderIndex`. Null when
 * there is none. `on` pins the date (tests / an explicit effective date).
 *
 * The timezone is `holidayPlanTimezone`'s order with the resolver's learner
 * timezone (`opts.timezone`, the governing calendar per contract §0.2) as
 * the learner leg — so "today" is the date the family surfaces show.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function findTodaysHolidayItem(
  db: any,
  learnerId: string,
  subject: string,
  opts: { now?: Date; on?: string | null; timezone?: string | null } = {},
): Promise<TodaysHolidayItem | null> {
  const plans = await db
    .select({
      id: holidayLearningPlans.id,
      startDate: holidayLearningPlans.startDate,
      endDate: holidayLearningPlans.endDate,
      timezone: holidayLearningPlans.timezone,
      calendarId: holidayLearningPlans.calendarId,
    })
    .from(holidayLearningPlans)
    .where(and(eq(holidayLearningPlans.learnerId, learnerId), eq(holidayLearningPlans.status, "ACTIVE")));
  if (!plans.length) return null;
  const subjectKeys = new Set(umbrellaSubjectKeys(subject));
  const subjectKey = canonicalSubjectKey(subject);
  if (subjectKey) subjectKeys.add(subjectKey);
  for (const plan of plans) {
    const timezone = await holidayPlanTimezone(db, plan, opts.timezone);
    const today = opts.on ?? todayInTimezone(timezone, opts.now ?? new Date());
    const start = plan.startDate ? String(plan.startDate) : null;
    const end = plan.endDate ? String(plan.endDate) : null;
    if ((start && today < start) || (end && today > end)) continue;
    const items = await db
      .select({
        id: holidayLearningPlanItems.id,
        subject: holidayLearningPlanItems.subject,
        status: holidayLearningPlanItems.status,
        plannedDate: holidayLearningPlanItems.plannedDate,
        adaptationPlan: holidayLearningPlanItems.adaptationPlan,
      })
      .from(holidayLearningPlanItems)
      .where(and(eq(holidayLearningPlanItems.planId, plan.id), eq(holidayLearningPlanItems.plannedDate, today)))
      .orderBy(asc(holidayLearningPlanItems.orderIndex));
    const hit = items.find((i: { subject: unknown; status: unknown; adaptationPlan: unknown }) => {
      if (!OPEN_ITEM_STATUSES.has(String(i.status))) return false;
      if (isHolidayItemQuarantined(i.adaptationPlan)) return false;
      const key = canonicalSubjectKey(String(i.subject ?? ""));
      return key !== null && subjectKeys.has(key);
    });
    if (hit) return { itemId: String(hit.id), planId: String(plan.id), plannedDate: today, timezone };
  }
  return null;
}

/** What a validated holiday-item launch pins (rule F). */
export interface HolidayLaunch {
  planId: string;
  itemId: string;
  tenantId: string | null;
  planDay: number | null;
  planLength: number;
  objectiveText: string | null;
  objectiveIds: string[];
  versionId: string | null;
  unitId: string | null;
  subject: string;
  /** explicit = the client sent holidayPlanItemId; implicit = today's item. */
  origin: "explicit" | "implicit";
}

export type HolidayLaunchLookup =
  | { ok: true; launch: HolidayLaunch }
  | { ok: false; code: "holiday_item_not_found" }
  | { ok: false; code: "holiday_item_quarantined" }
  | { ok: false; code: "holiday_plan_not_active"; planStatus: string };

/**
 * Load + verify a holiday-plan item launch server-side: the item exists, its
 * plan is THIS learner's and ACTIVE. Moved verbatim from the Lesson Shell's
 * launch block so the explicit and the implicit (today's item) launch share
 * one path. The caller marks the item started.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadHolidayLaunch(
  db: any,
  args: { learnerId: string; itemId: string; subject: string; origin: HolidayLaunch["origin"] },
): Promise<HolidayLaunchLookup> {
  const [item] = await db.select().from(holidayLearningPlanItems).where(eq(holidayLearningPlanItems.id, args.itemId));
  const [plan] = item
    ? await db.select().from(holidayLearningPlans).where(eq(holidayLearningPlans.id, item.planId))
    : [null];
  if (!item || !plan || plan.learnerId !== args.learnerId) return { ok: false, code: "holiday_item_not_found" };
  if (plan.status !== "ACTIVE") return { ok: false, code: "holiday_plan_not_active", planStatus: String(plan.status) };
  if (isHolidayItemQuarantined(item.adaptationPlan)) return { ok: false, code: "holiday_item_quarantined" };
  const allItems = await db
    .select({
      plannedDate: holidayLearningPlanItems.plannedDate,
      adaptationPlan: holidayLearningPlanItems.adaptationPlan,
    })
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, plan.id));
  const dates = [
    ...new Set(
      allItems
        .filter((r: { adaptationPlan: unknown }) => !isHolidayItemQuarantined(r.adaptationPlan))
        .map((r: { plannedDate: unknown }) => String(r.plannedDate)),
    ),
  ].sort();
  const dayIndex = dates.indexOf(String(item.plannedDate));
  const adaptationPlan = (item.adaptationPlan ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    launch: {
      planId: String(plan.id),
      itemId: String(item.id),
      tenantId: (plan.tenantId as string | null) ?? null,
      planDay: dayIndex >= 0 ? dayIndex + 1 : null,
      planLength: dates.length,
      objectiveText:
        typeof adaptationPlan.objectiveText === "string" && adaptationPlan.objectiveText
          ? String(adaptationPlan.objectiveText)
          : null,
      objectiveIds: Array.isArray(item.objectiveIds)
        ? (item.objectiveIds as unknown[]).filter((v): v is string => typeof v === "string")
        : [],
      versionId: (item.curriculumVersionId as string | null) ?? null,
      unitId: (item.unitId as string | null) ?? null,
      subject: String(item.subject ?? args.subject),
      origin: args.origin,
    },
  };
}
