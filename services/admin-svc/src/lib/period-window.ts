/**
 * Period-window resolution for the customer overview endpoints (SPEC §8,
 * Round 2). Fixed windows (7d/30d/90d) resolve locally; "term" and "year"
 * resolve against the tenant's REAL dated school-calendar terms
 * (`school_calendars` × `school_calendar_terms`, written by the pacing
 * domain). Calendars are learner-scoped today, so the tenant-level window
 * is the MODAL current term across the tenant's calendars — the one most
 * of the school is actually in. No current term (or no calendar at all) is
 * an HONEST non-resolution: the caller keeps its fixed fallback window and
 * the response says why, instead of fabricating a term.
 */
import { and, eq, gte, lte } from "drizzle-orm";
import { schoolCalendars, schoolCalendarTerms } from "@aivo/db";

const DAY_MS = 86_400_000;
const FIXED_WINDOWS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };
/** Trend arrays are per-day — cap a resolved year window at one leap year. */
const MAX_WINDOW_DAYS = 366;

export interface ResolvedPeriod {
  requested: string;
  resolved: boolean;
  windowDays: number;
  source: "fixed" | "school_calendar_terms";
  termStart?: string;
  termEnd?: string;
  academicYear?: string | null;
  reasonCode?: "no_term_calendar" | "no_current_term" | "calendar_unreadable";
}

/** Inclusive day count from a YYYY-MM-DD start to `now`, clamped to sane bounds. */
function daysSince(startDate: string, now: Date): number {
  const start = new Date(`${startDate}T00:00:00Z`);
  const days = Math.floor((now.getTime() - start.getTime()) / DAY_MS) + 1;
  return Math.min(MAX_WINDOW_DAYS, Math.max(1, days));
}

export async function resolvePeriodWindow(
  db: any,
  tenantId: string,
  rawPeriod: string | undefined,
  fallbackDays: number,
  now: Date = new Date(),
): Promise<ResolvedPeriod> {
  const period = rawPeriod ?? "";
  if (FIXED_WINDOWS[period]) {
    return { requested: period, resolved: true, windowDays: FIXED_WINDOWS[period], source: "fixed" };
  }
  if (period !== "term" && period !== "year") {
    // Absent/unknown value — the route's default window, honestly labeled.
    return { requested: period || "default", resolved: true, windowDays: fallbackDays, source: "fixed" };
  }

  const fallback = (reasonCode: ResolvedPeriod["reasonCode"]): ResolvedPeriod => ({
    requested: period,
    resolved: false,
    windowDays: fallbackDays,
    source: "school_calendar_terms",
    reasonCode,
  });

  const today = now.toISOString().slice(0, 10);
  let current: Array<{ startDate: string; endDate: string; academicYear: string | null; calendarId: string }>;
  try {
    current = await db
      .select({
        startDate: schoolCalendarTerms.startDate,
        endDate: schoolCalendarTerms.endDate,
        academicYear: schoolCalendars.academicYear,
        calendarId: schoolCalendars.id,
      })
      .from(schoolCalendarTerms)
      .innerJoin(schoolCalendars, eq(schoolCalendarTerms.calendarId, schoolCalendars.id))
      .where(
        and(
          eq(schoolCalendars.tenantId, tenantId),
          lte(schoolCalendarTerms.startDate, today),
          gte(schoolCalendarTerms.endDate, today),
        ),
      );
  } catch {
    // Unreadable ≠ not configured — the caller's provenance keeps the
    // distinction (data-truth rule: a failed read never becomes a state).
    return fallback("calendar_unreadable");
  }

  if (current.length === 0) {
    try {
      const [anyTerm] = await db
        .select({ id: schoolCalendarTerms.id })
        .from(schoolCalendarTerms)
        .innerJoin(schoolCalendars, eq(schoolCalendarTerms.calendarId, schoolCalendars.id))
        .where(eq(schoolCalendars.tenantId, tenantId))
        .limit(1);
      return fallback(anyTerm ? "no_current_term" : "no_term_calendar");
    } catch {
      return fallback("calendar_unreadable");
    }
  }

  // Modal current term (start|end pair shared by the most calendars).
  const tally = new Map<string, { count: number; startDate: string; endDate: string; academicYear: string | null }>();
  for (const row of current) {
    const key = `${row.startDate}|${row.endDate}`;
    const entry = tally.get(key) ?? { count: 0, startDate: row.startDate, endDate: row.endDate, academicYear: row.academicYear };
    entry.count += 1;
    if (!entry.academicYear && row.academicYear) entry.academicYear = row.academicYear;
    tally.set(key, entry);
  }
  const modal = [...tally.values()].sort(
    (a, b) => b.count - a.count || a.startDate.localeCompare(b.startDate),
  )[0];

  if (period === "term") {
    return {
      requested: period,
      resolved: true,
      windowDays: daysSince(modal.startDate, now),
      source: "school_calendar_terms",
      termStart: modal.startDate,
      termEnd: modal.endDate,
      academicYear: modal.academicYear ?? null,
    };
  }

  // year: earliest term start across the calendars that are IN a term today
  // (the school year those calendars describe), through today.
  const currentCalendarIds = new Set(current.map((r) => r.calendarId));
  let yearStart = modal.startDate;
  let yearEnd = modal.endDate;
  try {
    const allTerms: Array<{ startDate: string; endDate: string; calendarId: string }> = await db
      .select({
        startDate: schoolCalendarTerms.startDate,
        endDate: schoolCalendarTerms.endDate,
        calendarId: schoolCalendars.id,
      })
      .from(schoolCalendarTerms)
      .innerJoin(schoolCalendars, eq(schoolCalendarTerms.calendarId, schoolCalendars.id))
      .where(and(eq(schoolCalendars.tenantId, tenantId), lte(schoolCalendarTerms.startDate, today)));
    for (const t of allTerms) {
      if (!currentCalendarIds.has(t.calendarId)) continue;
      if (t.startDate < yearStart) yearStart = t.startDate;
      if (t.endDate > yearEnd) yearEnd = t.endDate;
    }
  } catch {
    /* modal term bounds remain — still a real window */
  }
  return {
    requested: period,
    resolved: true,
    windowDays: daysSince(yearStart, now),
    source: "school_calendar_terms",
    termStart: yearStart,
    termEnd: yearEnd,
    academicYear: modal.academicYear ?? null,
  };
}
