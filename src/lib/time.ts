/** Locale-aware date helpers (Intl-based; no extra deps). */

export function weekdayNarrow(iso: string, locale = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(d);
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
