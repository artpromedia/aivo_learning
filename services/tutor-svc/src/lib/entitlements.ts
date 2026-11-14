import { eq, and, desc } from "drizzle-orm";
import { subscriptions, tutorSubscriptions, users } from "@aivo/db";
import {
  evaluateTutorEntitlement,
  normalizeStoredPlan,
  normalizeTutorSubscriptionStatus,
  isTutorSku,
  type EntitlementResult,
  type LearnerTutorAccess,
  type PastDueGracePolicy,
  type PlanId,
  type SubjectId,
  type SubscriptionRecord,
  type SubscriptionStatus,
  type TutorKey,
  type TutorSku,
  type TutorSubscriptionRecord,
} from "@aivo/billing-entitlements";
import {
  resolveTutorSessionAccess,
  reserve as reserveUsage,
  DEFAULT_RESERVE_SECONDS,
} from "@aivo/entitlement-runtime";

const UNGATED_FLAG_SET =
  String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";
// AIVO_ALLOW_UNGATED_TUTORS is a LOCAL-DEV convenience only: in production or
// staging it is a misconfiguration that would disable entitlement enforcement
// platform-wide, so the service refuses to boot rather than silently honoring
// (or silently ignoring) it.
if (
  UNGATED_FLAG_SET &&
  (process.env.NODE_ENV === "production" || process.env.ENV === "production" ||
    process.env.NODE_ENV === "staging" || process.env.ENV === "staging")
) {
  throw new Error(
    "tutor-svc: AIVO_ALLOW_UNGATED_TUTORS must never be set in production/staging — entitlement gating is not optional there.",
  );
}
const ALLOW_UNGATED_TUTORS = UNGATED_FLAG_SET;

// Operators can switch to `deny` to lock learners out the moment a card
// declines. Default `allow` keeps the shelf usable through Stripe's
// dunning retry window.
const PAST_DUE_GRACE_POLICY: PastDueGracePolicy =
  String(process.env.AIVO_PAST_DUE_GRACE_POLICY ?? "").toLowerCase() === "deny" ? "deny" : "allow";

/**
 * Pick the freshest subscription row for a tenant. Stripe permits a
 * tenant to have at most one active subscription, but during cancellation
 * a previous row may linger; we use `updated_at` to pick the freshest.
 */
async function loadSubscriptionForTenant(
  db: any,
  tenantId: string,
): Promise<SubscriptionRecord | null> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // Legacy rows (family/single/district) normalize to a canonical plan;
  // grandfathered paid customers map to premium-equivalent all-access so
  // the tier collapse never locks out an existing subscriber.
  const plan: PlanId = normalizeStoredPlan(row.plan).planId;
  const status: SubscriptionStatus = normalizeStatus(row.stripeStatus, row.status);
  return {
    plan,
    status,
    cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
    currentPeriodEnd: row.currentPeriodEnd ?? null,
  };
}

/**
 * Stripe and the legacy enum disagree on casing; prefer the lowercase
 * Stripe mirror when present and fall back to the enum.
 */
function normalizeStatus(
  stripeStatus: string | null | undefined,
  legacy: string | null | undefined,
): SubscriptionStatus {
  const s = (stripeStatus || legacy || "").toLowerCase();
  switch (s) {
    case "trialing":
    case "active":
    case "past_due":
    case "unpaid":
    case "canceled":
    case "incomplete":
    case "incomplete_expired":
      return s;
    case "cancelled":
      return "canceled";
    default:
      return "inactive";
  }
}

/**
 * All tutor add-ons attached to any user in the tenant. We treat add-ons
 * as tenant-scoped entitlements because the family plan covers multiple
 * learners but the parent purchases per tenant. `graceEndsAt` is loaded so
 * the shared `isTutorAddonGranting` predicate ends a grace_period add-on at
 * its end date at read time, without waiting for billing-svc's daily expiry
 * job to flip the row to `expired`.
 */
async function loadTutorSubscriptionsForTenant(
  db: any,
  tenantId: string,
): Promise<TutorSubscriptionRecord[]> {
  const rows: Array<{ tutorSku: string; status: string | null; graceEndsAt: Date | null }> =
    await db
      .select({
        tutorSku: tutorSubscriptions.tutorSku,
        status: tutorSubscriptions.status,
        graceEndsAt: tutorSubscriptions.graceEndsAt,
      })
      .from(tutorSubscriptions)
      .where(eq(tutorSubscriptions.tenantId, tenantId));
  const out: TutorSubscriptionRecord[] = [];
  for (const r of rows) {
    if (!isTutorSku(r.tutorSku)) continue;
    out.push({
      tutorSku: r.tutorSku,
      status: normalizeTutorSubscriptionStatus(r.status),
      graceEndsAt: r.graceEndsAt ?? null,
    });
  }
  return out;
}

export async function loadEntitlementContextForTenant(db: any, tenantId: string) {
  const [subscription, tutorSubs] = await Promise.all([
    loadSubscriptionForTenant(db, tenantId),
    loadTutorSubscriptionsForTenant(db, tenantId),
  ]);
  return { subscription, tutorSubscriptions: tutorSubs };
}

export interface CheckTutorAccessArgs {
  db: any;
  tenantId: string;
  tutorSku: string;
  /** Clock for add-on grace expiry; defaults to now. */
  now?: Date;
}

