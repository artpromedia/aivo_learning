/**
 * Canonical enterprise & sponsor seat-pool engine (Prompt J1.1 / J1.2).
 *
 * ONE seat model for every district, school, and sponsor contract:
 *   - `seat_pools` is the authoritative capacity row (locked `FOR UPDATE` on
 *     every assign, revoke, reassign, and seat-request approval).
 *   - `enterprise_contracts` holds the contract term, grace window, and
 *     provisioned collaboration caps.
 *   - Assigning a learner writes BOTH `enterprise_seat_assignments` AND
 *     `learner_plan_assignments` (with `enterpriseContractId`, `planId`, and
 *     `sponsorshipType = 'enterprise'`) inside the same transaction so
 *     `@aivo/entitlement-runtime`, `billing-svc`, and `family-svc` resolve
 *     every learner (1..N) identically without any 1-learner heuristic.
 *   - `tenants.seat_limit` is kept derived for display compatibility only,
 *     never enforced as a source of truth.
 */
import { and, count, desc, eq, inArray } from "drizzle-orm";
import {
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerPlanAssignments,
  learners,
  seatPools,
  seatRequests,
  tenants,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import {
  normalizeStoredPlan,
  PLAN_CATALOG,
  type PlanId,
} from "@aivo/billing-entitlements";
import { emitBillingAudit } from "./audit.js";

const log = createLogger("billing-svc.enterprise-seats");
const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

export interface ContractCollaborationDefaults {
  parentsPerLearner: number | null;
  caregiversPerLearner: number | null;
  parentInvitedTherapistsPerLearner: number | null;
  parentInvitedTeachersPerLearner: number | null;
  districtAssignedTeachers: number | null;
  districtAssignedTherapists: number | null;
}

function defaultCollaborationCapsForTier(planId: PlanId): ContractCollaborationDefaults {
  if (planId === "pro") {
    const c = PLAN_CATALOG.pro.collaborationLimits;
    return {
      parentsPerLearner: c.parent ?? 2,
      caregiversPerLearner: c.caregiver ?? 1,
      parentInvitedTherapistsPerLearner: c.therapist ?? 1,
      parentInvitedTeachersPerLearner: c.teacher ?? 1,
      districtAssignedTeachers: null,
      districtAssignedTherapists: null,
    };
  }
  if (planId === "premium") {
    const c = PLAN_CATALOG.premium.collaborationLimits;
    return {
      parentsPerLearner: c.parent ?? 2,
      caregiversPerLearner: c.caregiver ?? 2,
      parentInvitedTherapistsPerLearner: c.therapist ?? 2,
      parentInvitedTeachersPerLearner: c.teacher ?? 2,
      districtAssignedTeachers: null,
      districtAssignedTherapists: null,
    };
  }
  // Enterprise contract default: full family + school collaboration caps
  // (unlimited org-assigned teachers/therapists, 2 parents, 2 caregivers,
  // 2 parent-invited therapists, 2 parent-invited teachers).
  return {
    parentsPerLearner: 2,
    caregiversPerLearner: 2,
    parentInvitedTherapistsPerLearner: 2,
    parentInvitedTeachersPerLearner: 2,
    districtAssignedTeachers: null,
    districtAssignedTherapists: null,
  };
}

function isContractExpiredAt(contract: any, now: Date): boolean {
  const status = String(contract.status ?? "active").toLowerCase();
  if (status === "suspended" || status === "expired") return true;
  if (contract.endsAt && new Date(contract.endsAt).getTime() <= now.getTime()) {
    if (contract.graceEndsAt && new Date(contract.graceEndsAt).getTime() > now.getTime()) {
      return false;
    }
    return true;
  }
  return false;
}

async function ensurePoolLocked(tx: any, sponsorTenantId: string) {
  let [pool] = await tx
    .select()
    .from(seatPools)
    .where(eq(seatPools.tenantId, sponsorTenantId))
    .for("update")
    .limit(1);

  if (pool) return pool;

  const [tenant] = await tx
    .select({ id: tenants.id, seatLimit: tenants.seatLimit, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, sponsorTenantId))
    .limit(1);
  if (!tenant) return null;

  const fallbackTotal =
    typeof tenant.seatLimit === "number" && tenant.seatLimit > 0
      ? tenant.seatLimit
      : Number((tenant.settings as any)?.subscription?.limits?.learners ?? 0) || 0;
  if (fallbackTotal <= 0) return null;

  const planId = String((tenant.settings as any)?.subscription?.plan ?? "enterprise").toLowerCase();
  const [created] = await tx
    .insert(seatPools)
    .values({
      tenantId: sponsorTenantId,
      planId,
      total: fallbackTotal,
      allocated: 0,
      used: 0,
      metadata: { materializedFrom: "legacy_tenant_seat_limit" },
    })
    .returning();

  const [locked] = await tx
    .select()
    .from(seatPools)
    .where(eq(seatPools.id, created.id))
    .for("update")
    .limit(1);
  return locked ?? created;
}

async function ensureContractForPool(
  tx: any,
  sponsorTenantId: string,
  pool: any,
  tierPlanId: PlanId,
  now: Date,
) {
  const [existing] = await tx
    .select()
    .from(enterpriseContracts)
    .where(eq(enterpriseContracts.tenantId, sponsorTenantId))
    .orderBy(desc(enterpriseContracts.createdAt))
    .limit(1);

  if (existing) {
    if (!existing.collaborationLimitsProvisioned) {
      const caps = defaultCollaborationCapsForTier(tierPlanId);
      const [patched] = await tx
        .update(enterpriseContracts)
        .set({
          collaborationLimitsProvisioned: true,
          ...caps,
          allowParentInvitations: true,
          allowCaregiverInvitations: true,
          allowTeacherInvitations: true,
          allowTherapistInvitations: true,
          updatedAt: now,
        })
        .where(eq(enterpriseContracts.id, existing.id))
        .returning();
      return patched ?? existing;
    }
    return existing;
  }

  const [tenant] = await tx
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, sponsorTenantId))
    .limit(1);
  const caps = defaultCollaborationCapsForTier(tierPlanId);
  const meta = (pool.metadata ?? {}) as Record<string, any>;
  const startsAt = meta.startsAt ? new Date(meta.startsAt) : now;
  const endsAt = meta.endsAt ? new Date(meta.endsAt) : null;
  const graceEndsAt = meta.graceEndsAt ? new Date(meta.graceEndsAt) : null;

  const [created] = await tx
    .insert(enterpriseContracts)
    .values({
      tenantId: sponsorTenantId,
      organizationName: tenant?.name ?? null,
      pricingModel: "seat",
      seatLimit: pool.total,
      status: "active",
      startsAt,
      endsAt,
      graceEndsAt,
      collaborationLimitsProvisioned: true,
      ...caps,
      allowParentInvitations: true,
      allowCaregiverInvitations: true,
      allowTeacherInvitations: true,
      allowTherapistInvitations: true,
      updatedAt: now,
    })
    .returning();
  return created;
}

