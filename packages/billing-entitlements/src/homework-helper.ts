/**
 * Homework Helper allowance policy (pure).
 *
 * Homework Helper is metered SEPARATELY from regular learning. The weekly
 * regular-learning pool (usage.ts) and this monthly allowance never draw on
 * each other under an offer that separates them: a Pro learner with no
 * Homework Helper time left can still take ordinary lessons, and a Free
 * learner's weekly minutes are not spent by homework.
 *
 *   Free     unavailable
 *   Pro      limited: 7,200 active seconds per subscription month
 *   Premium  unlimited (no overage, no cap)
 *
 * under the November 2026 family offer. Under the baseline offer Homework
 * Helper has no monthly meter (it is available wherever the tutor is and its
 * time is counted with ordinary tutor time), and every family that bought the
 * baseline offer keeps that.
 *
 * Organization-sponsored access (school, district, enterprise contract) is
 * resolved independently: it is never limited or denied by a family plan.
 *
 * This module decides; `@aivo/entitlement-runtime` moves the ledger.
 */

import type { PlanId, SponsorshipType } from "./plans.js";
import {
  offerTermsForLearnerPlan,
  resolveOfferVersion,
  type AllowanceState,
} from "./offers.js";

// ── subscription month ───────────────────────────────────────────────────────

export interface SubscriptionMonthWindow {
  /** Inclusive start of the allowance period (UTC instant). */
  periodStart: Date;
  /** Exclusive end: the instant the allowance resets. */
  periodEnd: Date;
  /** Stable key for the period: the ISO instant of its start. */
  periodKey: string;
}

function daysInUtcMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * `anchor` shifted by `months` whole months, keeping the anchor's time of day
 * and clamping the day to the target month's length (an anchor on the 31st
 * lands on the 30th, or on the last day of February).
 */
export function addMonthsClamped(anchor: Date, months: number): Date {
  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth() + months;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const day = Math.min(anchor.getUTCDate(), daysInUtcMonth(targetYear, targetMonth));
  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      day,
      anchor.getUTCHours(),
      anchor.getUTCMinutes(),
      anchor.getUTCSeconds(),
      anchor.getUTCMilliseconds(),
    ),
  );
}

/**
 * The subscription month containing `at`, for a subscription anchored at
 * `anchor` (the start of a billing period, or the moment the plan took
 * effect). Windows are consecutive whole months from the anchor, so a stale
 * anchor (a renewal webhook that has not arrived) still yields the correct
 * current window, and an annual subscription still resets monthly.
 *
 * An `at` before the anchor resolves to the month that precedes it; callers
 * never see a window that does not contain `at`.
 */
