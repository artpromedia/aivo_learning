/**
 * IDEA timeline engine (pure domain core).
 *
 * Evaluates a compliance pack's timeline rules over the discrete IDEA event
 * log: an event matching a rule's `startEvent` opens a deadline; an event
 * matching its `dueEvent` (for the same learner, after the start) satisfies
 * it. Day math honors calendar vs school days; school calendars are supplied
 * by the caller (no I/O here). State overlays change rules by activating a
 * new pack version — never by a code change in this module.
 */

import type { IdeaEvent } from "@aivo/iep-contracts";
import type { IdeaEventType } from "@aivo/iep-contracts";

export interface TimelineRule {
  ruleId: string;
  layer: "federal_baseline" | "state_required" | "district_policy" | "recommended_practice";
  description: string;
  startEvent: IdeaEventType;
  dueEvent: IdeaEventType;
  days: number;
  calendar: "calendar" | "school";
  /** Event types that pause the clock while "open" (e.g. consent wait). */
  pausedBy?: { start: IdeaEventType; end: IdeaEventType }[];
  severity: "blocking" | "required" | "advisory";
}

export interface SchoolCalendar {
  /** Instructional days as YYYY-MM-DD strings (set membership = school day). */
  isSchoolDay(date: string): boolean;
}

export interface OpenDeadline {
  ruleId: string;
  layer: TimelineRule["layer"];
  description: string;
  startedByEventId: string;
  startedAt: string;
  dueDate: string; // YYYY-MM-DD
  severity: TimelineRule["severity"];
  daysRemaining: number;
  overdue: boolean;
}

export interface SatisfiedDeadline {
  ruleId: string;
  startedByEventId: string;
  satisfiedByEventId: string;
  dueDate: string;
  satisfiedAt: string;
  onTime: boolean;
}

export interface TimelineEvaluation {
  open: OpenDeadline[];
  satisfied: SatisfiedDeadline[];
}

const DAY_MS = 24 * 3600 * 1000;

function toDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Add N calendar or school days to a start timestamp (due end-of-day). */
export function computeDueDate(
  startedAt: string,
  days: number,
  calendar: "calendar" | "school",
  schoolCalendar?: SchoolCalendar,
): string {
  const startMs = Date.parse(startedAt);
  if (calendar === "calendar" || !schoolCalendar) {
    return toDateString(startMs + days * DAY_MS);
  }
  let remaining = days;
  let cursor = startMs;
  // Bounded walk: a school year has >=170 instructional days; the 3x+30
  // ceiling guards against a degenerate calendar with no school days.
  const limit = days * 3 + 366;
  for (let i = 0; i < limit && remaining > 0; i++) {
    cursor += DAY_MS;
    if (schoolCalendar.isSchoolDay(toDateString(cursor))) remaining--;
  }
  return toDateString(cursor);
}

/**
 * Evaluate all rules over one learner's event log. Events must belong to a
 * single learner (the caller scopes); order is by `occurredAt`.
 */
export function evaluateTimeline(
  rules: TimelineRule[],
  events: IdeaEvent[],
  asOf: string,
  schoolCalendar?: SchoolCalendar,
): TimelineEvaluation {
  const sorted = [...events].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const asOfMs = Date.parse(asOf);
  const open: OpenDeadline[] = [];
  const satisfied: SatisfiedDeadline[] = [];

  for (const rule of rules) {
    // Each start event opens its own deadline instance; the first later due
    // event satisfies the earliest unsatisfied instance (FIFO pairing).
    const starts = sorted.filter((e) => e.eventType === rule.startEvent);
    const dues = sorted.filter((e) => e.eventType === rule.dueEvent);
    const consumed = new Set<string>();

    for (const start of starts) {
      const startMs = Date.parse(start.occurredAt);
      const pausedDays = countPausedDays(rule, sorted, startMs, asOfMs);
      const dueDate = computeDueDate(
        start.occurredAt,
        rule.days + pausedDays,
        rule.calendar,
        schoolCalendar,
      );
      const match = dues.find((d) => !consumed.has(d.id) && Date.parse(d.occurredAt) >= startMs);
      if (match) {
        consumed.add(match.id);
        satisfied.push({
          ruleId: rule.ruleId,
          startedByEventId: start.id,
          satisfiedByEventId: match.id,
          dueDate,
          satisfiedAt: match.occurredAt,
          onTime: match.occurredAt.slice(0, 10) <= dueDate,
        });
      } else {
        const dueMs = Date.parse(dueDate) + DAY_MS; // due through end of day
        open.push({
          ruleId: rule.ruleId,
          layer: rule.layer,
          description: rule.description,
          startedByEventId: start.id,
          startedAt: start.occurredAt,
          dueDate,
          severity: rule.severity,
          daysRemaining: Math.floor((dueMs - asOfMs) / DAY_MS),
          overdue: asOfMs >= dueMs,
        });
      }
    }
  }

  open.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { open, satisfied };
}

/** Whole days spent inside pause windows between start and asOf. */
function countPausedDays(
  rule: TimelineRule,
  sorted: IdeaEvent[],
  startMs: number,
  asOfMs: number,
): number {
  if (!rule.pausedBy?.length) return 0;
  let pausedMs = 0;
  for (const pause of rule.pausedBy) {
    let pauseStart: number | null = null;
    for (const e of sorted) {
      const t = Date.parse(e.occurredAt);
      if (t < startMs) continue;
      if (e.eventType === pause.start && pauseStart === null) pauseStart = t;
      else if (e.eventType === pause.end && pauseStart !== null) {
        pausedMs += Math.min(t, asOfMs) - pauseStart;
        pauseStart = null;
      }
    }
    if (pauseStart !== null) pausedMs += Math.max(0, asOfMs - pauseStart);
  }
  return Math.floor(pausedMs / DAY_MS);
}