async function countActiveContractSeats(tx: any, contractId: string): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(enterpriseSeatAssignments)
    .where(
      and(
        eq(enterpriseSeatAssignments.contractId, contractId),
        eq(enterpriseSeatAssignments.status, "active"),
      ),
    );
  return Number(row?.n ?? 0);
}

async function upsertLearnerSponsoredPlanAssignment(
  tx: any,
  args: {
    learnerId: string;
    learnerTenantId: string;
    accountOwnerId: string | null;
    planId: PlanId;
    contract: any;
    now: Date;
  },
): Promise<string> {
  const planVersion = PLAN_CATALOG[args.planId].version;
  const [existing] = await tx
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, args.learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt))
    .limit(1);

  const patch = {
    tenantId: args.learnerTenantId,
    accountOwnerId: args.accountOwnerId ?? existing?.accountOwnerId ?? null,
    planId: args.planId,
    planVersion,
    status: String(args.contract.status ?? "active").toLowerCase() === "grace" ? "grace" : "active",
    sponsorshipType: "enterprise",
    enterpriseContractId: args.contract.id,
    currentPeriodStart: args.contract.startsAt ?? args.now,
    currentPeriodEnd: args.contract.endsAt ?? null,
    graceEndsAt: args.contract.graceEndsAt ?? null,
    cancelAtPeriodEnd: false,
    updatedAt: args.now,
  };

  if (existing) {
    await tx
      .update(learnerPlanAssignments)
      .set(patch)
      .where(eq(learnerPlanAssignments.id, existing.id));
    return existing.id;
  }

  const [inserted] = await tx
    .insert(learnerPlanAssignments)
    .values({
      learnerId: args.learnerId,
      ...patch,
      effectiveAt: args.now,
    })
    .returning({ id: learnerPlanAssignments.id });
  return inserted.id;
}

