/**
 * Parent IEP progress report + recommendations: entitlement and period math
 * (pure).
 *
 * The family subscription promises a PARENT-FACING bundle (goals, observed
 * evidence, recommendations) on a cadence:
 *
 *   Free     no IEP view, report, recommendation, export or notification
 *   Pro      one bundle per calendar month
 *   Premium  one bundle per week
 *
 * under the November 2026 family offer. It is not the school's IEP document:
 * the school reporting calendar, signatures and institutional permissions are
 * a separate plane (iep-svc) that this module never reads or gates.
 *
 * Date semantics, fixed here so every service and both clients agree:
 *
 *   - A period is a range of CIVIL dates in the family's reporting time zone
 *     (the account owner's time zone; UTC when unknown). Period dates are
 *     stored and served as `YYYY-MM-DD`, so web and mobile show the same date
 *     whatever zone the viewer is in.
 *   - Weekly periods run Monday to Sunday (the same week the regular-learning
 *     allowance uses). Monthly periods are calendar months.
 *   - A bundle covers one COMPLETED period and becomes due at the first
 *     instant of the next period in the reporting time zone.
 *   - The cadence that applies to a period is the one the learner holds when
 *     that period closes. A plan change takes effect from the first period
 *     that closes after it; periods that closed earlier are not regenerated.
 */

import type { PlanId, SponsorshipType } from "./plans.js";
import {
  offerTermsForLearnerPlan,
  resolveOfferVersion,
  type ParentIepReportCadence,
} from "./offers.js";
import { DEFAULT_TIMEZONE, normalizeTimeZone, usageWeekKey } from "./usage.js";

/** A cadence that promises a scheduled bundle. */
export type ScheduledIepReportCadence = Extract<ParentIepReportCadence, "weekly" | "monthly">;

export function isScheduledIepReportCadence(
  cadence: ParentIepReportCadence,
): cadence is ScheduledIepReportCadence {
  return cadence === "weekly" || cadence === "monthly";
}

// ── entitlement ─────────────────────────────────────────────────────────────

export type ParentIepReportDenialReason =
  | "none"
  /** The family plan does not include parent IEP access. */
  | "plan_excludes_parent_iep_access";

export interface ResolveParentIepReportInput {
  planId: PlanId;
  storedVersion: string | null | undefined;
  /** The offer on sale (governs Free). Defaults to the baseline offer. */
  acquisitionVersion?: string;
  sponsorshipType: SponsorshipType;
  /** See `ResolveHomeworkHelperInput.subscriptionActive`. */
  subscriptionActive?: boolean;
}

export interface ParentIepReportEntitlement {
  access: "unavailable" | "included";
  cadence: ParentIepReportCadence;
  allowed: boolean;
  denialReason: ParentIepReportDenialReason;
  planId: PlanId;
  downgradedFromPlanId: PlanId | null;
  offerVersion: string;
  /**
   * `organization`: a school/district/enterprise contract governs IEP access
   * through its own permissions; the family plan neither grants nor denies it.
   */
  source: "family_plan" | "organization";
  recommendedPlanId: "pro" | "premium" | null;
}

export function resolveParentIepReportEntitlement(
  input: ResolveParentIepReportInput,
): ParentIepReportEntitlement {
  if (input.planId === "enterprise" || input.sponsorshipType === "enterprise") {
    return {
      access: "included",
      // Institutional reporting follows the school calendar, not this cadence.
      cadence: "on_demand",
      allowed: true,
      denialReason: "none",
      planId: "enterprise",
      downgradedFromPlanId: null,
      offerVersion: resolveOfferVersion({
        planId: "enterprise",
        storedVersion: input.storedVersion,
        acquisitionVersion: input.acquisitionVersion,
      }).version,
      source: "organization",
      recommendedPlanId: null,
    };
  }

  let planId: PlanId = input.planId;
  let downgradedFromPlanId: PlanId | null = null;
  if ((planId === "pro" || planId === "premium") && input.subscriptionActive === false) {
    downgradedFromPlanId = planId;
    planId = "free";
  }

  const terms = offerTermsForLearnerPlan({
    planId,
    storedVersion: input.storedVersion,
    acquisitionVersion: input.acquisitionVersion,
  })!;
  const r = terms.parentIepReport;
  const allowed = r.access === "included";
  return {
    access: r.access,
    cadence: r.cadence,
    allowed,
    denialReason: allowed ? "none" : "plan_excludes_parent_iep_access",
    planId,
    downgradedFromPlanId,
    offerVersion: terms.offerVersion,
    source: "family_plan",
    recommendedPlanId: allowed ? null : "pro",
  };
}

