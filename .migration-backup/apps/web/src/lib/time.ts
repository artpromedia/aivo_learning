/** Locale-aware date helpers (Intl-based; no extra deps). */

export function weekdayNarrow(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(d);
}

const UTC = { timeZone: "UTC" } as const;

/** "May 30, 2025" — short month, numeric day + year (UTC, deterministic). */
export function formatDate(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...UTC, month: "short", day: "numeric", year: "numeric" }).format(d);
}

/** "May 16" — short month + numeric day. */
export function monthDayShort(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...UTC, month: "short", day: "numeric" }).format(d);
}

/** "FRI" — 3-letter uppercase weekday. */
export function weekdayShort(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...UTC, weekday: "short" }).format(d).toUpperCase();
}

/** Numeric day of month, e.g. 16. */
export function dayOfMonth(iso: string): number {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 0 : d.getUTCDate();
}

/** "3:00 – 3:30 PM" — meridiem collapsed when both ends share it. */
export function formatTimeRange(
  startIso: string,
  /**
   * null when no end is recorded (GL-F05: the therapist feed used to assume
   * a 45-minute duration for every session). An open-ended session renders
   * as its start time alone rather than a fabricated range.
   */
  endIso: string | null | undefined,
  locale = "en",
): string {
  const s = new Date(startIso);
  if (Number.isNaN(s.getTime())) return "";
  if (!endIso) return formatTime(startIso, locale);
  const e = new Date(endIso);
  if (Number.isNaN(e.getTime())) return formatTime(startIso, locale);
  const fmt = (d: Date) => new Intl.DateTimeFormat(locale, { ...UTC, hour: "numeric", minute: "2-digit" }).format(d);
  const sStr = fmt(s), eStr = fmt(e);
  const period = (str: string) => str.match(/[AP]M$/i)?.[0] ?? "";
  if (period(sStr) && period(sStr) === period(eStr)) {
    return `${sStr.replace(/\s*[AP]M$/i, "")} – ${eStr}`;
  }
  return `${sStr} – ${eStr}`;
}

/** "3:00 PM" — single time. */
export function formatTime(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...UTC, hour: "numeric", minute: "2-digit" }).format(d);
}

/**
 * "May 30, 2025, 3:00 PM" — date + time in one Intl call, so the locale owns
 * the punctuation between them (UTC, deterministic like the rest of this file).
 * Used where an instant is the FACT being stated — a visibility cutoff — not
 * a caption beside a bubble.
 */
export function formatDateTime(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { ...UTC, dateStyle: "medium", timeStyle: "short" }).format(d);
}

/** "2 hours ago" / "last week" / "May 12" for older dates. */
export function relativeTime(iso: string, locale = "en"): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = then - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const MIN = 60_000;
  const HR = 3_600_000;
  const DAY = 86_400_000;
  if (abs < HR) return rtf.format(Math.round(diff / MIN), "minute");
  if (abs < DAY) return rtf.format(Math.round(diff / HR), "hour");
  if (abs < 7 * DAY) return rtf.format(Math.round(diff / DAY), "day");
  if (abs < 30 * DAY) return rtf.format(Math.round(diff / (7 * DAY)), "week");
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(then);
}