export function subscriptionMonthWindow(anchor: Date, at: Date): SubscriptionMonthWindow {
  if (!Number.isFinite(anchor.getTime()) || !Number.isFinite(at.getTime())) {
    throw new Error("subscriptionMonthWindow requires valid dates");
  }
  let k =
    (at.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
    (at.getUTCMonth() - anchor.getUTCMonth());
  let start = addMonthsClamped(anchor, k);
  while (start.getTime() > at.getTime()) {
    k -= 1;
    start = addMonthsClamped(anchor, k);
  }
  let end = addMonthsClamped(anchor, k + 1);
  while (end.getTime() <= at.getTime()) {
    k += 1;
    start = end;
    end = addMonthsClamped(anchor, k + 1);
  }
  return { periodStart: start, periodEnd: end, periodKey: start.toISOString() };
}

// ── entitlement ─────────────────────────────────────────────────────────────

export type HomeworkHelperDenialReason =
  | "none"
  /** The plan does not include Homework Helper (Free under the family offer). */
  | "plan_excludes_homework_helper"
  /** The monthly allowance is spent; it renews at `resetsAt`. */
  | "allowance_exhausted";

export interface ResolveHomeworkHelperInput {
  planId: PlanId;
  /** `learner_plan_assignments.plan_version`, or `null` when there is no row. */
  storedVersion: string | null | undefined;
  /** The offer on sale (governs Free). Defaults to the baseline offer. */
  acquisitionVersion?: string;
  sponsorshipType: SponsorshipType;
  /**
   * Whether a paid consumer subscription is live. A lapsed Pro/Premium plan
   * is floored to Free, exactly as the tutor-access resolver floors it.
   * Ignored for Free and Enterprise.
   */
  subscriptionActive?: boolean;
  /** Active seconds already metered in the current subscription month. */
  usedSeconds?: number;
  /** The current subscription month, when the plan is metered. */
  window?: SubscriptionMonthWindow | null;
}

export interface HomeworkHelperEntitlement {
  /** `unavailable` | `limited` | `unlimited`. Never `unknown`: a reader that cannot resolve the plan reports that itself. */
  state: Exclude<AllowanceState, "unknown">;
  allowed: boolean;
  denialReason: HomeworkHelperDenialReason;
  /** The plan the decision was made for (Free when a lapsed paid plan was floored). */
  planId: PlanId;
  /** The plan the learner fell back FROM, when floored to Free; else `null`. */
  downgradedFromPlanId: PlanId | null;
  offerVersion: string;
  /** `organization` when a school/district/enterprise contract governs access. */
  source: "family_plan" | "organization";
  /** Monthly allowance in active seconds; `null` unless `limited`. */
  limitSeconds: number | null;
  usedSeconds: number;
  /** `null` unless `limited`. */
  remainingSeconds: number | null;
  /** Start of the current allowance period (ISO), when metered. */
  periodStart: string | null;
  /** When the allowance renews (ISO), when metered. */
  resetsAt: string | null;
  /**
   * True only under the baseline offer, where homework time is counted with
   * ordinary tutor time. False wherever this allowance is separate.
   */
  drawsOnWeeklyLearningPool: boolean;
  /** The lowest plan that would lift the denial, or `null`. */
  recommendedPlanId: "pro" | "premium" | null;
}

export function resolveHomeworkHelperEntitlement(
  input: ResolveHomeworkHelperInput,
): HomeworkHelperEntitlement {
  const usedSeconds = Math.max(0, Math.floor(input.usedSeconds ?? 0));

  // Organization-sponsored access is resolved independently of any family
  // plan: the contract and the tutor-access gate govern it.
  if (input.planId === "enterprise" || input.sponsorshipType === "enterprise") {
    return {
      state: "unlimited",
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
      limitSeconds: null,
      usedSeconds,
      remainingSeconds: null,
      periodStart: null,
      resetsAt: null,
      drawsOnWeeklyLearningPool: false,
      recommendedPlanId: null,
    };
  }

  // Consumer floor: a lapsed paid plan is Free.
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
  const hh = terms.homeworkHelper;
  const base = {
    planId,
    downgradedFromPlanId,
    offerVersion: terms.offerVersion,
    source: "family_plan" as const,
    usedSeconds,
    drawsOnWeeklyLearningPool: hh.drawsOnWeeklyLearningPool,
  };

  if (hh.access === "unavailable") {
    return {
      ...base,
      state: "unavailable",
      allowed: false,
      denialReason: "plan_excludes_homework_helper",
      limitSeconds: null,
      remainingSeconds: null,
      periodStart: null,
      resetsAt: null,
      // Pro is the lowest plan that includes Homework Helper.
      recommendedPlanId: "pro",
    };
  }

  if (hh.access === "unlimited") {
    return {
      ...base,
      state: "unlimited",
      allowed: true,
      denialReason: "none",
      limitSeconds: null,
      remainingSeconds: null,
      periodStart: input.window ? input.window.periodStart.toISOString() : null,
      resetsAt: null,
      recommendedPlanId: null,
    };
  }

  const limitSeconds = hh.monthlyActiveSeconds ?? 0;
  const remainingSeconds = Math.max(0, limitSeconds - usedSeconds);
  const exhausted = remainingSeconds <= 0;
  return {
    ...base,
    state: "limited",
    allowed: !exhausted,
    denialReason: exhausted ? "allowance_exhausted" : "none",
    limitSeconds,
    remainingSeconds,
    periodStart: input.window ? input.window.periodStart.toISOString() : null,
    resetsAt: input.window ? input.window.periodEnd.toISOString() : null,
    recommendedPlanId: exhausted ? "premium" : null,
  };
}

/**
 * How many seconds of a proposed active interval may be charged: the interval
 * clamped to what remains. Unlimited and unmetered states charge the whole
 * interval (it is recorded for visibility, never enforced).
 */
export function chargeableHomeworkHelperSeconds(
  entitlement: Pick<HomeworkHelperEntitlement, "state" | "remainingSeconds">,
  proposedSeconds: number,
): number {
  const proposed = Math.max(0, Math.floor(proposedSeconds));
  if (entitlement.state !== "limited") return proposed;
  return Math.min(proposed, Math.max(0, entitlement.remainingSeconds ?? 0));
}
