/**
 * D2 (owner accepted the recommended default on 2026-11-15): the parent
 * calendar asks family-svc for the UTC month(s) it shows, not the newest 20
 * sessions. The month and agenda views show the cursor month; the week view
 * shows seven UTC days, which can cross into a second month.
 */
import type { CalendarEvent, Result } from "@/lib/contracts/types";

export type CalendarViewMode = "month" | "week" | "agenda";

/** `YYYY-MM` for a UTC year and zero-based month index. */
export function monthKey(y: number, m: number): string {
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The UTC months the calendar shows for this view, in order, without repeats. */
export function calendarMonthsShown(
  viewMode: CalendarViewMode,
  cursor: { y: number; m: number },
  weekStart: Date,
): string[] {
  if (viewMode !== "week") return [monthKey(cursor.y, cursor.m)];
  const last = new Date(weekStart.getTime() + 6 * 86_400_000);
  const first = monthKey(weekStart.getUTCFullYear(), weekStart.getUTCMonth());
  const second = monthKey(last.getUTCFullYear(), last.getUTCMonth());
  return first === second ? [first] : [first, second];
}

/** One result for several month reads: the first failure wins, else the events joined. */
export async function readCalendarMonths(
  months: string[],
  read: (month: string) => Promise<Result<CalendarEvent[]>>,
): Promise<Result<CalendarEvent[]>> {
  const results = await Promise.all(months.map((month) => read(month)));
  const failed = results.find((r) => r.status !== "success");
  if (failed) return failed;
  const seen = new Set<string>();
  const events: CalendarEvent[] = [];
  for (const r of results) {
    for (const e of r.data ?? []) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      events.push(e);
    }
  }
  return { status: "success", data: events };
}
