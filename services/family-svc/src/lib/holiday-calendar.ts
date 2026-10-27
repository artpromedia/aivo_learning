/**
 * BX08 — the learner's EFFECTIVE calendar, family-svc's import path.
 *
 * FX08 §5.1 moved the module, unchanged, to `@aivo/db`
 * (`packages/db/src/effective-calendar.ts`) so learning-svc's break mode and
 * class-break read use the same rule as the holiday lifecycle job. This file
 * re-exports every name it used to declare, so its callers
 * (`routes/holiday-plans.ts`, `lib/holiday-proposer.ts`,
 * `lib/planning-assistant/tools-teacher.ts`, the bx08 suite) are unchanged.
 *
 * The rules are documented beside the code in `@aivo/db`: it is the twin of
 * brain-svc `calendar_resolution.py` (terms and timezone from the most
 * specific governing calendar with terms; breaks the union across the newest
 * calendar of every governing scope), and `widerCalendarForClassroom` follows
 * brain-svc `services/wider_calendar.py`: `select_wider_calendar` over
 * `wider_calendar_rows` / `classroom_wider_calendar`.
 */
export {
  CALENDAR_SCOPE_PRECEDENCE,
  DEFAULT_CALENDAR_TZ,
  breakCovering,
  firstSchoolDayAfter,
  governingCalendarsFor,
  learnerTimezone,
  newestPerScope,
  plusDaysIso,
  resolveEffectiveCalendar,
  selectEffectiveCalendar,
  selectTermCalendar,
  todayInTimezone,
  unionBreaks,
  weekdayCount,
  widerCalendarForClassroom,
} from "@aivo/db";
export type {
  CalendarCandidate,
  EffectiveBreak,
  EffectiveCalendar,
  EffectiveTerm,
  WiderClassroomCalendar,
} from "@aivo/db";
