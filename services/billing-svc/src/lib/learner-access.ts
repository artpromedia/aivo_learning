/**
 * Compose the per-learner effective plan + weekly usage + Pro selections
 * into the canonical `resolveLearnerTutorAccess` decision for billing-svc
 * endpoints (entitlements, upgrade-requests, Free activation's cross-check).
 *
 * The policy function is shared with tutor-svc/learning-svc, but the INPUTS
 * are only the same where a service builds them through the shared readings
 * below. `@aivo/entitlement-runtime` (which gates lessons and tutor sessions)
 * does not yet: it skips the tenant-row period-end expiry and hard-codes the
 * enterprise contract to active (h4 followup, P1). Until it adopts
 * `tenantRowGrant` + `accessInputsForPlan`, do not assume this module and the
 * runtime agree about a tenant row past its period end, or about an ended
 * sponsorship (a family's grants nothing here, so the child is on Free; the
 * runtime still serves it as a live contract).
 */

import { and, eq } from "drizzle-orm";
import { learnerWeeklyUsage } from "@aivo/db";
import {
  resolveLearnerTutorAccess,
  usageWeekKey,
  getTutorKeyForSubject,
  accessInputsForPlan,
  ALL_SUBJECT_IDS,
  SUBJECT_CATALOG,
  type LearnerTutorAccess,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { loadLearnerEffectivePlan, type EffectivePlan } from "./learner-assignments.js";

/*
 * A stored plan reaches the resolver through `accessInputsForPlan` in
 * @aivo/billing-entitlements: `normalizeSubscriptionStatus` for a consumer
 * plan, and `isEnterpriseSponsorshipExpired` for a sponsorship's contract.
 * These are the same readings `isLivePaidCoverage` (Free activation, the plan
 * stations) is built from. This module used to keep its own copy of the
 * status vocabulary (no trim, a case-sensitive `=== "expired"`). A stored
 * " active" was then a live plan to Free activation and a lapsed one to tutor
 * access, and "EXPIRED" ended a sponsorship for one and not the other (h4,
 * P05 review). The cross-check in tests/paid-coverage-agrees-with-access.test.ts
 * runs both on raw statuses. An expired pilot/coupon grant (see
 * `tenantSubscriptionStatusAt`) therefore expires the contract too, on a
 * school, district or sponsor-org tenant. On a family tenant the ended grant
 * applies to no one (`tenantRowGrant`), so the child resolves to Free.
 */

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
    ...accessInputsForPlan(effective),
    selectedSubjects: effective.selectedSubjects,
    usage,
    timeZone: args.timeZone,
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
  const planInputs = accessInputsForPlan(effective);
  const subjects = ALL_SUBJECT_IDS.map((subjectId) => {
    const tutorKey = getTutorKeyForSubject(subjectId);
    const access = resolveLearnerTutorAccess({
      learnerId,
      tutorKey,
      subjectId,
      requestedAt,
      ...planInputs,
      selectedSubjects: effective.selectedSubjects,
      usage,
      timeZone,
    });
    return { subjectId, tutorKey, access };
  });
  return { effective, subjects };
}

export { SUBJECT_CATALOG };
