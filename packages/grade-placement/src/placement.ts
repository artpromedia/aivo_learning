/**
 * Grade placement from a date of birth: validation, the suggested grade for
 * the current school year, the grade source recorded at onboarding, and the
 * yearly move-up. Pure and deterministic: every function takes `today`
 * explicitly or derives it from the injected clock.
 *
 * Privacy: callers pass a date of birth in and get an AGE BAND out for
 * anything that leaves the service (AI providers, analytics, logs). Nothing
 * here logs.
 */
import { ageYearsOn, compareDates, daysBetween, daysInMonth, formatCalendarDate, isLeapYear, parseCalendarDate, todayUtc, type CalendarDate } from "./dates.js";
import { CUTOFF_TABLE_VERSION, cutoffFor, type CutoffRow } from "./cutoffs.js";
import { US_ZIP3_TABLE_VERSION } from "./data/us-zip3-states.js";
import {
  GRADES_IN_LEGACY_BAND,
  classifyGradeInput,
  gradeFromIndex,
  gradeIndex,
  toStoredGradeLevel,
  type ExactGrade,
} from "./grades.js";
import { resolveLocation, type LocationInput } from "./location.js";

export const GRADE_RULE_VERSION = `grade-placement/1+${CUTOFF_TABLE_VERSION}+${US_ZIP3_TABLE_VERSION}`;

/** Accepted age range on the day of the request (PreK through the ADULT transition band). */
export const DEFAULT_AGE_RANGE = { min: 2, max: 22 } as const;

/** School year Y starts on this month-day (configurable per call). */
export const DEFAULT_SCHOOL_YEAR_START = "08-01";

/** Birthdays this close to the cutoff get both likely grades. */
export const NEAR_CUTOFF_DAYS = 30;

export type DobProblem = "format" | "not_a_date" | "in_future" | "too_young" | "too_old";

export interface PlacementOptions {
  /** `YYYY-MM-DD`; defaults to today in UTC. */
  today?: string;
  /** `MM-DD`; defaults to DEFAULT_SCHOOL_YEAR_START. */
  schoolYearStart?: string;
  minAge?: number;
  maxAge?: number;
}

function resolveToday(opts?: PlacementOptions): CalendarDate {
  const parsed = parseCalendarDate(opts?.today ?? todayUtc());
  if (!parsed.ok) throw new Error("grade-placement: invalid `today`");
  return parsed.date;
}

/** Validates a date of birth: a real date, not in the future, age within range. */
export function parseDateOfBirth(
  raw: unknown,
  opts?: PlacementOptions,
): { ok: true; dateOfBirth: string; ageYears: number } | { ok: false; detail: DobProblem } {
  const parsed = parseCalendarDate(raw);
  if (!parsed.ok) return parsed;
  const today = resolveToday(opts);
  if (compareDates(parsed.date, today) > 0) return { ok: false, detail: "in_future" };
  const age = ageYearsOn(parsed.date, today);
  if (age < (opts?.minAge ?? DEFAULT_AGE_RANGE.min)) return { ok: false, detail: "too_young" };
  if (age > (opts?.maxAge ?? DEFAULT_AGE_RANGE.max)) return { ok: false, detail: "too_old" };
  return { ok: true, dateOfBirth: formatCalendarDate(parsed.date), ageYears: age };
}

export interface SchoolYear {
  /** Calendar year the school year starts in. */
  startYear: number;
  /** `2026-27`. */
  label: string;
}

export function schoolYearFor(today: string, schoolYearStart: string = DEFAULT_SCHOOL_YEAR_START): SchoolYear {
  const t = parseCalendarDate(today);
  if (!t.ok) throw new Error("grade-placement: invalid date for schoolYearFor");
  const [sm, sd] = schoolYearStart.split("-").map(Number);
  const started = t.date.m > sm || (t.date.m === sm && t.date.d >= sd);
  const startYear = started ? t.date.y : t.date.y - 1;
  return { startYear, label: `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}` };
}

/** Presentation age band (the look follows age; content follows grade). */
export type AgeBand = "prek2" | "g35" | "g68" | "g912";

export function ageBandForAge(ageYears: number): AgeBand {
  if (ageYears <= 7) return "prek2";
  if (ageYears <= 10) return "g35";
  if (ageYears <= 13) return "g68";
  return "g912";
}

