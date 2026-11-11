/**
 * Progress-report due schedule, resolved from stored facts.
 *
 * Cadence is the compliance pack's ("with report cards"); the calendar is
 * the school's own reporting terms (`school_calendars` / `_terms`, written by
 * the calendar owners — this service only reads them). The most specific
 * calendar with terms wins: the learner's, then the school's, then the
 * district's. With none, the schedule is UNKNOWN and says so — it is never
 * reported as an empty schedule or a zero count.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { schoolCalendars, schoolCalendarTerms, spedIepVersions, spedProgressReports, type Database, type SpedIepPlanRow } from "@aivo/db";
import { computeReportSchedule, type CalendarTerm, type ReportPeriod } from "../domain/progress/report-schedule.js";

export type PlanReportSchedule =
  | { status: "ok"; cadence: "with_report_cards"; calendar: { id: string; scope: string; name: string | null; academicYear: string | null }; periods: ReportPeriod[] }
  | { status: "unavailable"; reason: "no_active_version" | "calendar_not_configured"; periods: [] };

const SCOPE_ORDER = ["LEARNER", "SCHOOL", "DISTRICT"] as const;

/** Reporting terms of the most specific calendar that has any, for one learner. */
export async function resolveReportingCalendar(
  db: Database,
  scope: { tenantId: string; learnerId: string; schoolId: string | null; districtId: string | null },
): Promise<{ calendar: { id: string; scope: string; name: string | null; academicYear: string | null }; terms: CalendarTerm[] } | null> {
  const scopeIds: Record<(typeof SCOPE_ORDER)[number], string | null> = { LEARNER: scope.learnerId, SCHOOL: scope.schoolId, DISTRICT: scope.districtId ?? scope.tenantId };
  const calendars = await db
    .select()
    .from(schoolCalendars)
    .where(and(eq(schoolCalendars.tenantId, scope.tenantId), inArray(schoolCalendars.scopeType, [...SCOPE_ORDER])))
    .orderBy(desc(schoolCalendars.updatedAt));
  for (const scopeType of SCOPE_ORDER) {
    const id = scopeIds[scopeType];
    if (!id) continue;
    for (const cal of calendars.filter((c) => c.scopeType === scopeType && c.scopeId === id)) {
      const terms = await db.select().from(schoolCalendarTerms).where(eq(schoolCalendarTerms.calendarId, cal.id));
      if (terms.length === 0) continue;
      return {
        calendar: { id: cal.id, scope: scopeType, name: cal.name ?? null, academicYear: cal.academicYear ?? null },
        terms: terms.map((t) => ({ start: String(t.startDate), end: String(t.endDate), label: t.title ?? `Term ${t.termNumber}` })),
      };
    }
  }
  return null;
}

export async function loadPlanReportSchedule(db: Database, plan: SpedIepPlanRow, todayIso: string): Promise<PlanReportSchedule> {
  if (!plan.activeVersionId) return { status: "unavailable", reason: "no_active_version", periods: [] };
  // In force since the plan's FIRST activated version — an amendment does
  // not restart the reporting obligation.
  const inForce = await db
    .select({ effectiveStart: spedIepVersions.effectiveStart, activatedAt: spedIepVersions.activatedAt })
    .from(spedIepVersions)
    .where(and(eq(spedIepVersions.planId, plan.id), inArray(spedIepVersions.state, ["active", "superseded"])));
  if (inForce.length === 0) return { status: "unavailable", reason: "no_active_version", periods: [] };
  const starts = inForce.map((v) => v.effectiveStart ?? (v.activatedAt ? v.activatedAt.toISOString().slice(0, 10) : null)).filter((d): d is string => !!d).sort();
  const resolved = await resolveReportingCalendar(db, { tenantId: plan.tenantId, learnerId: plan.learnerId, schoolId: plan.schoolId, districtId: plan.districtId });
  if (!resolved) return { status: "unavailable", reason: "calendar_not_configured", periods: [] };

  // Reports of the PLAN (any version): a period reported under the version
  // in force at the time stays reported after an amendment.
  const reports = await db
    .select({ id: spedProgressReports.id, periodStart: spedProgressReports.reportingPeriodStart, periodEnd: spedProgressReports.reportingPeriodEnd, releasedAt: spedProgressReports.releasedAt })
    .from(spedProgressReports)
    .where(and(eq(spedProgressReports.tenantId, plan.tenantId), eq(spedProgressReports.planId, plan.id)));
  const periods = computeReportSchedule({
    terms: resolved.terms,
    // The plan's own effective window when recorded.
    effectiveStart: plan.effectiveStart ?? starts[0] ?? null,
    effectiveEnd: plan.effectiveEnd ?? null,
    reports: reports.map((r) => ({ id: r.id, periodStart: String(r.periodStart), periodEnd: String(r.periodEnd), releasedAt: r.releasedAt ? r.releasedAt.toISOString() : null })),
    today: todayIso,
  });
  return { status: "ok", cadence: "with_report_cards", calendar: resolved.calendar, periods };
}
