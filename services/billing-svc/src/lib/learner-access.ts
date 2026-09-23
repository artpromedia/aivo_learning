/**
 * Compose the per-learner effective plan + weekly usage + Pro selections
 * into the canonical `resolveLearnerTutorAccess` decision, so billing-svc
 * endpoints (entitlements, upgrade-requests) and any caller share exactly
 * the same policy as tutor-svc/learning-svc.
 */

import { and, eq } from "drizzle-orm";
import { learnerWeeklyUsage } from "@aivo/db";
import {
  resolveLearnerTutorAccess,
  usageWeekKey,
  getTutorKeyForSubject,
  isEnterpriseSponsorshipExpired,
  normalizeSubscriptionStatus,
  ALL_SUBJECT_IDS,
  SUBJECT_CATALOG,
  type LearnerTutorAccess,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { loadLearnerEffectivePlan, type EffectivePlan } from "./learner-assignments.js";

/*
 * Stored statuses reach the resolver through the SHARED readings in
 * @aivo/billing-entitlements — `normalizeSubscriptionStatus` for a consumer
 * plan, `isEnterpriseSponsorshipExpired` for a sponsorship — the same two
 * `isLivePaidCoverage` (Free activation, the plan stations) is built from.
 * This module used to keep its own copy of the status vocabulary (no trim,
 * a case-sensitive `=== "expired"`), so a stored " active" was a live plan to
 * Free activation and a lapsed one to tutor access, and "EXPIRED" ended a
 * sponsorship for one and not the other (h4, P05 review). The cross-check in
 * tests/paid-coverage-agrees-with-access.test.ts runs both on raw statuses.
 */

/** The resolver's enterprise contract for a sponsored learner; null otherwise. */
function enterpriseContractFor(effective: EffectivePlan) {
  // The tenant entitlement's own lifecycle governs the contract state — an
  // expired pilot/coupon grant must not keep enterprise access alive.
  return effective.sponsorshipType === "enterprise"
    ? {
        contractId: effective.enterpriseContractId ?? "tenant",
        status: (isEnterpriseSponsorshipExpired(effective.status) ? "expired" : "active") as "active" | "expired",
        allowedSubjects: null,
        allowedTutors: null,
      }
    : null;
}

export async function loadWeeklyUsage(
  db: any,
  learnerId: string,
  usageWeek: string,
  poolingKey = "__pooled__",
): Promise<{ committedSeconds: number; reservedSeconds: number }> {
  const [row] = await db
    .select()
    .from(learnerWeeklyUsage)
    .where(
      and(
        eq(learnerWeeklyUsage.learnerId, learnerId),
        eq(learnerWeeklyUsage.usageWeek, usageWeek),
        eq(learnerWeeklyUsage.poolingKey, poolingKey),
      ),
    )
    .limit(1);
  return {
    committedSeconds: row?.committedSeconds ?? 0,
    reservedSeconds: row?.reservedSeconds ?? 0,
  };
}

export interface ResolveAccessArgs {
  learnerId: string;
  tenantId: string | null;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  requestedAt: Date;
  timeZone?: string;
  /** Pre-loaded effective plan (avoids a second query when iterating subjects). */
  effective?: EffectivePlan;
}

export async function resolveAccess(
  db: any,
  args: ResolveAccessArgs,
): Promise<{ effective: EffectivePlan; access: LearnerTutorAccess }> {
  const effective =
    args.effective ?? (await loadLearnerEffectivePlan(db, args.learnerId, args.tenantId));
  const week = usageWeekKey(args.requestedAt, args.timeZone);
  const usage = await loadWeeklyUsage(db, args.learnerId, week);
  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: effective.source === "none" ? null : effective.storedPlan,
    subscriptionStatus: normalizeSubscriptionStatus(effective.status),
    selectedSubjects: effective.selectedSubjects,
    usage,
    timeZone: args.timeZone,
    enterpriseContract: enterpriseContractFor(effective),
  });
  return { effective, access };
}

/**
 * Per-subject entitlement snapshot for the learner — one entry per
 * (subject, tutor) so the parent/learner UI can render every tutor card's
 * lock state and reason from the server's decision.
 */
export async function resolveLearnerEntitlementSnapshot(
  db: any,
  learnerId: string,
  tenantId: string | null,
  requestedAt: Date,
  timeZone?: string,
): Promise<{
  effective: EffectivePlan;
  subjects: Array<{ subjectId: SubjectId; tutorKey: TutorKey; access: LearnerTutorAccess }>;
}> {
  const effective = await loadLearnerEffectivePlan(db, learnerId, tenantId);
  const week = usageWeekKey(requestedAt, timeZone);
  const usage = await loadWeeklyUsage(db, learnerId, week);
  // Mirrors resolveAccess: an expired tenant entitlement expires the contract.
  const enterpriseContract = enterpriseContractFor(effective);
  const subjects = ALL_SUBJECT_IDS.map((subjectId) => {
    const tutorKey = getTutorKeyForSubject(subjectId);
    const access = resolveLearnerTutorAccess({
      learnerId,
      tutorKey,
      subjectId,
      requestedAt,
      storedPlan: effective.source === "none" ? null : effective.storedPlan,
      subscriptionStatus: normalizeSubscriptionStatus(effective.status),
      selectedSubjects: effective.selectedSubjects,
      usage,
      timeZone,
      enterpriseContract,
    });
    return { subjectId, tutorKey, access };
  });
  return { effective, subjects };
}

export { SUBJECT_CATALOG };
