/**
 * Resolve a learner's effective plan from the database.
 *
 * One implementation, shared by learning-svc, tutor-svc, and billing-svc so
 * every service answers "what plan is this learner on?" identically:
 *   per-learner assignment → tenant subscription (single-learner tenants
 *   only) → Free.
 *
 * Subscriptions are strictly PER LEARNER: one subscription covers exactly
 * one learner, never two, and a parent may hold any number of per-learner
 * subscriptions. A learner with NO assignment and NO applicable tenant
 * subscription row is on the Free plan (Sage + Nova, 60 pooled
 * minutes/week) — absence of billing records is the Free tier, never
 * "no access".
 *
 * A TENANT row is read through the SHARED reader in @aivo/billing-entitlements
 * (`tenantRowGrant`, which applies `tenantSubscriptionStatusAt`), exactly as
 * billing-svc's `loadTenantSubscriptionPlan` reads it. The lesson and
 * tutor-session gates therefore agree with billing-svc's "is this child
 * covered?" (and with the Free-choice UI built on it) for every stored row
 * (h4 followup, P1):
 *   - a row past its `current_period_end` grants nothing paid at the time of
 *     the request, even while its stored status still says ACTIVE (pilot and
 *     coupon grants have no renewal webhook to flip them);
 *   - an ENDED sponsorship on a FAMILY tenant grants nothing, so the child is
 *     on Free ($0, no card) and keeps learning; on a school, district or
 *     sponsor-org tenant the ended contract keeps governing and access stays
 *     denied — it is never served as a live contract.
 * Before this, the runtime took the row's stored status as-is (no period-end
 * expiry, no trim) and the session gate hard-coded every sponsorship to an
 * ACTIVE contract, so an ended district pilot kept serving enterprise tutor
 * access that billing-svc reported as ended.
 */

import { and, desc, eq } from "drizzle-orm";
import {
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerSubjectSelections,
  learners,
  seatPools,
  subscriptions,
  tenants,
} from "@aivo/db";
import {
  isSubjectId,
  normalizeStoredPlan,
  normalizeSubscriptionStatus,
  tenantRowGrant,
  PLAN_CATALOG,
  type PlanId,
  type SubjectId,
  type SubscriptionStatus,
} from "@aivo/billing-entitlements";

const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

function isAssignmentExpiredAt(
  assignment: {
    status?: string | null;
    sponsorshipType?: string | null;
    currentPeriodEnd?: Date | string | null;
    graceEndsAt?: Date | string | null;
  },
  now: Date,
): boolean {
  if (assignment.sponsorshipType !== "enterprise") return false;
  const status = String(assignment.status ?? "").trim().toLowerCase();
  if (status === "expired" || status === "suspended") return true;
  const graceEnd = assignment.graceEndsAt ? new Date(assignment.graceEndsAt).getTime() : null;
  if (graceEnd != null && Number.isFinite(graceEnd)) {
    return graceEnd <= now.getTime();
  }
  const periodEnd = assignment.currentPeriodEnd ? new Date(assignment.currentPeriodEnd).getTime() : null;
  if (periodEnd != null && Number.isFinite(periodEnd)) {
    return periodEnd <= now.getTime();
  }
  return false;
}

function isContractLiveAt(
  contract: {
    status?: string | null;
    startsAt?: Date | string | null;
    endsAt?: Date | string | null;
    graceEndsAt?: Date | string | null;
  },
  now: Date,
): { live: boolean; status: string } {
  const rawStatus = String(contract.status ?? "active").trim().toLowerCase();
  if (rawStatus === "suspended" || rawStatus === "expired") {
    return { live: false, status: rawStatus };
  }
  if (contract.startsAt && new Date(contract.startsAt).getTime() > now.getTime()) {
    return { live: false, status: "pending" };
  }
  const endsAt = contract.endsAt ? new Date(contract.endsAt).getTime() : null;
  const graceEndsAt = contract.graceEndsAt ? new Date(contract.graceEndsAt).getTime() : null;
  if (endsAt != null && Number.isFinite(endsAt) && endsAt <= now.getTime()) {
    if (graceEndsAt != null && Number.isFinite(graceEndsAt) && graceEndsAt > now.getTime()) {
      return { live: true, status: "grace" };
    }
    return { live: false, status: "expired" };
  }
  if (rawStatus === "grace") {
    if (graceEndsAt != null && Number.isFinite(graceEndsAt) && graceEndsAt <= now.getTime()) {
      return { live: false, status: "expired" };
    }
    return { live: true, status: "grace" };
  }
  return { live: true, status: rawStatus === "pilot" ? "trialing" : "active" };
}