// ── civil-date helpers ──────────────────────────────────────────────────────

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseDateKey(key: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) throw new Error(`invalid civil date: ${key}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

/** `key` shifted by `days` civil days. */
export function addCivilDays(key: string, days: number): string {
  const { year, month, day } = parseDateKey(key);
  const d = new Date(Date.UTC(year, month - 1, day, 12));
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** The civil date of an instant in a time zone, as `YYYY-MM-DD`. */
export function civilDateKey(at: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: normalizeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return dateKey(get("year"), get("month"), get("day"));
}

function zoneOffsetMs(at: Date, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = fmt.formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * The UTC instant at which civil date `key` begins in `timeZone`. Where a
 * daylight-saving change removes local midnight, the first instant of that
 * civil day is returned.
 */
export function startOfCivilDay(key: string, timeZone: string = DEFAULT_TIMEZONE): Date {
  const tz = normalizeTimeZone(timeZone);
  const { year, month, day } = parseDateKey(key);
  const naive = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guess = naive - zoneOffsetMs(new Date(naive), tz);
  // One correction pass covers a guess that landed on the far side of a
  // daylight-saving transition.
  guess = naive - zoneOffsetMs(new Date(guess), tz);
  // If local midnight does not exist, `guess` falls on the previous civil
  // day: step forward to the first instant that belongs to `key`.
  let d = new Date(guess);
  while (civilDateKey(d, tz) < key) d = new Date(d.getTime() + 15 * 60 * 1000);
  return d;
}

// ── periods ─────────────────────────────────────────────────────────────────

export interface ParentIepReportPeriod {
  cadence: ScheduledIepReportCadence;
  /** `weekly:2026-11-16` or `monthly:2026-11`: unique per learner per period. */
  periodKey: string;
  /** First civil day of the period (`YYYY-MM-DD`), inclusive. */
  periodStart: string;
  /** Last civil day of the period (`YYYY-MM-DD`), inclusive. */
  periodEnd: string;
  /** The reporting time zone the civil dates are in. */
  timeZone: string;
  /** UTC instant the period begins. */
  startsAt: string;
  /** UTC instant the period closes and its bundle becomes due. */
  dueAt: string;
}

function buildPeriod(
  cadence: ScheduledIepReportCadence,
  periodStart: string,
  nextPeriodStart: string,
  timeZone: string,
): ParentIepReportPeriod {
  const tz = normalizeTimeZone(timeZone);
  return {
    cadence,
    periodKey:
      cadence === "weekly" ? `weekly:${periodStart}` : `monthly:${periodStart.slice(0, 7)}`,
    periodStart,
    periodEnd: addCivilDays(nextPeriodStart, -1),
    timeZone: tz,
    startsAt: startOfCivilDay(periodStart, tz).toISOString(),
    dueAt: startOfCivilDay(nextPeriodStart, tz).toISOString(),
  };
}

/** The reporting period that CONTAINS `at`. */
export function parentIepReportPeriodContaining(
  cadence: ScheduledIepReportCadence,
  at: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): ParentIepReportPeriod {
  const tz = normalizeTimeZone(timeZone);
  if (cadence === "weekly") {
    const start = usageWeekKey(at, tz);
    return buildPeriod("weekly", start, addCivilDays(start, 7), tz);
  }
  const { year, month } = parseDateKey(civilDateKey(at, tz));
  const start = dateKey(year, month, 1);
  const next = month === 12 ? dateKey(year + 1, 1, 1) : dateKey(year, month + 1, 1);
  return buildPeriod("monthly", start, next, tz);
}

/** The most recent period that has fully CLOSED at `at`: the one a bundle is due for. */
export function lastClosedParentIepReportPeriod(
  cadence: ScheduledIepReportCadence,
  at: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): ParentIepReportPeriod {
  const current = parentIepReportPeriodContaining(cadence, at, timeZone);
  // One instant before the current period began lies in the previous period.
  const before = new Date(new Date(current.startsAt).getTime() - 1);
  return parentIepReportPeriodContaining(cadence, before, timeZone);
}

/**
 * Every period of `cadence` that closed in `(after, until]`, oldest first.
 * This is what a catch-up run generates after missed deliveries; `limit`
 * bounds a long outage.
 */
export function closedParentIepReportPeriodsBetween(
  cadence: ScheduledIepReportCadence,
  after: Date,
  until: Date,
  timeZone: string = DEFAULT_TIMEZONE,
  limit: number = 12,
): ParentIepReportPeriod[] {
  const out: ParentIepReportPeriod[] = [];
  let period = lastClosedParentIepReportPeriod(cadence, until, timeZone);
  while (out.length < limit && new Date(period.dueAt).getTime() > after.getTime()) {
    out.push(period);
    const before = new Date(new Date(period.startsAt).getTime() - 1);
    period = parentIepReportPeriodContaining(cadence, before, timeZone);
  }
  return out.reverse();
}

/** When the next bundle falls due for a learner on `cadence` at `at` (ISO). */
export function nextParentIepReportDueAt(
  cadence: ScheduledIepReportCadence,
  at: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  return parentIepReportPeriodContaining(cadence, at, timeZone).dueAt;
}

// ── evidence sufficiency ────────────────────────────────────────────────────

export type ParentIepReportEvidenceState =
  /** Goals and enough observed practice to report on them. */
  | "sufficient"
  /** Goals exist but too little practice was observed this period. */
  | "low_evidence"
  /** No IEP goals are linked to the learner. */
  | "no_linked_goals";

export interface ParentIepReportEvidenceInput {
  linkedGoalCount: number;
  /** Completed learning sessions observed inside the period. */
  sessionCount: number;
  /** Goals with at least one observation inside the period. */
  goalsWithEvidenceCount: number;
}

export interface ParentIepReportEvidenceAssessment {
  state: ParentIepReportEvidenceState;
  /** Machine-readable names of what is missing, in a stable order. */
  missing: Array<"linked_goals" | "practice_sessions" | "goal_observations">;
}

/** Sessions in a period below which a bundle is reported as low-evidence. */
export const PARENT_IEP_REPORT_MIN_SESSIONS = 2;

/**
 * Whether a period holds enough to report on, and what is missing when it
 * does not. A low-evidence bundle is still issued: it says what is missing
 * instead of inventing progress.
 */
export function assessParentIepReportEvidence(
  input: ParentIepReportEvidenceInput,
): ParentIepReportEvidenceAssessment {
  if (input.linkedGoalCount <= 0) {
    return { state: "no_linked_goals", missing: ["linked_goals"] };
  }
  const missing: ParentIepReportEvidenceAssessment["missing"] = [];
  if (input.sessionCount < PARENT_IEP_REPORT_MIN_SESSIONS) missing.push("practice_sessions");
  if (input.goalsWithEvidenceCount <= 0) missing.push("goal_observations");
  return { state: missing.length === 0 ? "sufficient" : "low_evidence", missing };
}