export interface AssignEnterpriseSeatInput {
  sponsorTenantId: string;
  learnerId: string;
  /** The learner's own tenant (for sponsored families, stays their B2C_FAMILY tenant). */
  learnerTenantId?: string | null;
  accountOwnerId?: string | null;
  schoolId?: string | null;
  assignedBy?: string | null;
  /** Tier override (e.g. "pro" for a Foundation Pro pool). Defaults to pool.planId. */
  planId?: PlanId;
  now?: Date;
}

export type AssignEnterpriseSeatResult =
  | {
      ok: true;
      idempotent: boolean;
      seatAssignmentId: string;
      planAssignmentId: string;
      contractId: string;
      planId: PlanId;
      pool: { id: string; total: number; used: number; remaining: number };
    }
  | {
      ok: false;
      code:
        | "seat_pool_not_found"
        | "seat_pool_exhausted"
        | "contract_inactive"
        | "learner_not_found";
      error: string;
      total?: number;
      used?: number;
    };

async function assignInTx(
  tx: any,
  input: AssignEnterpriseSeatInput,
): Promise<AssignEnterpriseSeatResult> {
  const now = input.now ?? new Date();
  const pool = await ensurePoolLocked(tx, input.sponsorTenantId);
  if (!pool) {
    return {
      ok: false,
      code: "seat_pool_not_found",
      error: "No seat pool is provisioned for this organization.",
    };
  }

  let learnerTenantId = input.learnerTenantId ?? null;
  let accountOwnerId = input.accountOwnerId ?? null;
  if (!learnerTenantId) {
    const [learner] = await tx
      .select({ id: learners.id, tenantId: learners.tenantId, parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, input.learnerId))
      .limit(1);
    if (!learner) {
      return { ok: false, code: "learner_not_found", error: "Learner not found." };
    }
    learnerTenantId = learner.tenantId;
    accountOwnerId = accountOwnerId ?? learner.parentId ?? null;
  }

  const tierPlanId: PlanId = input.planId ?? normalizeStoredPlan(pool.planId ?? "enterprise").planId;
  const contract = await ensureContractForPool(tx, input.sponsorTenantId, pool, tierPlanId, now);
  if (isContractExpiredAt(contract, now)) {
    return {
      ok: false,
      code: "contract_inactive",
      error: "The organization's contract is expired or suspended.",
    };
  }

  // Idempotent when learner already holds an active seat on this contract.
  const [existingSeat] = await tx
    .select()
    .from(enterpriseSeatAssignments)
    .where(
      and(
        eq(enterpriseSeatAssignments.contractId, contract.id),
        eq(enterpriseSeatAssignments.learnerId, input.learnerId),
        eq(enterpriseSeatAssignments.status, "active"),
      ),
    )
    .limit(1);

  const liveCount = await countActiveContractSeats(tx, contract.id);
  const cap = pool.hardCap != null ? Math.min(pool.total, pool.hardCap) : pool.total;

  if (existingSeat) {
    const planAssignmentId = await upsertLearnerSponsoredPlanAssignment(tx, {
      learnerId: input.learnerId,
      learnerTenantId: learnerTenantId!,
      accountOwnerId,
      planId: tierPlanId,
      contract,
      now,
    });
    if (pool.used !== liveCount) {
      await tx
        .update(seatPools)
        .set({ used: liveCount, updatedAt: now })
        .where(eq(seatPools.id, pool.id));
    }
    return {
      ok: true,
      idempotent: true,
      seatAssignmentId: existingSeat.id,
      planAssignmentId,
      contractId: contract.id,
      planId: tierPlanId,
      pool: {
        id: pool.id,
        total: pool.total,
        used: liveCount,
        remaining: Math.max(0, cap - liveCount),
      },
    };
  }

  if (liveCount >= cap) {
    return {
      ok: false,
      code: "seat_pool_exhausted",
      error: `Seat pool capacity reached (${liveCount}/${cap}).`,
      total: cap,
      used: liveCount,
    };
  }

  const [seat] = await tx
    .insert(enterpriseSeatAssignments)
    .values({
      contractId: contract.id,
      learnerId: input.learnerId,
      tenantId: input.sponsorTenantId,
      schoolId: input.schoolId ?? null,
      assignedBy: input.assignedBy ?? null,
      status: "active",
      assignedAt: now,
      updatedAt: now,
    })
    .returning();

  const planAssignmentId = await upsertLearnerSponsoredPlanAssignment(tx, {
    learnerId: input.learnerId,
    learnerTenantId: learnerTenantId!,
    accountOwnerId,
    planId: tierPlanId,
    contract,
    now,
  });

  const nextUsed = liveCount + 1;
  await tx
    .update(seatPools)
    .set({ used: nextUsed, updatedAt: now })
    .where(eq(seatPools.id, pool.id));

  // Keep tenants.seatLimit synchronized as a derived display field only.
  await tx
    .update(tenants)
    .set({ seatLimit: pool.total, updatedAt: now })
    .where(eq(tenants.id, input.sponsorTenantId));

  await emitBillingAudit(tx, log, {
    eventType: "billing.seats.learner_assigned",
    tenantId: input.sponsorTenantId,
    userId: input.assignedBy ?? null,
    resourceId: seat.id,
    details: {
      learnerId: input.learnerId,
      learnerTenantId,
      contractId: contract.id,
      planId: tierPlanId,
      used: nextUsed,
      total: pool.total,
    },
  });

  return {
    ok: true,
    idempotent: false,
    seatAssignmentId: seat.id,
    planAssignmentId,
    contractId: contract.id,
    planId: tierPlanId,
    pool: {
      id: pool.id,
      total: pool.total,
      used: nextUsed,
      remaining: Math.max(0, cap - nextUsed),
    },
  };
}

