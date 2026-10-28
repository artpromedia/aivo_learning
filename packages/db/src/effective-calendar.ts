/**
 * BX08 — the learner's EFFECTIVE calendar, the TypeScript twin of brain-svc
 * `calendar_resolution.py` (contract BX08-BX10p2 §A.3 / §D.4).
 *
 * FX08 §5.1: moved here from family-svc `src/lib/holiday-calendar.ts`, which
 * now re-exports every name from `@aivo/db`, so family-svc (the holiday
 * lifecycle job, plan routes, the teacher planning tools) and learning-svc
 * (break mode, a class's break day) read ONE rule. The code is the family
 * module verbatim; only the schema import changed, and `breakInEffect`
 * (below) is new.
 *
 * Rule (identical on both sides): terms + timezone come from the most
 * specific governing calendar that HAS terms; breaks are the UNION across
 * the newest calendar of every governing scope. A family learning period
 * (a term-less LEARNER calendar) therefore ADDS break days and never
 * replaces the district's terms or timezone. When no governing calendar has
 * terms, the most specific calendar overall supplies the timezone.
 *
 * Learner dates are in the learner's timezone (the term calendar's), never
 * UTC and never the server date. Fallback: America/Chicago (brain-svc
 * DEFAULT_CALENDAR_TZ).
 *
 * The pure helpers (selectTermCalendar, newestPerScope, firstSchoolDayAfter,
 * todayInTimezone, weekdayCount, breakCovering) carry the same vectors as
 * the brain-svc twins — keep them in sync. `breakInEffect` has no brain
 * twin: it is the family lifecycle job's activation window
 * (family-svc `holiday-proposer.ts` activate/end passes), shared so every
 * TypeScript "is it a break today" answer uses that window.
 */
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  learners,
  schoolCalendarBreaks,
  schoolCalendars,
  schoolCalendarTerms,
} from "./schema/index.js";

export const CALENDAR_SCOPE_PRECEDENCE = ["LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT"] as const;
export const DEFAULT_CALENDAR_TZ = "America/Chicago";

export interface CalendarCandidate {
  id: string;
  tenantId?: string | null;
  scopeType: string;
  scopeId: string;
  timezone: string | null;
  academicYear?: string | null;
  createdAt: Date | string;
  /** Rows without a count (fakes) count as 0. */
  termCount?: number;
}

export interface EffectiveBreak {
  id: string;
  calendarId: string;
  scopeType: string;
  kind: string;
  name: string | null;
  startDate: string;
  endDate: string;
}

export interface EffectiveTerm {
  termNumber: number;
  title: string | null;
  startDate: string;
  endDate: string;
}

