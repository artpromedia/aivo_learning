/**
 * Calendar dates as `YYYY-MM-DD` strings, with integer arithmetic only.
 *
 * A child's date of birth is a calendar date with no time or time zone. Going
 * through `Date` is how "2018-06-15" became the 14th in US time zones, so
 * nothing here constructs a `Date` from a date of birth.
 */

export interface CalendarDate {
  y: number;
  m: number;
  d: number;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
}

/** Parse `YYYY-MM-DD`; "format" when the shape is wrong, "not_a_date" when the day does not exist. */
export function parseCalendarDate(raw: unknown): { ok: true; date: CalendarDate } | { ok: false; detail: "format" | "not_a_date" } {
  if (typeof raw !== "string") return { ok: false, detail: "format" };
  const match = ISO_DATE.exec(raw.trim());
  if (!match) return { ok: false, detail: "format" };
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1900 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return { ok: false, detail: "not_a_date" };
  return { ok: true, date: { y, m, d } };
}

export function formatCalendarDate({ y, m, d }: CalendarDate): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

/** Today's calendar date in UTC (callers pass `today` explicitly in tests). */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Completed years of age on `on`. A 29 February birthday is treated as
 * falling on 1 March in common years, so the child turns a year older on
 * 1 March. This is the conservative choice (never older than the calendar
 * allows) and is the same in every jurisdiction table.
 */
export function ageYearsOn(dob: CalendarDate, on: CalendarDate): number {
  let years = on.y - dob.y;
  let bm = dob.m;
  let bd = dob.d;
  if (bm === 2 && bd === 29 && !isLeapYear(on.y)) {
    bm = 3;
    bd = 1;
  }
  if (on.m < bm || (on.m === bm && on.d < bd)) years -= 1;
  return years;
}

/** Day number within the year (1-based), for distance between month-days. */
export function dayOfYear({ y, m, d }: CalendarDate): number {
  let n = d;
  for (let month = 1; month < m; month++) n += daysInMonth(y, month);
  return n;
}

/** Signed whole days from `a` to `b` (b - a). */
export function daysBetween(a: CalendarDate, b: CalendarDate): number {
  const toDays = (x: CalendarDate) => {
    let days = 0;
    for (let year = 1900; year < x.y; year++) days += isLeapYear(year) ? 366 : 365;
    return days + dayOfYear(x);
  };
  return toDays(b) - toDays(a);
}
