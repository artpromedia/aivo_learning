/**
 * Per-learner plan assignment + Pro subject-selection persistence.
 *
 * Consumer subscriptions are assigned to LEARNERS: a Stripe subscription
 * carries `aivo_learner_id` metadata, and this module reconciles a
 * `learner_plan_assignments` row (plus `learner_subject_selections` for
 * Pro) from the webhook.
 *
 * The billing model is strictly PER LEARNER:
 *   1. every subscription covers exactly ONE learner — never two;
 *   2. a parent may add any number of learners, each with its own
 *      independent subscription (a new learner starts on Free);
 *   3. one Stripe subscription item maps to one learner, enforced both here
 *      (reconcile guard) and by the partial-unique DB index.
 *
 * The read path (`loadLearnerEffectivePlan`) prefers the per-learner
 * assignment; the legacy tenant-subscription fallback survives ONLY for
 * single-learner tenants (grandfathered customers keep access, but one
 * tenant subscription can never fan out to several learners).
 */

import { and, desc, eq, inArray } from "drizzle-orm";
import { authorizeEnrollment, hasEnrollmentPolicy, withEnrollmentTransaction } from "./enrollment-qualification.js";
import {
  effectiveLearnerPlanAssignments,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerPlanAssignments,
  learnerSubjectSelections,
  seatPools,
  subscriptions,
  learners,
  tenants,
} from "@aivo/db";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  getConsumerOffer,
  normalizeStoredPlan,
  validateProSubjectSelections,
  isSubjectId,
  isProSelectableSubject,
  PLAN_CATALOG,
  tenantRowGrant,
  type PlanId,
  type SubjectId,
} from "@aivo/billing-entitlements";
import { LearnerPlanResolutionError } from "@aivo/entitlement-runtime";
import { billingRouteLog } from "./route-log.js";

/**
 * D-13: true only for Postgres `undefined_table` (SQLSTATE 42P01), which is
 * what a minimal unit-test database without the seat tables raises. Every
 * other read failure means the learner's plan is unknown and must not
 * resolve to Free.
 */
function isUndefinedTable(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "42P01" || e?.cause?.code === "42P01";
}

const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

/** Map a Stripe subscription status to a learner-assignment status. */
export function assignmentStatusFromStripe(stripeStatus: string | null | undefined): string {
  switch ((stripeStatus ?? "").toLowerCase()) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
    case "cancelled":
    case "unpaid":
    case "incomplete_expired":
      return "canceled";
    default:
      return "inactive";
  }
}

/**
 * BE-05: a provider payment that cannot be bound to exactly one learner of
 * the paying tenant. Thrown (never swallowed) so the provider event stays
 * retryable and, once retries are exhausted, dead-letters for an operator to
 * reconcile. `reason` is safe to log; it carries no learner content.
 */
export class LearnerAssignmentReconciliationError extends Error {
  constructor(
    readonly reason:
      | "learner_not_found"
      | "learner_tenant_mismatch"
      | "subscription_item_conflict",
    message: string,
  ) {
    super(message);
    this.name = "LearnerAssignmentReconciliationError";
  }
}

export interface ReconcileAssignmentInput {
  learnerId: string;
  tenantId: string | null;
  accountOwnerId: string | null;
  /** Stored plan value (canonical or legacy). */
  plan: string;
  stripeStatus: string | null;
  stripeSubscriptionId?: string | null;
  subscriptionItemId: string | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  /** Comma-separated or array of Pro additional subjects from checkout metadata. */
  selectedSubjects?: string[] | string | null;
  /**
   * The consumer offer version of the PURCHASE RECORD: the offer of the
   * provider price or store product the subscription is billed on, else the
   * offer stamped on the checkout. `null` when the provider record names
   * none. See `assignmentPlanVersion`.
   */
  offerVersion?: string | null;
}

/** The existing assignment facts `assignmentPlanVersion` reads. */
export interface ExistingAssignmentVersionFacts {
  planId: string;
  planVersion: string | null;
  status: string;
  subscriptionItemId: string | null;
}

