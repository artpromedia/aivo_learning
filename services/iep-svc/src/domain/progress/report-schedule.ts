/**
 * Progress-report due schedule (pure core).
 *
 * The approved cadence is "with report cards" (federal baseline pack,
 * FB-REPORTS-CADENCE): a report on annual-goal progress is owed for every
 * school reporting term the plan is in force for. The CALENDAR is therefore
 * the schedule — one period per term, clipped to the plan's effective window,
 * due on the term's last day.
 *
 * No clock reads and no I/O: `today` is supplied, so a schedule is
 * reproducible from (terms, effective window, reports, today). With no
 * calendar there is no schedule to compute — the caller reports that as
 * `calendar_not_configured`, never as "nothing due".
 */

export interface CalendarTerm {
  /** ISO date (yyyy-mm-dd), inclusive. */
  start: string;
  end: string;
  label: string;
}

export interface ReportFact {
  id: string;
  periodStart: string;
  periodEnd: string;
  releasedAt: string | null;
}

export type ReportPeriodStatus = "released" | "drafted" | "overdue" | "due_soon" | "open" | "upcoming";

export interface ReportPeriod {
  periodStart: string;
  periodEnd: string;
  label: string;
  /** The report is owed by this date (the period's last day). */
  dueOn: string;
  status: ReportPeriodStatus;
  /** The released report for the period, else the latest draft, else null. */
  reportId: string | null;
}

/** A period whose due date is within this many days is `due_soon`. */
export const REPORT_DUE_SOON_DAYS = 14;

const DAY_MS = 24 * 3600 * 1000;
const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00.000Z`);

export function computeReportSchedule(input: {
  terms: readonly CalendarTerm[];
  /** Plan's active-version effective window; an open end means "until superseded". */
  effectiveStart: string | null;
  effectiveEnd: string | null;
  reports: readonly ReportFact[];
  /** ISO date or timestamp; only the date part is used. */
  today: string;
}): ReportPeriod[] {
  const today = day(input.today);
  const windowStart = input.effectiveStart ? day(input.effectiveStart) : Number.NEGATIVE_INFINITY;
  const windowEnd = input.effectiveEnd ? day(input.effectiveEnd) : Number.POSITIVE_INFINITY;

  const periods: ReportPeriod[] = [];
  const terms = [...input.terms].filter((t) => Number.isFinite(day(t.start)) && Number.isFinite(day(t.end)) && day(t.end) >= day(t.start)).sort((a, b) => day(a.start) - day(b.start));
  for (const term of terms) {
    const start = Math.max(day(term.start), windowStart);
    const end = Math.min(day(term.end), windowEnd);
    if (end < start) continue; // the plan was not in force during this term
    const periodStart = new Date(start).toISOString().slice(0, 10);
    const periodEnd = new Date(end).toISOString().slice(0, 10);

    // A report belongs to the period its reporting-period END falls in.
    const matching = input.reports.filter((r) => day(r.periodEnd) >= start && day(r.periodEnd) <= end);
    const released = matching.filter((r) => r.releasedAt).sort((a, b) => Date.parse(b.releasedAt!) - Date.parse(a.releasedAt!))[0];
    const draft = matching.filter((r) => !r.releasedAt).sort((a, b) => day(b.periodEnd) - day(a.periodEnd))[0];

    let status: ReportPeriodStatus;
    if (released) status = "released";
    else if (today > end) status = "overdue";
    else if (draft) status = "drafted";
    else if (today >= end - REPORT_DUE_SOON_DAYS * DAY_MS) status = "due_soon";
    else if (today >= start) status = "open";
    else status = "upcoming";

    periods.push({ periodStart, periodEnd, label: term.label, dueOn: periodEnd, status, reportId: released?.id ?? draft?.id ?? null });
  }
  return periods;
}

/** Periods that need someone's attention now: owed and past due, or due within the window with no release. */
export function reportPeriodsNeedingAction(periods: readonly ReportPeriod[]): ReportPeriod[] {
  return periods.filter((p) => p.status === "overdue" || p.status === "due_soon" || p.status === "drafted");
}
