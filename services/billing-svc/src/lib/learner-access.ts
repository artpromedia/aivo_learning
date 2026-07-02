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
  ALL_SUBJECT_IDS,
  SUBJECT_CATALOG,
  type LearnerTutorAccess,
  type SubjectId,
  type SubscriptionStatus,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { loadLearnerEffectivePlan, type EffectivePlan } from "./learner-assignments.js";

const VALID_STATUSES: ReadonlySet<string> = new Set([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "inactive",
]);

function toSubscriptionStatus(raw: string): SubscriptionStatus | "missing" {
  const s = raw.toLowerCase();
  if (s === "cancelled") return "canceled";
  return (VALID_STATUSES.has(s) ? s : "inactive") as SubscriptionStatus;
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
  // The tenant entitlement's own lifecycle governs the contract state — an
  // expired pilot/coupon grant must not keep enterprise access alive.
  const enterpriseContract =
    effective.sponsorshipType === "enterprise"
      ? {
          contractId: effective.enterpriseContractId ?? "tenant",
          status: (effective.status === "expired" ? "expired" : "active") as
            | "active"
            | "expired",
          allowedSubjects: null,
          allowedTutors: null,
        }
      : null;
  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: effective.source === "none" ? null : effective.storedPlan,
    subscriptionStatus: toSubscriptionStatus(effective.status),
    selectedSubjects: effective.selectedSubjects,
    usage,
    timeZone: args.timeZone,
    enterpriseContract,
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
  const enterpriseContract =
    effective.sponsorshipType === "enterprise"
      ? {
          contractId: effective.enterpriseContractId ?? "tenant",
          status: (effective.status === "expired" ? "expired" : "active") as
            | "active"
            | "expired",
          allowedSubjects: null,
          allowedTutors: null,
        }
      : null;
  const subjects = ALL_SUBJECT_IDS.map((subjectId) => {
    const tutorKey = getTutorKeyForSubject(subjectId);
    const access = resolveLearnerTutorAccess({
      learnerId,
      tutorKey,
      subjectId,
      requestedAt,
      storedPlan: effective.source === "none" ? null : effective.storedPlan,
      subscriptionStatus: toSubscriptionStatus(effective.status),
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