/**
 * Authoritative tutor-access decision used at session start. Falls
 * through to "entitled: included" when `AIVO_ALLOW_UNGATED_TUTORS=true`
 * for local dev. Otherwise an unknown SKU or missing subscription
 * returns `entitled: false` with an actionable upgrade path.
 */
export async function checkTutorAccess({
  db,
  tenantId,
  tutorSku,
  now = new Date(),
}: CheckTutorAccessArgs): Promise<EntitlementResult> {
  if (!isTutorSku(tutorSku)) {
    return {
      entitled: false,
      reason: "not_entitled",
      requiredSku: "ADDON_TUTOR_ELA",
      upgradePath: "purchase_addon",
    };
  }
  if (ALLOW_UNGATED_TUTORS) {
    return {
      entitled: true,
      reason: "included",
      requiredSku: tutorSku,
      upgradePath: "purchase_addon",
    };
  }
  const ctx = await loadEntitlementContextForTenant(db, tenantId);
  return evaluateTutorEntitlement({
    subscription: ctx.subscription,
    tutorSubscriptions: ctx.tutorSubscriptions,
    tutorSku,
    pastDueGracePolicy: PAST_DUE_GRACE_POLICY,
    now,
  });
}

/** Mostly for service-token callers that already know the user's tenant. */
export async function resolveTenantForUser(db: any, userId: string): Promise<string | null> {
  if (!userId) return null;
  const [row] = await db
    .select({ tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId));
  return row?.tenantId ?? null;
}

// ── Per-learner session gate + metering ─────────────────────────────────────

export interface LearnerSessionGateArgs {
  db: any;
  learnerId: string;
  tenantId: string | null;
  tutorKey: TutorKey;
  /** Explicit subject when the caller knows it (homework detection). */
  subjectId?: SubjectId | null;
  timeZone?: string;
}

export interface LearnerSessionGateResult {
  access: LearnerTutorAccess;
  subjectId: SubjectId;
  usageWeek: string;
}

/**
 * The authoritative per-learner tutor-session gate. Unlike the tenant-level
 * `checkTutorAccess`, this resolves the learner's EFFECTIVE plan (per-learner
 * assignment → tenant subscription → Free) and consults the weekly usage
 * ledger, so a Free learner gets exactly the promised 2 core tutors with the
 * pooled 60-minute weekly quota — enforced here, server-side, at session
 * start. Honors AIVO_ALLOW_UNGATED_TUTORS for local dev.
 */
export async function checkLearnerSessionAccess(
  args: LearnerSessionGateArgs,
): Promise<LearnerSessionGateResult | null> {
  if (ALLOW_UNGATED_TUTORS) return null; // null = ungated (dev/test)
  return resolveTutorSessionAccess(args.db, {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId ?? null,
    requestedAt: new Date(),
    timeZone: args.timeZone,
  });
}

/** The standard 403 payload for a denied per-learner session gate. */
export function sessionDenialPayload(access: LearnerTutorAccess) {
  return {
    error:
      access.denialReason === "quota_exhausted"
        ? "Weekly tutor time reached"
        : "Tutor not included in current subscription",
    reason: access.denialReason,
    planId: access.planId,
    tutorKey: access.tutorKey,
    subjectId: access.subjectId,
    usageLimited: access.usageLimited,
    weeklyLimitSeconds: access.weeklyLimitSeconds,
    remainingSeconds: access.remainingSeconds,
    resetsAt: access.resetsAt,
    recommendedPlanId: access.recommendedPlanId,
    alsoOfferPlanId: access.alsoOfferPlanId,
    upgradeAction: access.upgradeAction,
  };
}

export interface MeterSessionStartArgs {
  db: any;
  learnerId: string;
  tenantId: string | null;
  gate: LearnerSessionGateResult;
  tutorKey: TutorKey;
  /** The tutor/agent/homework session row this usage session meters. */
  sessionId: string;
  sourcePlatform: string;
}

/**
 * Open a weekly-pool reservation for a usage-limited (Free) learner's tutor
 * session. Returns the usage snapshot for the start response, or null for
 * unlimited plans. Best-effort: a metering failure must not block the
 * session (the sweeper and completion reconcile), but it is logged upstream.
 */
export async function meterTutorSessionStart(
  args: MeterSessionStartArgs,
): Promise<{
  usageSessionId: string;
  reservedSeconds: number;
  weeklyLimitSeconds: number | null;
  remainingSeconds: number | null;
  resetsAt: string | null;
} | null> {
  const { access } = args.gate;
  if (!access.allowed || !access.usageLimited) return null;
  const reservation = await reserveUsage(args.db, {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    planId: access.planId,
    planVersion: access.planVersion,
    subjectId: args.gate.subjectId,
    tutorKey: args.tutorKey,
    week: args.gate.usageWeek,
    requestedSeconds: DEFAULT_RESERVE_SECONDS,
    sourcePlatform: args.sourcePlatform,
    lessonSessionId: args.sessionId,
  });
  return {
    usageSessionId: reservation.sessionId,
    reservedSeconds: reservation.reservedSeconds,
    weeklyLimitSeconds: access.weeklyLimitSeconds,
    remainingSeconds: access.remainingSeconds,
    resetsAt: access.resetsAt,
  };
}
