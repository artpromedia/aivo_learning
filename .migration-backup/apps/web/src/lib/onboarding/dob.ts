/**
 * Date-of-birth entry for the add-learner screens (web and mobile).
 *
 * Three labelled fields (day, month name, year) in the locale's own order,
 * composed into the `YYYY-MM-DD` calendar date the server validates with the
 * same @aivo/grade-placement rule. No `Date` is built from the birthday, so
 * there is no time-zone day shift.
 */
import { parseDateOfBirth, type DobProblem } from "@aivo/grade-placement";
import { EXACT_GRADES, isExactGrade, type ExactGrade } from "./exact-grade";

export type { DobProblem };

export type DobPart = "day" | "month" | "year";

export interface DobFields {
  day: string;
  /** "1"–"12", or "" before a month is chosen. */
  month: string;
  year: string;
}

export type DobState =
  | { kind: "empty" }
  | { kind: "incomplete" }
  | { kind: "invalid"; detail: DobProblem }
  | { kind: "ok"; dateOfBirth: string; ageYears: number };

const FALLBACK_ORDER: DobPart[] = ["month", "day", "year"];
// 22 November: day and month can't be confused when reading the parts back.
const SAMPLE = Date.UTC(2000, 10, 22);

/** The order the locale writes a full date in, for example day–month–year in French. */
export function dobFieldOrder(locale: string): DobPart[] {
  try {
    const order = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
      .formatToParts(SAMPLE)
      .map((p) => p.type)
      .filter((t): t is DobPart => t === "day" || t === "month" || t === "year");
    return order.length === 3 && new Set(order).size === 3 ? order : FALLBACK_ORDER;
  } catch {
    return FALLBACK_ORDER;
  }
}

/** Month names in the locale, January first. */
export function dobMonthNames(locale: string): string[] {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  } catch {
    fmt = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
  }
  return Array.from({ length: 12 }, (_, i) => fmt.format(Date.UTC(2000, i, 15)));
}

const DIGITS = /^\d+$/;

/** Reads the three fields; `today` (`YYYY-MM-DD`) is for tests. */
export function readDob(fields: DobFields, today?: string): DobState {
  const day = fields.day.trim();
  const month = fields.month.trim();
  const year = fields.year.trim();
  if (!day && !month && !year) return { kind: "empty" };
  if ((day && !DIGITS.test(day)) || (year && !DIGITS.test(year)) || (month && !DIGITS.test(month))) {
    return { kind: "invalid", detail: "not_a_date" };
  }
  if (!day || !month || year.length < 4) return { kind: "incomplete" };
  const iso = `${year.padStart(4, "0")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const parsed = parseDateOfBirth(iso, today ? { today } : undefined);
  return parsed.ok
    ? { kind: "ok", dateOfBirth: parsed.dateOfBirth, ageYears: parsed.ageYears }
    : { kind: "invalid", detail: parsed.detail };
}

/** How many grades apart two exact grades are (PreK to K is 1). */
export function gradeDistance(a: ExactGrade, b: ExactGrade): number {
  return Math.abs(EXACT_GRADES.indexOf(a) - EXACT_GRADES.indexOf(b));
}

/** The grades a suggestion offers: the suggested grade first, then any exact alternatives. */
export function suggestionChoices(s: { suggestedGrade: string; alternatives: readonly string[] }): ExactGrade[] {
  const out: ExactGrade[] = [];
  for (const g of [s.suggestedGrade, ...s.alternatives]) if (isExactGrade(g) && !out.includes(g)) out.push(g);
  return out;
}

/** A choice more than one grade from the suggestion gets the gentle note; it is never blocked. */
export function isFarFromSuggestion(grade: ExactGrade | "" | null, suggested: string | null | undefined): boolean {
  return !!grade && isExactGrade(suggested) && gradeDistance(grade, suggested) > 1;
}