/**
 * The `plan_version` a reconciled assignment carries.
 *
 * A learner's rights are read from this stamp, so it must name the offer the
 * family actually bought and must NOT drift when the offer on sale changes:
 *
 *   1. The purchase record wins. When the provider record names a registered
 *      offer (the billed price or store product maps to one), that is the
 *      version. This also covers an explicit switch: moving a subscription
 *      to another offer's price moves its rights with it.
 *   2. Otherwise the stamp is STICKY: a renewal, a status change or a replay
 *      for the same plan keeps the version already stored. Before this rule
 *      every provider event rewrote the stamp to the current catalog version,
 *      which would have moved every existing subscriber onto a new offer at
 *      their next renewal.
 *   3. A new assignment whose purchase record names no offer is baseline. It
 *      is never given the offer on sale by default.
 */
export function assignmentPlanVersion(args: {
  planId: PlanId;
  incomingOfferVersion: string | null | undefined;
  incomingSubscriptionItemId: string | null | undefined;
  existing: ExistingAssignmentVersionFacts | null | undefined;
}): string {
  // Enterprise assignments are contract-governed; the stamp is the catalog's.
  if (args.planId === "enterprise") return PLAN_CATALOG.enterprise.version;
  const incoming = getConsumerOffer(args.incomingOfferVersion)?.version ?? null;
  if (incoming) return incoming;
  const existing = args.existing;
  if (existing && existing.planId === args.planId && (existing.planVersion ?? "").trim() !== "") {
    const live = ACTIVE_ASSIGNMENT_STATUSES.includes(existing.status);
    const sameSubscription =
      !!existing.subscriptionItemId &&
      existing.subscriptionItemId === (args.incomingSubscriptionItemId ?? null);
    if (live || sameSubscription) return existing.planVersion as string;
  }
  return BASELINE_CONSUMER_OFFER_VERSION;
}

/**
 * Upsert the learner's single plan assignment (one row per learner; the
 * partial-unique index keeps at most one in an active-ish state) and, for
 * Pro, reconcile the additional-subject selections.
 */
export async function reconcileLearnerAssignment(
  db: any,
  input: ReconcileAssignmentInput,
): Promise<{ assignmentId: string; planId: PlanId } | null> {
  if (hasEnrollmentPolicy(db) && ACTIVE_ASSIGNMENT_STATUSES.includes(assignmentStatusFromStripe(input.stripeStatus))) {
    return withEnrollmentTransaction(db, { operation: "provider-assignment", tenantId: input.tenantId, learnerId: input.learnerId, planId: normalizeStoredPlan(input.plan).planId, subjects: parseSelectedSubjects(input.selectedSubjects) }, (tx) => reconcileLearnerAssignmentInTransaction(tx, input));
  }
  return reconcileLearnerAssignmentInTransaction(db, input);
}

