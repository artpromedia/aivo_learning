/** Locale-aware date formatting for "last updated / reviewed" metadata. */
export function formatDate(iso: string | undefined, locale = "en"): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function isPastReviewDeadline(iso: string | undefined, now: Date = new Date()): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < now.getTime();
}