/**
 * Assign one learner to an organization's seat pool inside a transaction
 * holding a row lock (`FOR UPDATE`) on `seat_pools`.
 */
export async function assignLearnerEnterpriseSeat(
  db: any,
  input: AssignEnterpriseSeatInput,
): Promise<AssignEnterpriseSeatResult> {
  if (typeof db.transaction === "function") {
    return db.transaction((tx: any) => assignInTx(tx, input));
  }
  return assignInTx(db, input);
}

export interface RevokeEnterpriseSeatInput {
  sponsorTenantId: string;
  learnerId: string;
  revokedBy?: string | null;
  reason?: string | null;
  now?: Date;
}

export type RevokeEnterpriseSeatResult =
  | {
      ok: true;
      revoked: boolean;
      pool: { id: string; total: number; used: number; remaining: number };
    }
  | { ok: false; code: "seat_pool_not_found"; error: string };

async function revokeInTx(
  tx: any,
  input: RevokeEnterpriseSeatInput,
): Promise<RevokeEnterpriseSeatResult> {
  const now = input.now ?? new Date();
  const [pool] = await tx
    .select()
    .from(seatPools)
    .where(eq(seatPools.tenantId, input.sponsorTenantId))
    .for("update")
    .limit(1);
  if (!pool) {
    return {
      ok: false,
      code: "seat_pool_not_found",
      error: "No seat pool found for this organization.",
    };
  }

  const [contract] = await tx
    .select()
    .from(enterpriseContracts)
    .where(eq(enterpriseContracts.tenantId, input.sponsorTenantId))
    .orderBy(desc(enterpriseContracts.createdAt))
    .limit(1);

  if (!contract) {
    return {
      ok: true,
      revoked: false,
      pool: {
        id: pool.id,
        total: pool.total,
        used: pool.used,
        remaining: Math.max(0, (pool.hardCap ?? pool.total) - pool.used),
      },
    };
  }

  const revokedSeats = await tx
    .update(enterpriseSeatAssignments)
    .set({ status: "revoked", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(enterpriseSeatAssignments.contractId, contract.id),
        eq(enterpriseSeatAssignments.learnerId, input.learnerId),
        eq(enterpriseSeatAssignments.status, "active"),
      ),
    )
    .returning({ id: enterpriseSeatAssignments.id });

  await tx
    .update(learnerPlanAssignments)
    .set({ status: "canceled", cancelAtPeriodEnd: false, updatedAt: now })
    .where(
      and(
        eq(learnerPlanAssignments.learnerId, input.learnerId),
        eq(learnerPlanAssignments.enterpriseContractId, contract.id),
        inArray(learnerPlanAssignments.status, ACTIVE_ASSIGNMENT_STATUSES),
      ),
    );

  const liveCount = await countActiveContractSeats(tx, contract.id);
  const cap = pool.hardCap != null ? Math.min(pool.total, pool.hardCap) : pool.total;

  await tx
    .update(seatPools)
    .set({ used: liveCount, updatedAt: now })
    .where(eq(seatPools.id, pool.id));

  if (revokedSeats.length > 0) {
    await emitBillingAudit(tx, log, {
      eventType: "billing.seats.learner_revoked",
      tenantId: input.sponsorTenantId,
      userId: input.revokedBy ?? null,
      resourceId: revokedSeats[0].id,
      details: {
        learnerId: input.learnerId,
        contractId: contract.id,
        reason: input.reason ?? null,
        used: liveCount,
        total: pool.total,
      },
    });
  }

  return {
    ok: true,
    revoked: revokedSeats.length > 0,
    pool: {
      id: pool.id,
      total: pool.total,
      used: liveCount,
      remaining: Math.max(0, cap - liveCount),
    },
  };
}