async function reconcileLearnerAssignmentInTransaction(
  db: any,
  input: ReconcileAssignmentInput,
): Promise<{ assignmentId: string; planId: PlanId } | null> {
  if (!input.learnerId) return null;
  const norm = normalizeStoredPlan(input.plan);
  const planId = norm.planId;
  const status = assignmentStatusFromStripe(input.stripeStatus);

  // One subscription ↔ one learner, structurally. A Stripe subscription item
  // must never grant access to two learners; if this item is already live on
  // a DIFFERENT learner, the webhook payload is wrong (or tampered) — fail
  // loud so the event dead-letters and a human sees it, instead of silently
  // double-granting one payment. The partial-unique DB index
  // (learner_plan_assignments_item_active_unique) backstops this under
  // concurrency.
  if (input.subscriptionItemId && ACTIVE_ASSIGNMENT_STATUSES.includes(status)) {
    const [holder] = await db
      .select({
        id: learnerPlanAssignments.id,
        learnerId: learnerPlanAssignments.learnerId,
      })
      .from(learnerPlanAssignments)
      .where(
        and(
          eq(learnerPlanAssignments.subscriptionItemId, input.subscriptionItemId),
          inArray(learnerPlanAssignments.status, ACTIVE_ASSIGNMENT_STATUSES),
        ),
      )
      .limit(1);
    if (holder && holder.learnerId !== input.learnerId) {
      throw new LearnerAssignmentReconciliationError(
        "subscription_item_conflict",
        `subscription item ${input.subscriptionItemId} is already assigned to learner ` +
          `${holder.learnerId}; refusing to assign it to ${input.learnerId} — ` +
          `one subscription covers exactly one learner`,
      );
    }
  }

  // BE-05: a GRANT must name a learner of the paying tenant. The learner id
  // comes from server-stamped checkout metadata, but a stale or mis-stamped
  // id must never hand one family's payment to another tenant's child.
  if (ACTIVE_ASSIGNMENT_STATUSES.includes(status) && input.tenantId) {
    const [learnerRow] = await db
      .select({ id: learners.id, tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, input.learnerId))
      .limit(1);
    if (!learnerRow) {
      throw new LearnerAssignmentReconciliationError(
        "learner_not_found",
        `payment names learner ${input.learnerId}, which does not exist; refusing to grant`,
      );
    }
    if (learnerRow.tenantId !== input.tenantId) {
      throw new LearnerAssignmentReconciliationError(
        "learner_tenant_mismatch",
        `payment for tenant ${input.tenantId} names learner ${input.learnerId} of another tenant; refusing to grant`,
      );
    }
  }

  // Resolve our subscription row id by exact Stripe subscription id so
  // multi-learner households never cross-link a sibling's subscription row.
  // BE-05: when the provider names a subscription, only THAT row may be
  // linked. The old fallback picked the tenant's most recently updated
  // subscription, which in a two-child household can be the other child's.
  let subscriptionId: string | null = null;
  if (input.stripeSubscriptionId) {
    const [byStripeSub] = await db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, input.stripeSubscriptionId))
      .limit(1);
    subscriptionId = byStripeSub?.id ?? null;
  } else if (input.subscriptionItemId && input.tenantId) {
    // Store rails (Apple / Google) carry no Stripe subscription id. Link the
    // tenant's subscription row only when it is unambiguous: exactly one.
    const rows = await db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(eq(subscriptions.tenantId, input.tenantId))
      .orderBy(desc(subscriptions.updatedAt))
      .limit(2);
    subscriptionId = rows.length === 1 ? (rows[0]?.id ?? null) : null;
  }

  const existing = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, input.learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt))
    .limit(1);

  const values = {
    planId,
    planVersion: assignmentPlanVersion({
      planId,
      incomingOfferVersion: input.offerVersion,
      incomingSubscriptionItemId: input.subscriptionItemId,
      existing: existing[0] ?? null,
    }),
    subscriptionId,
    subscriptionItemId: input.subscriptionItemId ?? null,
    status,
    currentPeriodStart: input.currentPeriodStart ?? null,
    currentPeriodEnd: input.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: input.cancelAtPeriodEnd,
    sponsorshipType: norm.sponsorshipType,
    accountOwnerId: input.accountOwnerId ?? null,
    updatedAt: new Date(),
  };

  let assignmentId: string;
  if (ACTIVE_ASSIGNMENT_STATUSES.includes(status) && (!existing[0] || !ACTIVE_ASSIGNMENT_STATUSES.includes(existing[0].status) || existing[0].planId !== planId)) {
    await authorizeEnrollment(db, { operation: "provider-assignment", tenantId: input.tenantId, learnerId: input.learnerId, planId, subjects: parseSelectedSubjects(input.selectedSubjects) });
  }
  if (existing[0]) {
    await db
      .update(learnerPlanAssignments)
      .set(values)
      .where(eq(learnerPlanAssignments.id, existing[0].id));
    assignmentId = existing[0].id;
  } else {
    const [inserted] = await db
      .insert(learnerPlanAssignments)
      .values({
        learnerId: input.learnerId,
        tenantId: input.tenantId ?? "",
        ...values,
        effectiveAt: new Date(),
      })
      .returning({ id: learnerPlanAssignments.id });
    assignmentId = inserted.id;
  }

  // Apply Pro additional-subject selections from checkout metadata.
  if (planId === "pro") {
    const desired = ACTIVE_ASSIGNMENT_STATUSES.includes(status) ? parseSelectedSubjects(input.selectedSubjects) : [];
    await applyLearnerSubjectSelections(db, {
      learnerId: input.learnerId,
      subjectIds: desired,
      subscriptionItemId: input.subscriptionItemId ?? null,
      selectedBy: input.accountOwnerId ?? null,
    });
  }

  return { assignmentId, planId };
}