export function isUnder13(dateOfBirth: string, today?: string): boolean {
  const dob = parseCalendarDate(dateOfBirth);
  if (!dob.ok) return true; // unknown age is treated as a child (safe default)
  return ageYearsOn(dob.date, resolveToday({ today })) < 13;
}

export function isMinor(dateOfBirth: string, today?: string): boolean {
  const dob = parseCalendarDate(dateOfBirth);
  if (!dob.ok) return true;
  return ageYearsOn(dob.date, resolveToday({ today })) < 18;
}

export type Confidence = "cutoff_rule" | "near_cutoff" | "default_rule";

export interface GradeSuggestion {
  /** Null never: a child younger than PreK is offered PreK with `reason: "too_young"`. */
  suggestedGrade: ExactGrade;
  alternatives: Array<ExactGrade | "transition">;
  confidence: Confidence;
  reason?: "too_young" | "past_grade_12";
  ageYears: number;
  ageBand: AgeBand;
  schoolYear: string;
  ruleVersion: string;
  cutoff: {
    jurisdiction: string;
    /** `YYYY-MM-DD` cutoff date for this school year. */
    date: string;
    kindergartenEntryAge: number;
    source: string | null;
    reviewBy: string | null;
    /** A source says districts here may use a different date: the parent is asked once. */
    districtMayVary: boolean;
  };
}

/** The cutoff date that governs entry in the school year starting `startYear`. */
function cutoffDateIn(row: CutoffRow, startYear: number, schoolYearStart: string): CalendarDate {
  const [cm, cd] = row.cutoff.split("-").map(Number);
  const [sm] = schoolYearStart.split("-").map(Number);
  // A cutoff in the first half of the calendar year (for example 1 January)
  // falls inside the school year that started the previous autumn.
  const year = cm >= Math.min(sm, 7) ? startYear : startYear + 1;
  const d = cm === 2 && cd === 29 ? 28 : cd;
  return { y: year, m: cm, d };
}

/**
 * The expected grade for the current school year: the child's age on the
 * jurisdiction's cutoff date. Age equal to the kindergarten entry age is K;
 * one year older is grade 1; and so on. Ages 3 and 4 below entry are PreK.
 */
export function suggestGrade(
  input: { dateOfBirth: string; location?: LocationInput | null },
  opts?: PlacementOptions,
): { ok: true; suggestion: GradeSuggestion } | { ok: false; code: "INVALID_DATE_OF_BIRTH"; detail: DobProblem } | { ok: false; code: "INVALID_LOCATION"; detail: string } {
  const dob = parseDateOfBirth(input.dateOfBirth, opts);
  if (!dob.ok) return { ok: false, code: "INVALID_DATE_OF_BIRTH", detail: dob.detail };
  const loc = resolveLocation(input.location ?? null);
  if (!loc.ok) return { ok: false, code: "INVALID_LOCATION", detail: loc.detail };

  const today = resolveToday(opts);
  const schoolYearStart = opts?.schoolYearStart ?? DEFAULT_SCHOOL_YEAR_START;
  const year = schoolYearFor(formatCalendarDate(today), schoolYearStart);
  const { row, cited } = cutoffFor(loc.jurisdiction);
  const cutoffDate = cutoffDateIn(row, year.startYear, schoolYearStart);
  const birth = parseCalendarDate(dob.dateOfBirth);
  if (!birth.ok) throw new Error("unreachable");

  const ageAtCutoff = ageYearsOn(birth.date, cutoffDate);
  const index = ageAtCutoff - row.kindergartenEntryAge;

  let suggestedGrade: ExactGrade;
  let reason: GradeSuggestion["reason"];
  const alternatives: GradeSuggestion["alternatives"] = [];
  if (index < -2) {
    suggestedGrade = "PreK";
    reason = "too_young";
  } else if (index > 12) {
    suggestedGrade = "12";
    reason = "past_grade_12";
    alternatives.push("transition");
  } else {
    suggestedGrade = gradeFromIndex(index);
  }

  // Near the cutoff: the birthday in the cutoff's year, within 30 days.
  let near = false;
  if (!reason) {
    // The birthday nearest the cutoff, looking one year either side, so a
    // 20 December birthday is 12 days from a 1 January cutoff.
    const birthdayIn = (y: number): CalendarDate =>
      birth.date.m === 2 && birth.date.d === 29 && !isLeapYear(y) ? { y, m: 3, d: 1 } : { y, m: birth.date.m, d: birth.date.d };
    const distance = [cutoffDate.y - 1, cutoffDate.y, cutoffDate.y + 1]
      .map((y) => daysBetween(cutoffDate, birthdayIn(y)))
      .reduce((best, d) => (Math.abs(d) < Math.abs(best) ? d : best));
    if (Math.abs(distance) <= NEAR_CUTOFF_DAYS) {
      near = true;
      // On or before the cutoff the child just made the older grade; after it,
      // they just missed it. Offer the other side.
      const other = distance <= 0 ? index - 1 : index + 1;
      if (other >= -1 && other <= 12 && gradeFromIndex(other) !== suggestedGrade) alternatives.push(gradeFromIndex(other));
    }
  }

  const confidence: Confidence = !cited ? "default_rule" : near ? "near_cutoff" : "cutoff_rule";
  return {
    ok: true,
    suggestion: {
      suggestedGrade,
      alternatives,
      confidence,
      ...(reason ? { reason } : {}),
      ageYears: dob.ageYears,
      ageBand: ageBandForAge(dob.ageYears),
      schoolYear: year.label,
      ruleVersion: GRADE_RULE_VERSION,
      cutoff: {
        jurisdiction: row.jurisdiction,
        date: formatCalendarDate(cutoffDate),
        kindergartenEntryAge: row.kindergartenEntryAge,
        source: row.source,
        reviewBy: row.reviewBy,
        districtMayVary: cited && row.districtMayVary === true,
      },
    },
  };
}