/**
 * Revoke a learner's enterprise/sponsor seat under the pool row lock.
 * Family data stays intact and the learner immediately floors to Free.
 */
export async function revokeLearnerEnterpriseSeat(
  db: any,
  input: RevokeEnterpriseSeatInput,
): Promise<RevokeEnterpriseSeatResult> {
  if (typeof db.transaction === "function") {
    return db.transaction((tx: any) => revokeInTx(tx, input));
  }
  return revokeInTx(db, input);
}

/**
 * Atomically revoke `fromLearnerId` and assign `toLearnerId` inside a single
 * transaction holding the `seat_pools` row lock (succeeds even at 100% full).
 */
export async function reassignLearnerEnterpriseSeat(
  db: any,
  input: {
    sponsorTenantId: string;
    fromLearnerId: string;
    toLearnerId: string;
    toLearnerTenantId?: string | null;
    toAccountOwnerId?: string | null;
    schoolId?: string | null;
    actorId?: string | null;
    planId?: PlanId;
    reason?: string | null;
    now?: Date;
  },
): Promise<AssignEnterpriseSeatResult> {
  const run = async (tx: any): Promise<AssignEnterpriseSeatResult> => {
    const rev = await revokeInTx(tx, {
      sponsorTenantId: input.sponsorTenantId,
      learnerId: input.fromLearnerId,
      revokedBy: input.actorId ?? null,
      reason: input.reason ?? "seat_reassigned",
      now: input.now,
    });
    if (!rev.ok) return rev;
    return assignInTx(tx, {
      sponsorTenantId: input.sponsorTenantId,
      learnerId: input.toLearnerId,
      learnerTenantId: input.toLearnerTenantId,
      accountOwnerId: input.toAccountOwnerId,
      schoolId: input.schoolId,
      assignedBy: input.actorId ?? null,
      planId: input.planId,
      now: input.now,
    });
  };
  if (typeof db.transaction === "function") {
    return db.transaction(run);
  }
  return run(db);
}

export interface ReviewSeatRequestInput {
  tenantId: string;
  requestId: string;
  decision: "approve" | "deny";
  actorId: string;
  resolutionNotes?: string | null;
  now?: Date;
}

export type ReviewSeatRequestResult =
  | {
      ok: true;
      request: {
        id: string;
        tenantId: string;
        status: "approved" | "denied";
        currentSeats: number;
        requestedSeats: number;
        resolvedAt: string;
        resolvedBy: string;
        resolutionNotes: string | null;
      };
      pool?: { id: string; total: number; allocated: number; used: number };
    }
  | {
      ok: false;
      code: "request_not_found" | "request_already_resolved" | "invalid_requested_seats";
      error: string;
    };