export function parseSelectedSubjects(
  raw: string[] | string | null | undefined,
): SubjectId[] {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : [];
  const out: SubjectId[] = [];
  for (const p of parts) {
    const id = p.trim();
    if (isSubjectId(id) && isProSelectableSubject(id)) out.push(id);
  }
  // Cap at the plan limit, drop duplicates, keep order.
  const deduped = [...new Set(out)].slice(0, PLAN_CATALOG.pro.selectableSubjectLimit);
  return deduped;
}

export interface ApplySelectionsInput {
  learnerId: string;
  subjectIds: SubjectId[];
  subscriptionItemId?: string | null;
  selectedBy?: string | null;
}

export interface ApplySelectionsResult {
  ok: boolean;
  error?: string;
  active: SubjectId[];
}

/**
 * Set the learner's active Pro selections to exactly `subjectIds`.
 * Validates the 2-cap and the selectable pool, deactivates removed
 * subjects (preserving history), and inserts new ones. Runs in a
 * transaction so the cap holds under concurrency.
 */
export async function applyLearnerSubjectSelections(
  db: any,
  input: ApplySelectionsInput,
): Promise<ApplySelectionsResult> {
  const validation = validateProSubjectSelections(input.subjectIds);
  if (!validation.valid) {
    return { ok: false, error: validation.error, active: [] };
  }
  const desired = new Set<SubjectId>(input.subjectIds);

  const run = async (tx: any): Promise<ApplySelectionsResult> => {
    if (hasEnrollmentPolicy(db) && input.subjectIds.length > 0) {
      const [learner] = await tx.select().from(learners).where(eq(learners.id, input.learnerId)).limit(1);
      if (!learner) throw new Error("learner_not_found");
      await authorizeEnrollment(db, { operation: "subjects", tenantId: learner.tenantId, learnerId: input.learnerId, planId: "pro", subjects: input.subjectIds }, tx);
    }
    const current = await tx
      .select()
      .from(learnerSubjectSelections)
      .where(
        and(
          eq(learnerSubjectSelections.learnerId, input.learnerId),
          eq(learnerSubjectSelections.status, "active"),
        ),
      );
    const currentIds = new Set<string>(current.map((r: any) => r.subjectId));

    // Deactivate removed selections (preserve progress/history).
    const toRemove = current.filter((r: any) => !desired.has(r.subjectId as SubjectId));
    if (toRemove.length > 0) {
      await tx
        .update(learnerSubjectSelections)
        .set({ status: "removed", removedAt: new Date(), updatedAt: new Date() })
        .where(
          inArray(
            learnerSubjectSelections.id,
            toRemove.map((r: any) => r.id),
          ),
        );
    }

    // Insert newly-added selections.
    for (const subjectId of desired) {
      if (currentIds.has(subjectId)) continue;
      await tx
        .insert(learnerSubjectSelections)
        .values({
          learnerId: input.learnerId,
          subscriptionItemId: input.subscriptionItemId ?? null,
          subjectId,
          status: "active",
          selectedBy: input.selectedBy ?? null,
          effectiveAt: new Date(),
        })
        .onConflictDoNothing();
    }
    return { ok: true, active: [...desired], error: undefined };
  };

  if (typeof db.transaction === "function") {
    return db.transaction(run);
  }
  return run(db);
}

export interface EffectivePlan {
  isFamilyTrial?: boolean;
  source: "assignment" | "tenant" | "none";
  learnerId: string;
  tenantId: string | null;
  planId: PlanId;
  planVersion: string;
  status: string;
  sponsorshipType: "free" | "consumer" | "enterprise";
  storedPlan: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  enterpriseContractId: string | null;
  selectedSubjects: SubjectId[];
  accountOwnerId: string | null;
}