export type GradeSource =
  | "suggested_auto"
  | "suggested_confirmed"
  | "parent_selected"
  | "parent_override"
  | "legacy_band"
  | "legacy_default";

export type GradeResolutionError =
  | { code: "INVALID_DATE_OF_BIRTH"; detail: DobProblem }
  | { code: "INVALID_LOCATION"; detail: string }
  | { code: "INVALID_GRADE" }
  | { code: "GRADE_RANGE_NOT_ACCEPTED"; detail: string }
  | { code: "GRADE_OR_DOB_REQUIRED" };

export interface GradeResolution {
  /** Stored spelling: `PreK`, `K`, `Grade 6`. */
  gradeLevel: string;
  grade: ExactGrade;
  gradeSource: GradeSource;
  schoolYear: string;
  ruleVersion: string;
  /** Normalized `YYYY-MM-DD`, when given. */
  dateOfBirth: string | null;
  suggestion: GradeSuggestion | null;
  needsGradeConfirmation: boolean;
  needsDateOfBirth: boolean;
}

/**
 * The grade stored when a learner is created. No path stores a guessed
 * grade: a date of birth selects the grade automatically from the cutoff
 * (`suggested_auto`); a parent's exact grade is kept as given and labelled
 * against the suggestion; a legacy band keeps its lowest grade and asks the
 * parent once; nothing at all is refused.
 */
