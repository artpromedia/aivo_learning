import { eq } from "drizzle-orm";
import { learners, users, type Database } from "@aivo/db";
import {
  ALL_TUTOR_KEYS,
  TUTOR_KEY_TO_SKU,
  TUTOR_SKU_TO_KEY,
  getIncludedTutorSkusForPlan,
  getSubjectsForTutor,
  isTutorAddonGranting,
  isTutorSku,
  normalizeSubscriptionStatus,
  resolveLearnerTutorAccess,
  type LearnerEntitlementPayload,
  type PlanId,
  type SubscriptionRecord,
  type SubscriptionStatus,
  type TutorKey,
  type TutorSku,
  type TutorSubscriptionRecord,
} from "@aivo/billing-entitlements";
import { loadLearnerPlan, planAccessInputs } from "@aivo/entitlement-runtime";
import { loadEntitlementContextForTenant } from "./entitlements.js";

/**
 * Learner-scoped entitlement snapshot.
 *
 * The canonical shape lives in `@aivo/billing-entitlements` so web,
 * mobile, billing-svc, and tutor-svc all reference one source of truth.
 * Re-exported here so existing callers in tutor-svc keep their import
 * paths.
 */
export type { LearnerEntitlementPayload };

export type LearnerLookupError = "not_found" | "tenant_mismatch";