function isSponsoredAssignmentExpired(assignment: any, now: Date): boolean {
  if (assignment?.sponsorshipType !== "enterprise") return false;
  const status = String(assignment.status ?? "").trim().toLowerCase();
  if (status === "expired" || status === "suspended") return true;
  const graceEnd = assignment.graceEndsAt ? new Date(assignment.graceEndsAt).getTime() : null;
  if (graceEnd != null && Number.isFinite(graceEnd)) return graceEnd <= now.getTime();
  const periodEnd = assignment.currentPeriodEnd ? new Date(assignment.currentPeriodEnd).getTime() : null;
  if (periodEnd != null && Number.isFinite(periodEnd)) return periodEnd <= now.getTime();
  return false;
}

function contractLiveState(contract: any, now: Date): { live: boolean; status: string } {
  const rawStatus = String(contract.status ?? "active").trim().toLowerCase();
  if (rawStatus === "suspended" || rawStatus === "expired") return { live: false, status: rawStatus };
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

/**
 * The learner's effective plan: the per-learner assignment (or active
 * enterprise seat assignment) when present, else the tenant subscription
 * (grandfathered single-learner fallback), else Free.
 */
export async function loadLearnerEffectivePlan(
  db: any,
  learnerId: string,
  tenantId: string | null,
  now: Date = new Date(),
): Promise<EffectivePlan> {
  const [assignment] = await db
    .select()
    .from(effectiveLearnerPlanAssignments)
    .where(eq(effectiveLearnerPlanAssignments.learnerId, learnerId))
    .orderBy(desc(effectiveLearnerPlanAssignments.createdAt))
    .limit(1);

  const selections = await loadActiveSelections(db, learnerId);

  if (assignment && ACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status)) {
    if (!isSponsoredAssignmentExpired(assignment, now)) {
      return {
        source: "assignment",
        learnerId,
        tenantId: assignment.tenantId ?? tenantId,
        planId: assignment.planId as PlanId,
        planVersion: assignment.planVersion,
        isFamilyTrial: assignment.isFamilyTrial === true,
        status: assignment.status,
        sponsorshipType: (assignment.sponsorshipType ?? "consumer") as EffectivePlan["sponsorshipType"],
        storedPlan: assignment.planId,
        currentPeriodEnd: assignment.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: Boolean(assignment.cancelAtPeriodEnd),
        enterpriseContractId: assignment.enterpriseContractId ?? null,
        selectedSubjects: selections,
        accountOwnerId: assignment.accountOwnerId ?? null,
      };
    }
  }

  // J1.2: Active enterprise seat assignment covers learners 1..N under a
  // district or sponsor contract without falling back to the 1-learner rule.
  try {
    const [seat] = await db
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
    if (seat) {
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
      if (contract) {
        const validity = contractLiveState(contract, now);
        if (validity.live) {
          let poolPlanId: string | null = null;
          try {
            const [pool] = await db
              .select({ planId: seatPools.planId })
              .from(seatPools)
              .where(eq(seatPools.tenantId, contract.tenantId))
              .limit(1);
            poolPlanId = pool?.planId ?? null;
          } catch (err) {
            if (!isUndefinedTable(err)) {
              billingRouteLog.logger.error({ learnerId }, "seat pool read failed while resolving a learner plan");
              throw new LearnerPlanResolutionError(
                "seat_pool_lookup_failed",
                learnerId,
                "The contract's seat pool could not be read, so the learner's plan tier is unknown.",
                { cause: err },
              );
            }
            poolPlanId = null;
          }
          const norm = normalizeStoredPlan(poolPlanId ?? "enterprise");
          return {
            source: "assignment",
            learnerId,
            tenantId: tenantId ?? contract.tenantId,
            planId: norm.planId,
            planVersion: PLAN_CATALOG[norm.planId].version,
            isFamilyTrial: false,
            status: validity.status,
            sponsorshipType: "enterprise",
            storedPlan: poolPlanId ?? norm.planId,
            currentPeriodEnd: contract.endsAt ?? null,
            cancelAtPeriodEnd: false,
            enterpriseContractId: contract.id,
            selectedSubjects: selections,
            accountOwnerId: null,
          };
        }
      } else {
        throw new LearnerPlanResolutionError(
          "enterprise_contract_missing",
          learnerId,
          "The learner's active enterprise seat points at a missing contract.",
        );
      }
    }
  } catch (err) {
    if (err instanceof LearnerPlanResolutionError) throw err;
    if (!isUndefinedTable(err)) {
      billingRouteLog.logger.error({ learnerId }, "enterprise seat read failed while resolving a learner plan");
      throw new LearnerPlanResolutionError(
        "enterprise_seat_lookup_failed",
        learnerId,
        "The learner's enterprise seat could not be read, so their plan is unknown.",
        { cause: err },
      );
    }
    // Seat tables absent (minimal unit-test database): continue to the tenant fallback.
  }

  // Fall back to the tenant subscription (legacy/grandfathered) — but never
  // in a way that lets ONE consumer subscription cover TWO learners.
  if (tenantId) {
    const tenantLearners = await db
      .select({ id: learners.id, releasedAt: learners.districtReleasedAt })
      .from(learners)
      .where(eq(learners.tenantId, tenantId))
      .limit(2);
    // Round 2 / R: a learner released from the district is no longer
    // covered by the district's tenant subscription.
    const fallbackAllowed =
      tenantLearners.length === 0 ||
      (tenantLearners.length === 1 && tenantLearners[0].id === learnerId && !tenantLearners[0].releasedAt);
    const plan = fallbackAllowed ? await loadTenantSubscriptionPlan(db, tenantId) : null;
    if (plan) return { ...plan, learnerId, selectedSubjects: selections };
  }

  // No subscription anywhere → Free.
  return {
    source: "none",
    learnerId,
    tenantId,
    planId: "free",
    planVersion: PLAN_CATALOG.free.version,
    status: "active",
    sponsorshipType: "free",
    storedPlan: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    enterpriseContractId: null,
    selectedSubjects: selections,
    accountOwnerId: null,
  };
}

