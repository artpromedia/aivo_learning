/**
 * Locale-aware value formatting for the admin surface — dates and byte sizes come from
 * `Intl` with the contract's region-qualified tags, never from hand-rolled English units.
 */
import { DEFAULT_LOCALE, LOCALES, isSupportedLocale } from "@aivo/i18n-contract";

function intlTag(locale: string, kind: "date" | "number"): string {
  const tag = isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
  return kind === "date" ? LOCALES[tag].dateLocale : LOCALES[tag].numberLocale;
}

/** Format an ISO timestamp as a medium date in the viewer's locale ("Aug 29, 2026"). */
export function formatDate(locale: string, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat(intlTag(locale, "date"), { dateStyle: "medium" }).format(d);
}

/** Format a byte count with locale-correct digits, separators, and unit names. */
export function formatBytes(locale: string, bytes: number): string {
  const tag = intlTag(locale, "number");
  if (bytes >= 1024 * 1024) {
    return new Intl.NumberFormat(tag, { style: "unit", unit: "megabyte", maximumFractionDigits: 1 }).format(bytes / (1024 * 1024));
  }
  if (bytes >= 1024) {
    return new Intl.NumberFormat(tag, { style: "unit", unit: "kilobyte", maximumFractionDigits: 0 }).format(bytes / 1024);
  }
  return new Intl.NumberFormat(tag, { style: "unit", unit: "byte", maximumFractionDigits: 0 }).format(bytes);
}