export interface EffectiveCalendar {
  /** The TERM calendar (pacing plans pin this one). */
  calendarId: string;
  scope: { type: string; id: string };
  timezone: string;
  academicYear: string | null;
  terms: EffectiveTerm[];
  breaks: EffectiveBreak[];
  breakCalendarIds: string[];
  /** Calendar id → whether it has terms (proposer: family periods vs school breaks). */
  termCountByCalendar: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------
function scopeRank(scopeType: string): number {
  const i = (CALENDAR_SCOPE_PRECEDENCE as readonly string[]).indexOf(String(scopeType ?? "").toUpperCase());
  return i === -1 ? CALENDAR_SCOPE_PRECEDENCE.length : i;
}

function createdMs(row: CalendarCandidate): number {
  const t = row.createdAt instanceof Date ? row.createdAt.getTime() : Date.parse(String(row.createdAt));
  return Number.isFinite(t) ? t : 0;
}

/** Most specific scope wins; newest within a scope (id breaks ties). */
export function selectEffectiveCalendar<T extends CalendarCandidate>(rows: readonly T[]): T | null {
  let best: T | null = null;
  for (const row of rows) {
    if (!best) {
      best = row;
      continue;
    }
    const r = scopeRank(row.scopeType) - scopeRank(best.scopeType);
    if (r < 0) best = row;
    else if (r === 0) {
      const c = createdMs(row) - createdMs(best);
      if (c > 0 || (c === 0 && String(row.id) > String(best.id))) best = row;
    }
  }
  return best;
}

/**
 * The most specific scope whose CURRENT (newest-per-scope) calendar has ≥1
 * term; else the most specific overall. Newest per scope comes first: an
 * IX03 LMS yield row (zero terms) supersedes the classroom's older LMS row,
 * so that row never governs again and the school/district terms do.
 */
export function selectTermCalendar<T extends CalendarCandidate>(rows: readonly T[]): T | null {
  const currentWithTerms = newestPerScope(rows).filter((r) => Number(r.termCount ?? 0) > 0);
  return selectEffectiveCalendar(currentWithTerms) ?? selectEffectiveCalendar(rows);
}

/** Newest row per (scope_type, scope_id). */
export function newestPerScope<T extends CalendarCandidate>(rows: readonly T[]): T[] {
  const byScope = new Map<string, T[]>();
  for (const row of rows) {
    const key = `${String(row.scopeType).toUpperCase()}|${String(row.scopeId)}`;
    if (!byScope.has(key)) byScope.set(key, []);
    byScope.get(key)!.push(row);
  }
  return [...byScope.values()]
    .map((group) => selectEffectiveCalendar(group)!)
    .sort((a, b) => scopeRank(a.scopeType) - scopeRank(b.scopeType));
}

export function plusDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoWeekday(iso: string): number {
  // 0 = Sunday … 6 = Saturday (dates are calendar days, read as UTC midnight).
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

function isWeekend(iso: string): boolean {
  const d = isoWeekday(iso);
  return d === 0 || d === 6;
}

/** Mon–Fri days in [start, end], inclusive (0 when end < start). */
export function weekdayCount(start: string, end: string): number {
  let n = 0;
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 800) {
    if (!isWeekend(cur)) n += 1;
    cur = plusDaysIso(cur, 1);
    guard += 1;
  }
  return n;
}

/** The union break covering `day` (summer preferred, then earliest start). */
export function breakCovering<T extends { kind: string; startDate: string; endDate: string }>(
  breaks: readonly T[],
  day: string,
): T | null {
  const covering = breaks.filter((b) => String(b.startDate) <= day && day <= String(b.endDate));
  if (covering.length === 0) return null;
  covering.sort((a, b) => {
    const sa = a.kind === "summer" ? 0 : 1;
    const sb = b.kind === "summer" ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return String(a.startDate).localeCompare(String(b.startDate));
  });
  return covering[0];
}

/**
 * The first school day after `day` (§A.3, same four vectors as brain-svc
 * `first_school_day_after`): d = day+1; weekends skip; a union break
 * covering d jumps to its end+1; with terms, a d inside no term jumps to the
 * earliest later term start (or is returned when none exists).
 */
export function firstSchoolDayAfter(
  day: string,
  breaks: ReadonlyArray<{ startDate: string; endDate: string }>,
  terms: ReadonlyArray<{ startDate: string; endDate: string }>,
): string | null {
  let d = plusDaysIso(day, 1);
  for (let i = 0; i < 400; i += 1) {
    if (isWeekend(d)) {
      d = plusDaysIso(d, 1);
      continue;
    }
    const covering = breaks.find((b) => String(b.startDate) <= d && d <= String(b.endDate));
    if (covering) {
      d = plusDaysIso(String(covering.endDate), 1);
      continue;
    }
    if (terms.length > 0 && !terms.some((t) => String(t.startDate) <= d && d <= String(t.endDate))) {
      const later = terms
        .map((t) => String(t.startDate))
        .filter((s) => s > d)
        .sort();
      if (later.length === 0) return d;
      d = later[0];
      continue;
    }
    return d;
  }
  return null;
}

/** YYYY-MM-DD for `now` in IANA `tz` (an invalid zone falls back to America/Chicago). */
export function todayInTimezone(tz: string | null | undefined, now: Date = new Date()): string {
  const fmt = (zone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  try {
    return fmt(tz && tz.trim() ? tz : DEFAULT_CALENDAR_TZ);
  } catch {
    return fmt(DEFAULT_CALENDAR_TZ);
  }
}

/** De-duplicate on (start, end, kind, name), keep the most specific scope's row, sort by start. */
export function unionBreaks(rows: readonly EffectiveBreak[]): EffectiveBreak[] {
  const sorted = [...rows].sort((a, b) => {
    const s = String(a.startDate).localeCompare(String(b.startDate));
    if (s !== 0) return s;
    return scopeRank(a.scopeType) - scopeRank(b.scopeType);
  });
  const seen = new Set<string>();
  const out: EffectiveBreak[] = [];
  for (const b of sorted) {
    const key = `${b.startDate}|${b.endDate}|${b.kind}|${b.name ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(b);
  }
  return out;
}

/**
 * FX08 — the break IN EFFECT on `today` (a YYYY-MM-DD in the learner's
 * timezone, e.g. `todayInTimezone(eff.timezone)`), or null. A break is in
 * effect from its first day up to, but not including, the first school day
 * after it:
 *
 *   startDate <= today < (firstSchoolDayAfter(endDate, eff.breaks, eff.terms) ?? endDate + 1)
 *
 * So the weekend (or an adjoining break) between a break's last day and the
 * first school day still counts as break, and the first school day itself
 * does not. This is the holiday lifecycle job's activation window (family-svc
 * `holiday-proposer.ts`: the activate pass and `breakIsOver`). When several
 * breaks are in effect, `breakCovering`'s order decides: summer first, then
 * the earliest start. A calendar with no breaks gives null.
 */
export function breakInEffect(eff: EffectiveCalendar, today: string): EffectiveBreak | null {
  const inEffect = eff.breaks.filter((b) => {
    if (!(String(b.startDate) <= today)) return false;
    const end = String(b.endDate);
    const firstSchoolDay = firstSchoolDayAfter(end, eff.breaks, eff.terms) ?? plusDaysIso(end, 1);
    return today < firstSchoolDay;
  });
  if (inEffect.length === 0) return null;
  inEffect.sort((a, b) => {
    const sa = a.kind === "summer" ? 0 : 1;
    const sb = b.kind === "summer" ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return String(a.startDate).localeCompare(String(b.startDate));
  });
  return inEffect[0];
}

// ---------------------------------------------------------------------------
// DB readers
// ---------------------------------------------------------------------------

/**
 * Calendars that govern this learner through the 0241 scope hierarchy
 * (LEARNER > CLASSROOM > SCHOOL > DISTRICT), newest first, tenant-guarded.
 * Membership comes from the learner row + live classroom enrollments.
 */
export async function governingCalendarsFor(
  db: any,
  learnerId: string,
): Promise<(typeof schoolCalendars.$inferSelect)[]> {
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
  if (!learner) return [];
  const enrollments = await db
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.learnerId, learnerId), isNull(classroomEnrollments.removedAt)));
  const classroomIds = enrollments.map((e: { classroomId: string }) => String(e.classroomId));
  const scopeConds = [and(eq(schoolCalendars.scopeType, "LEARNER"), eq(schoolCalendars.learnerId, learnerId))];
  if (classroomIds.length > 0) {
    scopeConds.push(and(eq(schoolCalendars.scopeType, "CLASSROOM"), inArray(schoolCalendars.scopeId, classroomIds)));
  }
  if (learner.schoolId) {
    scopeConds.push(and(eq(schoolCalendars.scopeType, "SCHOOL"), eq(schoolCalendars.scopeId, String(learner.schoolId))));
  }
  if (learner.districtId) {
    scopeConds.push(
      and(eq(schoolCalendars.scopeType, "DISTRICT"), eq(schoolCalendars.scopeId, String(learner.districtId))),
    );
  }
  return await db
    .select()
    .from(schoolCalendars)
    .where(and(eq(schoolCalendars.tenantId, learner.tenantId), or(...scopeConds)))
    .orderBy(desc(schoolCalendars.createdAt));
}

async function termCounts(db: any, calendarIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (calendarIds.length === 0) return out;
  const rows = await db
    .select({ calendarId: schoolCalendarTerms.calendarId, n: sql<number>`count(*)::int` })
    .from(schoolCalendarTerms)
    .where(inArray(schoolCalendarTerms.calendarId, calendarIds))
    .groupBy(schoolCalendarTerms.calendarId);
  for (const r of rows) out.set(String(r.calendarId), Number(r.n) || 0);
  return out;
}

/** The learner's effective calendar (§A.3 rule), or null when no calendar governs them. */
export async function resolveEffectiveCalendar(db: any, learnerId: string): Promise<EffectiveCalendar | null> {
  const calendars = await governingCalendarsFor(db, learnerId);
  if (calendars.length === 0) return null;
  const counts = await termCounts(
    db,
    calendars.map((c) => String(c.id)),
  );
  const candidates: (CalendarCandidate & { academicYear: string | null })[] = calendars.map((c) => ({
    id: String(c.id),
    tenantId: c.tenantId,
    scopeType: String(c.scopeType ?? "LEARNER"),
    scopeId: String(c.scopeId),
    timezone: c.timezone ?? null,
    academicYear: c.academicYear ?? null,
    createdAt: c.createdAt,
    termCount: counts.get(String(c.id)) ?? 0,
  }));
  const termCal = selectTermCalendar(candidates)!;
  const breakCals = newestPerScope(candidates);
  const scopeByCal = new Map(breakCals.map((c) => [c.id, c.scopeType] as const));

  const termRows = await db
    .select()
    .from(schoolCalendarTerms)
    .where(eq(schoolCalendarTerms.calendarId, termCal.id));
  const breakRows =
    breakCals.length === 0
      ? []
      : await db
          .select()
          .from(schoolCalendarBreaks)
          .where(
            inArray(
              schoolCalendarBreaks.calendarId,
              breakCals.map((c) => c.id),
            ),
          );

  return {
    calendarId: termCal.id,
    scope: { type: termCal.scopeType, id: termCal.scopeId },
    timezone: termCal.timezone || DEFAULT_CALENDAR_TZ,
    academicYear: termCal.academicYear ?? null,
    terms: termRows
      .map((t: any) => ({
        termNumber: Number(t.termNumber),
        title: t.title ?? null,
        startDate: String(t.startDate),
        endDate: String(t.endDate),
      }))
      .sort((a: EffectiveTerm, b: EffectiveTerm) => a.startDate.localeCompare(b.startDate)),
    breaks: unionBreaks(
      breakRows.map((b: any) => ({
        id: String(b.id),
        calendarId: String(b.calendarId),
        scopeType: scopeByCal.get(String(b.calendarId)) ?? "LEARNER",
        kind: String(b.kind ?? "break"),
        name: b.name ?? null,
        startDate: String(b.startDate),
        endDate: String(b.endDate),
      })),
    ),
    breakCalendarIds: breakCals.map((c) => c.id),
    termCountByCalendar: Object.fromEntries(candidates.map((c) => [c.id, Number(c.termCount ?? 0)])),
  };
}

export interface WiderClassroomCalendar {
  calendar: typeof schoolCalendars.$inferSelect;
  terms: EffectiveTerm[];
  breaks: Array<{ kind: string; name: string | null; startDate: string; endDate: string }>;
}

/** Tenant-guarded classroom, school, and live learners' district calendars. */
async function governingClassroomCalendars(
  db: any,
  tenantId: string,
  classroomId: string,
): Promise<(typeof schoolCalendars.$inferSelect)[]> {
  const [classroom] = await db
    .select({ schoolId: classrooms.schoolId })
    .from(classrooms)
    .where(and(eq(classrooms.id, classroomId), eq(classrooms.tenantId, tenantId)));
  if (!classroom) return [];
  const districts = await db
    .selectDistinct({ districtId: learners.districtId })
    .from(classroomEnrollments)
    .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
    .where(
      and(
        eq(classroomEnrollments.classroomId, classroomId),
        isNull(classroomEnrollments.removedAt),
        eq(learners.tenantId, tenantId),
      ),
    );
  const districtIds = districts
    .map((d: { districtId: string | null }) => d.districtId)
    .filter((d: string | null): d is string => Boolean(d));
  const scopeConds = [
    and(eq(schoolCalendars.scopeType, "CLASSROOM"), eq(schoolCalendars.scopeId, classroomId)),
    and(eq(schoolCalendars.scopeType, "SCHOOL"), eq(schoolCalendars.scopeId, String(classroom.schoolId))),
  ];
  if (districtIds.length > 0) {
    scopeConds.push(and(eq(schoolCalendars.scopeType, "DISTRICT"), inArray(schoolCalendars.scopeId, districtIds)));
  }
  return await db
    .select()
    .from(schoolCalendars)
    .where(and(eq(schoolCalendars.tenantId, tenantId), or(...scopeConds)))
    .orderBy(desc(schoolCalendars.createdAt));
}

/** The classroom's governing term-calendar timezone, with the learner resolver's fallback. */
export async function classroomTimezone(db: any, tenantId: string, classroomId: string): Promise<string> {
  const rows = await governingClassroomCalendars(db, tenantId, classroomId);
  const counts = await termCounts(db, rows.map((row) => row.id));
  return selectTermCalendar(rows.map((row) => ({
    ...row,
    termCount: counts.get(row.id) ?? 0,
  })))?.timezone || DEFAULT_CALENDAR_TZ;
}

/**
 * SCHOOL/DISTRICT term calendar that a classroom calendar yields to:
 * newest per scope, SCHOOL before DISTRICT, and only rows with terms.
 * Mirrors brain-svc services/wider_calendar.py; classroom rows never win.
 */
export async function widerCalendarForClassroom(
  db: any,
  tenantId: string,
  classroomId: string,
): Promise<WiderClassroomCalendar | null> {
  const rows = (await governingClassroomCalendars(db, tenantId, classroomId))
    .filter((row) => row.scopeType !== "CLASSROOM");
  if (rows.length === 0) return null;
  const counts = await termCounts(
    db,
    rows.map((c: { id: string }) => String(c.id)),
  );
  const governing = newestPerScope(
    rows.map((c: typeof schoolCalendars.$inferSelect) => ({
      id: String(c.id),
      scopeType: String(c.scopeType),
      scopeId: String(c.scopeId),
      timezone: c.timezone ?? null,
      createdAt: c.createdAt,
      termCount: counts.get(String(c.id)) ?? 0,
    })),
  ).find((c) => Number(c.termCount ?? 0) > 0);
  if (!governing) return null;
  const calendar = rows.find((c: { id: string }) => String(c.id) === governing.id);
  if (!calendar) throw new Error("Selected governing calendar is absent from the classroom's calendars");
  const termRows = await db
    .select()
    .from(schoolCalendarTerms)
    .where(eq(schoolCalendarTerms.calendarId, governing.id));
  const breakRows = await db
    .select()
    .from(schoolCalendarBreaks)
    .where(eq(schoolCalendarBreaks.calendarId, governing.id));
  return {
    calendar,
    terms: termRows
      .map((t: any) => ({
        termNumber: Number(t.termNumber),
        title: t.title ?? null,
        startDate: String(t.startDate),
        endDate: String(t.endDate),
      }))
      .sort((a: EffectiveTerm, b: EffectiveTerm) => a.termNumber - b.termNumber),
    breaks: breakRows
      .map((b: any) => ({
        kind: String(b.kind ?? "break"),
        name: b.name ?? null,
        startDate: String(b.startDate),
        endDate: String(b.endDate),
      }))
      .sort((a: { startDate: string }, b: { startDate: string }) => a.startDate.localeCompare(b.startDate)),
  };
}

/** The learner's timezone: the term calendar's, else the most specific calendar's, else America/Chicago. */
export async function learnerTimezone(db: any, learnerId: string): Promise<string> {
  const eff = await resolveEffectiveCalendar(db, learnerId);
  return eff?.timezone ?? DEFAULT_CALENDAR_TZ;
}