/**
 * The tenant's newest subscription row resolved as a plan — what the
 * grandfathered fallback above grants when it applies — or null when the
 * tenant has no row, or its row grants nothing (a family's ended
 * sponsorship: the learner then resolves to Free). Callers decide WHETHER
 * the fallback applies (see `loadLearnerEffectivePlan`); this only reads and
 * maps the row.
 */
export async function loadTenantSubscriptionPlan(
  db: any,
  tenantId: string,
): Promise<Omit<EffectivePlan, "learnerId" | "selectedSubjects"> | null> {
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  if (!sub) return null;
  const [tenant] = await db
    .select({ type: tenants.type })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  // The SHARED reading (@aivo/billing-entitlements `tenantRowGrant`), so
  // the entitlement runtime reads a tenant row exactly this way:
  //   - a row past its period end no longer grants access, even if its
  //     stored status is still ACTIVE. Pilot/coupon grants have no renewal
  //     webhook to flip them, so expiry is enforced at read time
  //     (`tenantSubscriptionStatusAt`);
  //   - an ENDED sponsorship on a FAMILY tenant grants nothing, so the child
  //     resolves as having no billing record (Free). On a school, district
  //     or sponsor-org tenant the ended contract keeps governing (denied).
  const grant = tenantRowGrant(sub, tenant?.type ?? null);
  if (!grant) return null;
  return {
    source: "tenant",
    tenantId,
    planId: grant.planId,
    planVersion: PLAN_CATALOG[grant.planId].version,
    status: grant.status,
    sponsorshipType: grant.sponsorshipType,
    storedPlan: grant.storedPlan,
    currentPeriodEnd: sub.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: Boolean(sub.cancelAtPeriodEnd),
    enterpriseContractId: null,
    accountOwnerId: sub.userId ?? null,
  };
}

export async function loadActiveSelections(db: any, learnerId: string): Promise<SubjectId[]> {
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

/** Resolve a learner's tenant + parent for scope checks. */
export async function loadLearnerRow(
  db: any,
  learnerId: string,
): Promise<{
  id: string;
  tenantId: string | null;
  parentId: string | null;
  userId: string | null;
  name: string | null;
  /** Round 2 / R: set once the district released the learner. */
  districtReleasedAt: Date | null;
} | null> {
  const [row] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      userId: learners.userId,
      name: learners.name,
      districtReleasedAt: learners.districtReleasedAt,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}
