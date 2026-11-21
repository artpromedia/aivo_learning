/**
 * Weekly usage-metering math for the Free plan's pooled allowance.
 *
 * Pure, server-authoritative helpers: week-boundary resolution in the
 * learner's timezone, the configurable pooled allowance, and the
 * reserve/commit/remaining arithmetic the usage ledger enforces. None of
 * these trust a client-provided duration.
 */

import { getPlanDefinitionForVersion, PLAN_CATALOG_VERSION, type PlanId, type PlanDefinition } from "./plans.js";
import type { SubjectId } from "./subjects.js";

export const SECONDS_PER_MINUTE = 60;

/**
 * Free pooled weekly allowance, in seconds (60 minutes). Derived from the
 * plan catalog so a later change to the minute value — or to per-subject
 * pooling — requires no database redesign and no frontend edit.
 */
export const FREE_WEEKLY_SECONDS = 3600;

/** Day-of-week the usage week resets on (0 = Sunday … 1 = Monday). */
export type WeekStartDay = 0 | 1;

export const DEFAULT_WEEK_START: WeekStartDay = 1; // Monday
export const DEFAULT_TIMEZONE = "UTC";

/**
 * Weekly active-instruction allowance (seconds) for a plan, or `null` when
 * the plan is unlimited (Pro / Premium / Enterprise). Reads the catalog so
 * the value is configurable in one place.
 */
export function weeklyAllowanceSeconds(plan: PlanId | PlanDefinition, version: string = PLAN_CATALOG_VERSION): number | null {
  const def = typeof plan === "string" ? getPlanDefinitionForVersion(plan, version) : plan;
  if (def.weeklyInstructionMinutes == null) return null;
  return def.weeklyInstructionMinutes * SECONDS_PER_MINUTE;
}

/** Does the plan enforce a customer-facing weekly quota? */
export function isUsageLimitedPlan(plan: PlanId | PlanDefinition, version: string = PLAN_CATALOG_VERSION): boolean {
  return weeklyAllowanceSeconds(plan, version) != null;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Is `timeZone` a valid IANA identifier this runtime can resolve? Client
 * apps send the learner device's timezone; a garbage value must degrade to
 * UTC, never throw a 500 or mint a divergent usage-week key.
 */
export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Resolve a caller-supplied timezone to one that is safe to compute with. */
export function normalizeTimeZone(timeZone: string | null | undefined): string {
  return isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
}

/** The civil (wall-clock) Y/M/D for an instant in a timezone. */
function civilDateInTimeZone(at: Date, timeZone: string): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: normalizeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = fmt.formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/**
 * The usage-week key for an instant: the ISO date (`YYYY-MM-DD`) of the
 * week's start day, computed in the learner's timezone. Stable and
 * timezone-correct: two devices in the same week resolve to the same key.
 */
export function usageWeekKey(
  at: Date,
  timeZone: string = DEFAULT_TIMEZONE,
  weekStartsOn: WeekStartDay = DEFAULT_WEEK_START,
): string {
  const { year, month, day } = civilDateInTimeZone(at, timeZone);
  // Anchor at noon UTC so day arithmetic never crosses a DST edge.
  const anchor = new Date(Date.UTC(year, month - 1, day, 12));
  const dow = anchor.getUTCDay();
  const diff = (dow - weekStartsOn + 7) % 7;
  anchor.setUTCDate(anchor.getUTCDate() - diff);
  return `${anchor.getUTCFullYear()}-${pad2(anchor.getUTCMonth() + 1)}-${pad2(anchor.getUTCDate())}`;
}

/** The instant the current usage week resets (start of the next week), UTC ISO. */
export function usageWeekResetsAt(
  at: Date,
  timeZone: string = DEFAULT_TIMEZONE,
  weekStartsOn: WeekStartDay = DEFAULT_WEEK_START,
): string {
  const startKey = usageWeekKey(at, timeZone, weekStartsOn);
  const [y, m, d] = startKey.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  next.setUTCDate(next.getUTCDate() + 7);
  return next.toISOString();
}

export interface UsageSnapshot {
  /** Committed (reconciled) active seconds this week. */
  committedSeconds: number;
  /** Seconds held by live reservations (in-flight sessions / other devices). */
  reservedSeconds: number;
}

/**
 * Remaining seconds against a limit. Reservations count against the
 * remainder so concurrent sessions on multiple devices cannot collectively
 * exceed the quota. Returns `null` for unlimited plans.
 */
export function remainingSeconds(limit: number | null, snapshot: UsageSnapshot): number | null {
  if (limit == null) return null;
  const used = Math.max(0, snapshot.committedSeconds) + Math.max(0, snapshot.reservedSeconds);
  return Math.max(0, limit - used);
}

/** How many seconds a new session may reserve, capped by what remains. */
export function reservableSeconds(
  limit: number | null,
  snapshot: UsageSnapshot,
  requested: number,
): number {
  if (limit == null) return Math.max(0, requested);
  const remaining = remainingSeconds(limit, snapshot) ?? 0;
  return Math.max(0, Math.min(requested, remaining));
}

export type QuotaWarningLevel = "none" | "fifteen_minutes" | "five_minutes" | "exhausted";

/**
 * Learner-facing warning level near the limit. The thresholds match the
 * product spec (15 min / 5 min / reached). Returns `none` for unlimited
 * plans or when comfortably under the limit.
 */
export function quotaWarningLevel(remaining: number | null): QuotaWarningLevel {
  if (remaining == null) return "none";
  if (remaining <= 0) return "exhausted";
  if (remaining <= 5 * SECONDS_PER_MINUTE) return "five_minutes";
  if (remaining <= 15 * SECONDS_PER_MINUTE) return "fifteen_minutes";
  return "none";
}

/**
 * Whether the pooled allowance is shared across all included subjects
 * (Free today) or metered per-subject (a later policy change). Both are
 * expressible without a schema change — the ledger keys on subject either
 * way; the resolver simply sums differently.
 */
export function poolingKeyForSubject(plan: PlanDefinition, subjectId: SubjectId): string {
  return plan.usagePooling === "per_subject" ? subjectId : "__pooled__";
}
