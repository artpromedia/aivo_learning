/**
 * Weekly usage-metering math for the Free plan's pooled allowance.
 *
 * Pure, server-authoritative helpers: week-boundary resolution in the
 * learner's timezone, the configurable pooled allowance, and the
 * reserve/commit/remaining arithmetic the usage ledger enforces. None of
 * these trust a client-provided duration.
 */

import { getPlanDefinition, type PlanId, type PlanDefinition } from "./plans.js";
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
export function weeklyAllowanceSeconds(plan: PlanId | PlanDefinition): number | null {
  const def = typeof plan === "string" ? getPlanDefinition(plan) : plan;
  if (def.weeklyInstructionMinutes == null) return null;
  return def.weeklyInstructionMinutes * SECONDS_PER_MINUTE;
}

/** Does the plan enforce a customer-facing weekly quota? */
export function isUsageLimitedPlan(plan: PlanId | PlanDefinition): boolean {
  return weeklyAllowanceSeconds(plan) != null;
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

// ── Homework Helper monthly active-time allowance ────────────────────────────

/** Pro (2026-11-20.1) Homework Helper allowance: 120 active minutes = 7200s. */
export const PRO_HOMEWORK_MONTHLY_SECONDS = 120 * SECONDS_PER_MINUTE;

/**
 * Monthly active-time Homework Helper allowance (seconds) for a plan/version:
 *   - `null`  → unlimited (Premium, legacy Pro, or contract-managed)
 *   - `0`     → unavailable (Free)
 *   - `> 0`   → finite monthly active-seconds quota (e.g. 7200s on Pro 2026-11-20.1)
 */
export function homeworkMonthlyAllowanceSeconds(
  plan: PlanId | PlanDefinition,
  planVersion?: string | null,
): number | null {
  const def = typeof plan === "string" ? getPlanDefinition(plan, planVersion) : plan;
  const hw = def.homeworkAllowance;
  if (hw.kind === "unlimited" || hw.kind === "contract") return null;
  if (hw.kind === "unavailable" || hw.kind === "unknown") return 0;
  return Math.max(0, (hw.activeMinutesPerMonth ?? 0) * SECONDS_PER_MINUTE);
}

/** Does the plan enforce a finite monthly Homework Helper active-time cap? */
export function isHomeworkUsageLimitedPlan(
  plan: PlanId | PlanDefinition,
  planVersion?: string | null,
): boolean {
  const limit = homeworkMonthlyAllowanceSeconds(plan, planVersion);
  return limit != null && limit > 0;
}

export interface SubscriptionMonthWindow {
  /** Stable key for the period (`YYYY-MM-DD..YYYY-MM-DD`, UTC ISO dates). */
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  resetsAt: string;
}

function daysInUtcMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Advance a UTC date by `months` calendar months, clamping to the last day of
 * short months (e.g. Jan 31 + 1 month → Feb 28 / Feb 29 in leap years),
 * matching Stripe/Apple/Google subscription-month renewal semantics.
 */
export function addCalendarMonthsUtc(anchor: Date, months: number): Date {
  const totalMonths = anchor.getUTCFullYear() * 12 + anchor.getUTCMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const clampedDay = Math.min(anchor.getUTCDate(), daysInUtcMonth(targetYear, targetMonth));
  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      anchor.getUTCHours(),
      anchor.getUTCMinutes(),
      anchor.getUTCSeconds(),
      anchor.getUTCMilliseconds(),
    ),
  );
}

/**
 * Compute the active subscription-month window containing `at`, anchored to
 * `subscriptionAnchor` (defaults to the 1st of the current UTC month when no
 * provider anchor is available). Handles short months (Jan 31 → Feb 28/29)
 * deterministically without drift.
 */
export function subscriptionMonthWindow(
  at: Date,
  subscriptionAnchor?: Date | null,
): SubscriptionMonthWindow {
  const anchor =
    subscriptionAnchor ?? new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1, 0, 0, 0, 0));

  let monthOffset =
    (at.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
    (at.getUTCMonth() - anchor.getUTCMonth());

  let start = addCalendarMonthsUtc(anchor, monthOffset);
  if (start.getTime() > at.getTime()) {
    monthOffset -= 1;
    start = addCalendarMonthsUtc(anchor, monthOffset);
  }
  let end = addCalendarMonthsUtc(anchor, monthOffset + 1);
  while (end.getTime() <= at.getTime()) {
    monthOffset += 1;
    start = end;
    end = addCalendarMonthsUtc(anchor, monthOffset + 1);
  }

  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);
  return {
    periodKey: `${startDate}..${endDate}`,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    resetsAt: end.toISOString(),
  };
}

export interface SplitIntervalPiece {
  periodKey: string;
  startAt: string;
  endAt: string;
  activeSeconds: number;
}

/**
 * Split an engaged homework interval across a subscription-month renewal
 * boundary so seconds before reset charge the closing period and seconds at
 * or after reset charge the new period.
 */
export function splitHomeworkIntervalAtRenewal(
  startAt: Date,
  endAt: Date,
  subscriptionAnchor?: Date | null,
): SplitIntervalPiece[] {
  if (endAt.getTime() <= startAt.getTime()) return [];
  const pieces: SplitIntervalPiece[] = [];
  let cursor = new Date(startAt.getTime());

  // Guard against malformed huge spans (> 24 months) while supporting realistic sessions.
  for (let guard = 0; guard < 24 && cursor.getTime() < endAt.getTime(); guard++) {
    const win = subscriptionMonthWindow(cursor, subscriptionAnchor);
    const winEnd = new Date(win.periodEnd);
    const sliceEnd = endAt.getTime() <= winEnd.getTime() ? endAt : winEnd;
    const secs = Math.max(0, Math.round((sliceEnd.getTime() - cursor.getTime()) / 1000));
    if (secs > 0) {
      pieces.push({
        periodKey: win.periodKey,
        startAt: cursor.toISOString(),
        endAt: sliceEnd.toISOString(),
        activeSeconds: secs,
      });
    }
    cursor = sliceEnd;
  }
  return pieces;
}

/**
 * Display-safe remaining minutes that NEVER rounds a tiny non-zero remainder
 * up to hide imminent exhaustion, and NEVER reports 0 while seconds remain:
 *   - 0s → 0
 *   - 1..59s → 1 (floor + 1 only when > 0, or exact seconds surfaced alongside)
 *   - exact minutes → exact integer (e.g. 60s → 1, 7140s → 119, 7200s → 120)
 */
export function remainingDisplayMinutes(remainingSecs: number | null): number | null {
  if (remainingSecs == null) return null;
  if (remainingSecs <= 0) return 0;
  return Math.max(1, Math.floor(remainingSecs / SECONDS_PER_MINUTE));
}