export interface EffectivePlan {
  planId: PlanId;
  planVersion: string;
  storedPlan: string | null;
  /**
   * The resolved status: the assignment's own status, or — for a tenant row —
   * `tenantSubscriptionStatusAt` at the request time (`expired` once the
   * row's period has ended).
   */
  status: string;
  sponsorshipType: "free" | "consumer" | "enterprise";
  selectedSubjects: SubjectId[];
  source: "assignment" | "tenant" | "none";
  /** The seat assignment's contract id, when there is one (billing-svc carries the same). */
  enterpriseContractId: string | null;
  /**
   * Start of the current billing period of a per-learner assignment, and the
   * moment the assignment took effect. A monthly allowance (Homework Helper)
   * is anchored on these. Both `null` when the plan did not come from an
   * assignment.
   */
  currentPeriodStart: Date | null;
  effectiveAt: Date | null;
}

/**
 * A stored status in the resolver's vocabulary — the SHARED reading
 * (`normalizeSubscriptionStatus`: trimmed, case-folded; anything outside the
 * vocabulary — Stripe's `paused` included — is `inactive`, never live). Kept
 * as an export for existing callers; it no longer carries its own copy of the
 * vocabulary.
 */
export function toSubscriptionStatus(raw: string | null | undefined): SubscriptionStatus | "missing" {
  return normalizeSubscriptionStatus(raw);
}

async function loadActiveSelections(db: any, learnerId: string): Promise<SubjectId[]> {
  const rows = await db
    .select({ subjectId: learnerSubjectSelections.subjectId })
    .from(learnerSubjectSelections)
    .where(
      and(
        eq(learnerSubjectSelections.learnerId, learnerId),
        eq(learnerSubjectSelections.status, "active"),
      ),
    );
  const out: SubjectId[] = [];
  for (const r of rows) if (isSubjectId(r.subjectId)) out.push(r.subjectId);
  return out;
}

/**
 * Why a learner's plan could not be resolved. A missing row is never an error
 * (no seat, an ended contract and no tenant subscription all resolve to Free);
 * a failed read, or a seat that points at a contract that does not exist, is.
 * The resolver throws this instead of answering Free, so a database fault or
 * a broken seat never silently downgrades a contracted learner (rule 3:
 * no silent fallbacks).
 */
export type LearnerPlanResolutionErrorCode =
  | "enterprise_seat_lookup_failed"
  | "enterprise_contract_lookup_failed"
  | "enterprise_contract_missing"
  | "seat_pool_lookup_failed";

export class LearnerPlanResolutionError extends Error {
  readonly code: LearnerPlanResolutionErrorCode;
  readonly learnerId: string;
  /** Fastify answers an uncaught instance as a typed, retryable 503 with `code`. */
  readonly statusCode = 503;
  readonly retryable = true;
  constructor(code: LearnerPlanResolutionErrorCode, learnerId: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "LearnerPlanResolutionError";
    this.code = code;
    this.learnerId = learnerId;
  }
}

export function isLearnerPlanResolutionError(err: unknown): err is LearnerPlanResolutionError {
  return err instanceof LearnerPlanResolutionError;
}

async function loadActiveEnterpriseSeatPlan(
  db: any,
  learnerId: string,
  selectedSubjects: SubjectId[],
  now: Date,
): Promise<EffectivePlan | null> {
  let seat: any;
  try {
    [seat] = await db
      .select()
      .from(enterpriseSeatAssignments)
      .where(
        and(
          eq(enterpriseSeatAssignments.learnerId, learnerId),
          eq(enterpriseSeatAssignments.status, "active"),
        ),
      )
      .orderBy(desc(enterpriseSeatAssignments.assignedAt))
      .limit(1);
  } catch (err) {
    throw new LearnerPlanResolutionError(
      "enterprise_seat_lookup_failed",
      learnerId,
      "The learner's enterprise seat could not be read, so their plan is unknown.",
      { cause: err },
    );
  }
  if (!seat) return null;

  let contract: any;
  try {
    [contract] = await db
      .select()
      .from(enterpriseContracts)
      .where(eq(enterpriseContracts.id, seat.contractId))
      .limit(1);
  } catch (err) {
    throw new LearnerPlanResolutionError(
      "enterprise_contract_lookup_failed",
      learnerId,
      "The learner's enterprise contract could not be read, so their plan is unknown.",
      { cause: err },
    );
  }
  if (!contract) {
    throw new LearnerPlanResolutionError(
      "enterprise_contract_missing",
      learnerId,
      `The learner's active enterprise seat points at contract ${String(seat.contractId)}, which does not exist.`,
    );
  }

  const validity = isContractLiveAt(contract, now);
  if (!validity.live) return null;

  let poolPlanId: string | null = null;
  try {
    const [pool] = await db
      .select({ planId: seatPools.planId })
      .from(seatPools)
      .where(eq(seatPools.tenantId, contract.tenantId))
      .limit(1);
    poolPlanId = pool?.planId ?? null;
  } catch (err) {
    throw new LearnerPlanResolutionError(
      "seat_pool_lookup_failed",
      learnerId,
      "The contract's seat pool could not be read, so the learner's plan tier is unknown.",
      { cause: err },
    );
  }

  const norm = normalizeStoredPlan(poolPlanId ?? "enterprise");
  return {
    planId: norm.planId,
    planVersion: PLAN_CATALOG[norm.planId].version,
    storedPlan: poolPlanId ?? norm.planId,
    status: validity.status,
    sponsorshipType: "enterprise",
    selectedSubjects,
    source: "assignment",
    enterpriseContractId: contract.id,
    currentPeriodStart: contract.startsAt ?? null,
    effectiveAt: seat.assignedAt ?? seat.createdAt ?? null,
  };
}