export async function resolveLearnerForEntitlements(
  db: Database,
  learnerId: string,
  callerTenantId: string | null | undefined,
  callerSub: string | null | undefined,
): Promise<{ learnerId: string; tenantId: string } | { error: LearnerLookupError }> {
  // Accept either learners.id (canonical learner row) or learners.userId
  // (the user account behind the learner). The web/mobile clients pass
  // user.id for learner sessions and learners.id when a parent acts on
  // behalf of a child.
  const learnerById = await db
    .select({ learnerId: learners.id, tenantId: learners.tenantId, userId: learners.userId, parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  let row = learnerById[0];
  if (!row) {
    const learnerByUserId = await db
      .select({ learnerId: learners.id, tenantId: learners.tenantId, userId: learners.userId, parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.userId, learnerId))
      .limit(1);
    row = learnerByUserId[0];
  }
  if (!row) {
    // Fall back to user lookup: a learner-role user without a learners row
    // (e.g. test seed) still gets entitlements scoped by their tenant.
    const u = await db
      .select({ tenantId: users.tenantId })
      .from(users)
      .where(eq(users.id, learnerId))
      .limit(1);
    if (!u[0]) return { error: "not_found" };
    if (!u[0].tenantId || (callerTenantId && callerTenantId !== u[0].tenantId)) {
      return { error: "tenant_mismatch" };
    }
    return { learnerId, tenantId: u[0].tenantId };
  }

  if (callerTenantId && callerTenantId !== row.tenantId) {
    return { error: "tenant_mismatch" };
  }
  // Without a tenant claim, only the learner themselves or their parent
  // may resolve their entitlements.
  if (!callerTenantId && callerSub && callerSub !== row.userId && callerSub !== row.parentId) {
    return { error: "tenant_mismatch" };
  }
  return { learnerId: row.learnerId, tenantId: row.tenantId };
}

/**
 * Pure projection of an entitlement context onto the learner payload.
 * Exposed so unit tests can exercise the mapping logic without touching
 * the database. `buildLearnerEntitlementPayload` is the production
 * entry point that wires the db loader to this projection.
 */
export function projectLearnerEntitlements(args: {
  learnerId: string;
  tenantId: string;
  subscription: SubscriptionRecord | null;
  tutorSubscriptions: readonly TutorSubscriptionRecord[];
  includedTutors?: readonly TutorKey[];
  /** Clock for add-on grace expiry (`graceEndsAt`); defaults to now. */
  now?: Date;
}): LearnerEntitlementPayload {
  const { subscription, tutorSubscriptions } = args;
  const now = args.now ?? new Date();
  const subscriptionStatus: SubscriptionStatus | "missing" = subscription?.status ?? "missing";

  // A tutor with an inactive subscription should NOT receive PAID plan
  // benefits. This matches `evaluateTutorEntitlement`'s gate.
  const subActive = subscription
    ? subscription.status === "active" ||
      subscription.status === "trialing" ||
      subscription.status === "past_due"
    : false;

  // The consumer floor: NO subscription row is the Free plan (Sage + Nova,
  // weekly-metered), and a lapsed consumer subscription downgrades to the
  // same floor. Only a lapsed ENTERPRISE contract locks every tutor. This
  // mirrors evaluateTutorEntitlement / computeEffectiveTutorSkus.
  const enterpriseLapsed = !subActive && subscription?.plan === "enterprise";
  const effectivePlan: PlanId | "unknown" = subActive
    ? (subscription?.plan ?? "unknown")
    : enterpriseLapsed
      ? "enterprise"
      : "free";

  const includedSkus = enterpriseLapsed
    ? new Set<TutorSku>()
    : new Set<TutorSku>(
        getIncludedTutorSkusForPlan(subActive ? subscription!.plan : "free"),
      );

  const addonSkus = new Set<TutorSku>();
  const graceSkus = new Set<TutorSku>();
  for (const t of tutorSubscriptions) {
    if (!isTutorSku(t.tutorSku)) continue;
    // A grace add-on is listed (and effective) only while it still grants:
    // the same `isTutorAddonGranting` rule the session gates apply.
    if (!isTutorAddonGranting(t, now)) continue;
    if (t.status === "active") addonSkus.add(t.tutorSku);
    if (t.status === "grace_period") graceSkus.add(t.tutorSku);
  }

  const includedTutors = enterpriseLapsed
    ? []
    : args.includedTutors
      ? [...args.includedTutors]
      : skusToKeys([...includedSkus]);
  const addonTutors = enterpriseLapsed ? [] : skusToKeys([...addonSkus]);
  const graceTutors = enterpriseLapsed ? [] : skusToKeys([...graceSkus]);

  const effectiveSet = new Set<TutorKey>([...includedTutors, ...addonTutors, ...graceTutors]);
  const effectiveTutors = [...effectiveSet];
  const lockedTutors = ALL_TUTOR_KEYS.filter((k) => !effectiveSet.has(k));

  return {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    plan: effectivePlan,
    subscriptionStatus,
    cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
    currentPeriodEnd:
      subscription?.currentPeriodEnd instanceof Date
        ? subscription.currentPeriodEnd.toISOString()
        : ((subscription?.currentPeriodEnd as string | null) ?? null),
    includedTutors,
    addonTutors,
    graceTutors,
    effectiveTutors,
    lockedTutors,
  };
}

/**
 * Resolve plan membership using the same learner plan and subject policy
 * as session entry, retaining legacy active/grace tenant tutor add-ons.
 */
export async function buildLearnerEntitlementPayload(
  db: Database,
  args: { learnerId: string; tenantId: string },
): Promise<LearnerEntitlementPayload> {
  const requestedAt = new Date();
  const [ctx, plan] = await Promise.all([
    loadEntitlementContextForTenant(db, args.tenantId),
    loadLearnerPlan(db, args.learnerId, args.tenantId, requestedAt),
  ]);
  const inputs = planAccessInputs(plan);
  const includedTutors = ALL_TUTOR_KEYS.filter((tutorKey) =>
    getSubjectsForTutor(tutorKey).some((subjectId) =>
      resolveLearnerTutorAccess({
        ...inputs,
        learnerId: args.learnerId,
        tutorKey,
        subjectId,
        requestedAt,
        selectedSubjects: plan.selectedSubjects,
        // The catalog describes membership; session entry enforces actual usage.
        usage: { committedSeconds: 0, reservedSeconds: 0 },
      }).allowed,
    ),
  );
  const subscription: SubscriptionRecord | null = plan.source === "none"
    ? null
    : {
        plan: plan.planId,
        status: inputs.enterpriseContract
          ? inputs.enterpriseContract.status === "active" ? "active" : "inactive"
          : normalizeSubscriptionStatus(inputs.subscriptionStatus),
        ...(plan.source === "tenant" && ctx.subscription
          ? {
              cancelAtPeriodEnd: ctx.subscription.cancelAtPeriodEnd,
              currentPeriodEnd: ctx.subscription.currentPeriodEnd,
            }
          : {}),
      };
  return projectLearnerEntitlements({
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    subscription,
    tutorSubscriptions: ctx.tutorSubscriptions,
    includedTutors,
    now: requestedAt,
  });
}

function skusToKeys(skus: TutorSku[]): TutorKey[] {
  return skus.map((s) => TUTOR_SKU_TO_KEY[s]).filter((k): k is TutorKey => Boolean(k));
}

export const __INTERNAL_FOR_TESTS__ = { TUTOR_KEY_TO_SKU };