/**
 * Approve or deny a pending `seat_requests` row. Approval atomically updates
 * `seat_pools.total` under a `FOR UPDATE` row lock (plus active
 * `enterprise_contracts.seat_limit` and derived `tenants.seat_limit`).
 */
export async function reviewSeatRequest(
  db: any,
  input: ReviewSeatRequestInput,
): Promise<ReviewSeatRequestResult> {
  const now = input.now ?? new Date();
  const run = async (tx: any): Promise<ReviewSeatRequestResult> => {
    const [reqRow] = await tx
      .select()
      .from(seatRequests)
      .where(and(eq(seatRequests.id, input.requestId), eq(seatRequests.tenantId, input.tenantId)))
      .for("update")
      .limit(1);
    if (!reqRow) {
      return { ok: false, code: "request_not_found", error: "Seat request not found." };
    }
    if (reqRow.status !== "pending") {
      return {
        ok: false,
        code: "request_already_resolved",
        error: `Seat request is already ${reqRow.status}.`,
      };
    }

    const nextStatus = input.decision === "approve" ? "approved" : "denied";
    const notes = input.resolutionNotes?.trim().slice(0, 2000) || null;
    let updatedPool: { id: string; total: number; allocated: number; used: number } | undefined;

    if (input.decision === "approve") {
      let [pool] = await tx
        .select()
        .from(seatPools)
        .where(eq(seatPools.tenantId, input.tenantId))
        .for("update")
        .limit(1);

      if (pool && reqRow.requestedSeats < pool.used) {
        return {
          ok: false,
          code: "invalid_requested_seats",
          error: `Requested seats (${reqRow.requestedSeats}) is below active usage (${pool.used}).`,
        };
      }

      if (!pool) {
        [pool] = await tx
          .insert(seatPools)
          .values({
            tenantId: input.tenantId,
            planId: "enterprise",
            total: reqRow.requestedSeats,
            allocated: 0,
            used: 0,
            metadata: { approvedSeatRequestId: reqRow.id },
          })
          .returning();
      } else {
        [pool] = await tx
          .update(seatPools)
          .set({ total: reqRow.requestedSeats, updatedAt: now })
          .where(eq(seatPools.id, pool.id))
          .returning();
      }

      await tx
        .update(enterpriseContracts)
        .set({ seatLimit: reqRow.requestedSeats, updatedAt: now })
        .where(eq(enterpriseContracts.tenantId, input.tenantId));

      // Derived display mirror only.
      await tx
        .update(tenants)
        .set({ seatLimit: reqRow.requestedSeats, updatedAt: now })
        .where(eq(tenants.id, input.tenantId));

      updatedPool = {
        id: pool.id,
        total: pool.total,
        allocated: pool.allocated,
        used: pool.used,
      };
    }

    const [resolved] = await tx
      .update(seatRequests)
      .set({
        status: nextStatus,
        resolvedAt: now,
        resolvedBy: input.actorId,
        resolutionNotes: notes,
      })
      .where(eq(seatRequests.id, reqRow.id))
      .returning();

    await emitBillingAudit(tx, log, {
      eventType: `billing.seat_request.${nextStatus}`,
      tenantId: input.tenantId,
      userId: input.actorId,
      resourceId: reqRow.id,
      details: {
        currentSeats: reqRow.currentSeats,
        requestedSeats: reqRow.requestedSeats,
        decision: input.decision,
        resolutionNotes: notes,
      },
    });

    return {
      ok: true,
      request: {
        id: resolved.id,
        tenantId: resolved.tenantId,
        status: nextStatus,
        currentSeats: resolved.currentSeats,
        requestedSeats: resolved.requestedSeats,
        resolvedAt: (resolved.resolvedAt instanceof Date ? resolved.resolvedAt : now).toISOString(),
        resolvedBy: input.actorId,
        resolutionNotes: notes,
      },
      ...(updatedPool ? { pool: updatedPool } : {}),
    };
  };

  if (typeof db.transaction === "function") {
    return db.transaction(run);
  }
  return run(db);
}