/**
 * The learner's effective plan: per-learner assignment (including active
 * enterprise seat assignments), else the tenant subscription (grandfathered
 * single-learner fallback), else Free.
 *
 * `now` is the instant access is decided for (the session's `requestedAt`):
 * a tenant row or sponsored assignment whose period + grace ended before it
 * floors to Free.
 */
export async function loadLearnerPlan(
  db: any,
  learnerId: string,
  tenantId: string | null,
  now: Date = new Date(),
): Promise<EffectivePlan> {
  const selectedSubjects = await loadActiveSelections(db, learnerId);

  const [assignment] = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt))
    .limit(1);
  if (assignment && ACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status)) {
    if (!isAssignmentExpiredAt(assignment, now)) {
      return {
        planId: assignment.planId as PlanId,
        planVersion: assignment.planVersion,
        storedPlan: assignment.planId,
        status: assignment.status,
        sponsorshipType: (assignment.sponsorshipType ?? "consumer") as EffectivePlan["sponsorshipType"],
        selectedSubjects,
        source: "assignment",
        enterpriseContractId: assignment.enterpriseContractId ?? null,
        currentPeriodStart: assignment.currentPeriodStart ?? null,
        effectiveAt: assignment.effectiveAt ?? assignment.createdAt ?? null,
      };
    }
  }

  // J1.2: Active per-learner enterprise seat assignment (district or sponsor
  // contract). Covers any number of learners (1..N) without ever falling back
  // to the 1-learner tenant heuristic.
  const seatPlan = await loadActiveEnterpriseSeatPlan(db, learnerId, selectedSubjects, now);
  if (seatPlan) return seatPlan;

  // Tenant fallback (legacy/grandfathered) — never lets ONE consumer
  // subscription cover TWO learners. Subscriptions are strictly per learner,
  // so the fallback only applies while sharing is structurally impossible:
  // 0 learner rows for the tenant, or exactly 1 and it is this learner.
  // Mirrors billing-svc's loadLearnerEffectivePlan — keep the two in sync.
  if (tenantId) {
    const tenantLearners = await db
      .select({ id: learners.id, releasedAt: learners.districtReleasedAt })
      .from(learners)
      .where(eq(learners.tenantId, tenantId))
      .limit(2);
    // Round 2 / R: a learner released from the district is no longer
    // covered by the district's tenant subscription (mirrors billing-svc).
    const fallbackAllowed =
      tenantLearners.length === 0 ||
      (tenantLearners.length === 1 && tenantLearners[0].id === learnerId && !tenantLearners[0].releasedAt);
    const [sub] = fallbackAllowed
      ? await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.tenantId, tenantId))
          .orderBy(desc(subscriptions.updatedAt))
          .limit(1)
      : [undefined];
    if (sub) {
      const [tenant] = await db
        .select({ type: tenants.type })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      // The SHARED reading of a tenant row: read-time period-end expiry, and
      // an ended sponsorship floors to Free for every tenant type (J1.5).
      const grant = tenantRowGrant(sub, tenant?.type ?? null, now);
      if (grant) {
        return {
          planId: grant.planId,
          planVersion: PLAN_CATALOG[grant.planId].version,
          storedPlan: grant.storedPlan,
          status: grant.status,
          sponsorshipType: grant.sponsorshipType,
          selectedSubjects,
          source: "tenant",
          enterpriseContractId: null,
          currentPeriodStart: null,
          effectiveAt: null,
        };
      }
    }
  }

  return {
    planId: "free",
    planVersion: PLAN_CATALOG.free.version,
    storedPlan: null,
    status: "active",
    sponsorshipType: "free",
    selectedSubjects,
    source: "none",
    enterpriseContractId: null,
    currentPeriodStart: null,
    effectiveAt: null,
  };
}