export function resolveGradeForCreate(
  input: { dateOfBirth?: unknown; grade?: unknown; location?: LocationInput | null },
  opts?: PlacementOptions,
): { ok: true; value: GradeResolution } | { ok: false; error: GradeResolutionError } {
  const today = formatCalendarDate(resolveToday(opts));
  const schoolYear = schoolYearFor(today, opts?.schoolYearStart).label;
  const gradeInput = classifyGradeInput(input.grade);
  if (gradeInput.kind === "invalid") return { ok: false, error: { code: "INVALID_GRADE" } };
  if (gradeInput.kind === "range_not_accepted") {
    return { ok: false, error: { code: "GRADE_RANGE_NOT_ACCEPTED", detail: gradeInput.code } };
  }

  const hasDob = input.dateOfBirth !== undefined && input.dateOfBirth !== null && input.dateOfBirth !== "";
  let suggestion: GradeSuggestion | null = null;
  let dateOfBirth: string | null = null;
  if (hasDob) {
    const s = suggestGrade({ dateOfBirth: input.dateOfBirth as string, location: input.location ?? null }, opts);
    if (!s.ok) return { ok: false, error: s.code === "INVALID_DATE_OF_BIRTH" ? { code: s.code, detail: s.detail } : { code: "INVALID_LOCATION", detail: s.detail } };
    suggestion = s.suggestion;
    const parsed = parseDateOfBirth(input.dateOfBirth, opts);
    dateOfBirth = parsed.ok ? parsed.dateOfBirth : null;
  } else if (input.location) {
    const loc = resolveLocation(input.location);
    if (!loc.ok) return { ok: false, error: { code: "INVALID_LOCATION", detail: loc.detail } };
  }

  const base = { schoolYear, ruleVersion: GRADE_RULE_VERSION, dateOfBirth, suggestion };

  if (gradeInput.kind === "exact") {
    const grade = gradeInput.grade;
    if (!suggestion) {
      return { ok: true, value: { ...base, grade, gradeLevel: toStoredGradeLevel(grade), gradeSource: "parent_selected", needsGradeConfirmation: false, needsDateOfBirth: true } };
    }
    const distance = Math.abs(gradeIndex(grade) - gradeIndex(suggestion.suggestedGrade));
    const isAlternative = suggestion.alternatives.includes(grade);
    const gradeSource: GradeSource =
      grade === suggestion.suggestedGrade ? "suggested_confirmed" : distance <= 1 || isAlternative ? "parent_selected" : "parent_override";
    return { ok: true, value: { ...base, grade, gradeLevel: toStoredGradeLevel(grade), gradeSource, needsGradeConfirmation: false, needsDateOfBirth: false } };
  }

  if (suggestion) {
    // A date of birth (with no grade, or with a legacy band) selects the grade.
    const grade = suggestion.suggestedGrade;
    return {
      ok: true,
      value: {
        ...base,
        grade,
        gradeLevel: toStoredGradeLevel(grade),
        gradeSource: "suggested_auto",
        needsGradeConfirmation:
          suggestion.confidence !== "cutoff_rule" || suggestion.reason !== undefined || suggestion.cutoff.districtMayVary,
        needsDateOfBirth: false,
      },
    };
  }

  if (gradeInput.kind === "legacy_band") {
    const grade = GRADES_IN_LEGACY_BAND[gradeInput.band][0];
    return { ok: true, value: { ...base, grade, gradeLevel: toStoredGradeLevel(grade), gradeSource: "legacy_band", needsGradeConfirmation: true, needsDateOfBirth: true } };
  }

  return { ok: false, error: { code: "GRADE_OR_DOB_REQUIRED" } };
}

/**
 * Next school year's grade. Keeps the child's offset from the age-expected
 * grade when the date of birth is known; otherwise moves up one grade. Stops
 * at 12 (the caller flags the transition track instead).
 */
export function nextSchoolYearGrade(input: {
  current: ExactGrade;
  dateOfBirth?: string | null;
  location?: LocationInput | null;
  /** First day of the NEW school year, `YYYY-MM-DD`. */
  newSchoolYearStartsOn: string;
  schoolYearStart?: string;
}): { grade: ExactGrade; offset: number | null; atTop: boolean } {
  const atTop = input.current === "12";
  if (atTop) return { grade: "12", offset: null, atTop: true };
  if (input.dateOfBirth) {
    const opts = { schoolYearStart: input.schoolYearStart, minAge: 0, maxAge: 120 };
    const dayBefore = (() => {
      const p = parseCalendarDate(input.newSchoolYearStartsOn);
      if (!p.ok) throw new Error("grade-placement: invalid newSchoolYearStartsOn");
      const { y, m, d } = p.date;
      if (d > 1) return formatCalendarDate({ y, m, d: d - 1 });
      const pm = m === 1 ? 12 : m - 1;
      const py = m === 1 ? y - 1 : y;
      return formatCalendarDate({ y: py, m: pm, d: daysInMonth(py, pm) });
    })();
    const before = suggestGrade({ dateOfBirth: input.dateOfBirth, location: input.location }, { ...opts, today: dayBefore });
    const after = suggestGrade({ dateOfBirth: input.dateOfBirth, location: input.location }, { ...opts, today: input.newSchoolYearStartsOn });
    if (before.ok && after.ok) {
      const offset = gradeIndex(input.current) - gradeIndex(before.suggestion.suggestedGrade);
      const target = Math.max(-1, Math.min(12, gradeIndex(after.suggestion.suggestedGrade) + offset));
      // Never move a child down a grade at rollover.
      const grade = gradeFromIndex(Math.max(target, gradeIndex(input.current)));
      return { grade, offset, atTop: false };
    }
  }
  return { grade: gradeFromIndex(gradeIndex(input.current) + 1), offset: null, atTop: false };
}
