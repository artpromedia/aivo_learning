/**
 * Transactional per-learner seat-pool claim for identity-svc learner
 * provisioning paths (district creation, school creation, and SIS/SCIM/CSV
 * rostering — Prompt J1.1 & J1.2).
 *
 * Enforces `seat_pools` under a `FOR UPDATE` row lock (retiring lock-free
 * `tenants.seat_limit` as an enforcement source of truth) and writes BOTH
 * `enterprise_seat_assignments` AND `learner_plan_assignments` so every
 * rostered learner (1..N) resolves to the contract's plan and collaboration
 * caps immediately.
 */
import { and, count, desc, eq } from "drizzle-orm";
import {
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerPlanAssignments,
  seatPools,
  tenants,
} from "@aivo/db";
import { normalizeStoredPlan, PLAN_CATALOG, type PlanId } from "@aivo/billing-entitlements";

export interface ClaimTenantSeatResult {
  ok: true;
  skipped?: boolean;
  contractId?: string;
  planId?: PlanId;
  used?: number;
  total?: number;
}

export interface ClaimTenantSeatExhausted {
  ok: false;
  code: "seat_pool_exhausted" | "contract_inactive";
  error: string;
  used: number;
  total: number;
}

function defaultCapsForPlan(planId: PlanId) {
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
  return {
    parentsPerLearner: 2,
    caregiversPerLearner: 2,
    parentInvitedTherapistsPerLearner: 2,
    parentInvitedTeachersPerLearner: 2,
    districtAssignedTeachers: null,
    districtAssignedTherapists: null,
  };
}

/**
 * Lock the tenant's `seat_pools` row (`FOR UPDATE`) and verify capacity before
 * inserting a B2B learner. If the tenant is `B2C_FAMILY` (consumer per-learner
 * model) or has no pool and no legacy seat cap, returns `{ ok: true, skipped: true }`.
 */
export async function checkTenantSeatCapacityLocked(
  tx: any,
  tenantId: string,
): Promise<
  | { ok: true; skipped: boolean; pool: any | null; used: number; cap: number | null }
  | ClaimTenantSeatExhausted
> {
  const [tenant] = await tx
    .select({
      id: tenants.id,
      type: tenants.type,
      licensingTier: tenants.licensingTier,
      seatLimit: tenants.seatLimit,
      settings: tenants.settings,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);

  if (!tenant) return { ok: true, skipped: true, pool: null, used: 0, cap: null };
  const tier =
    tenant.licensingTier ||
    (tenant.type === "B2C_FAMILY" ? "B2C_PARENT_PAY" : "B2B_SEAT_LICENSED");
  if (tier !== "B2B_SEAT_LICENSED") {
    return { ok: true, skipped: true, pool: null, used: 0, cap: null };
  }

  let [pool] = await tx
    .select()
    .from(seatPools)
    .where(eq(seatPools.tenantId, tenantId))
    .for("update")
    .limit(1);

  // Lazily materialize a seat_pools row from legacy seatLimit if one hasn't
  // been provisioned yet so enforcement still runs through the single pool model.
  if (!pool && typeof tenant.seatLimit === "number" && tenant.seatLimit > 0) {
    const planId = String((tenant.settings as any)?.subscription?.plan ?? "enterprise").toLowerCase();
    const [created] = await tx
      .insert(seatPools)
      .values({
        tenantId,
        planId,
        total: tenant.seatLimit,
        allocated: 0,
        used: 0,
        metadata: { materializedFrom: "legacy_tenant_seat_limit" },
      })
      .returning();
    [pool] = await tx
      .select()
      .from(seatPools)
      .where(eq(seatPools.id, created.id))
      .for("update")
      .limit(1);
  }

  if (!pool) return { ok: true, skipped: true, pool: null, used: 0, cap: null };

  const cap = pool.hardCap != null ? Math.min(pool.total, pool.hardCap) : pool.total;
  const [contract] = await tx
    .select()
    .from(enterpriseContracts)
    .where(eq(enterpriseContracts.tenantId, tenantId))
    .orderBy(desc(enterpriseContracts.createdAt))
    .limit(1);

  let used = Number(pool.used ?? 0);
  if (contract) {
    const [cnt] = await tx
      .select({ n: count() })
      .from(enterpriseSeatAssignments)
      .where(
        and(
          eq(enterpriseSeatAssignments.contractId, contract.id),
          eq(enterpriseSeatAssignments.status, "active"),
        ),
      );
    used = Number(cnt?.n ?? 0);
  }

  if (cap > 0 && used >= cap) {
    return {
      ok: false,
      code: "seat_pool_exhausted",
      error: `Seat limit reached for this organization's seat pool (${used}/${cap}).`,
      used,
      total: cap,
    };
  }
  return { ok: true, skipped: false, pool, used, cap };
}

/**
 * Claim a seat from the tenant's locked `seat_pools` row for a newly-created
 * or rostered B2B learner, writing BOTH `enterprise_seat_assignments` and
 * `learner_plan_assignments` inside the caller's transaction (or its own).
 */
export async function claimEnterpriseSeatForLearner(
  db: any,
  input: {
    tenantId: string;
    learnerId: string;
    accountOwnerId?: string | null;
    schoolId?: string | null;
    assignedBy?: string | null;
    now?: Date;
  },
): Promise<ClaimTenantSeatResult | ClaimTenantSeatExhausted> {
  const now = input.now ?? new Date();
  const run = async (tx: any): Promise<ClaimTenantSeatResult | ClaimTenantSeatExhausted> => {
    const capCheck = await checkTenantSeatCapacityLocked(tx, input.tenantId);
    if (!capCheck.ok) return capCheck;
    if (capCheck.skipped || !capCheck.pool) {
      return { ok: true, skipped: true };
    }
    const pool = capCheck.pool;
    const planId: PlanId = normalizeStoredPlan(pool.planId ?? "enterprise").planId;

    let [contract] = await tx
      .select()
      .from(enterpriseContracts)
      .where(eq(enterpriseContracts.tenantId, input.tenantId))
      .orderBy(desc(enterpriseContracts.createdAt))
      .limit(1);

    if (!contract) {
      const [tenantRow] = await tx
        .select({ name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, input.tenantId))
        .limit(1);
      [contract] = await tx
        .insert(enterpriseContracts)
        .values({
          tenantId: input.tenantId,
          organizationName: tenantRow?.name ?? null,
          pricingModel: "seat",
          seatLimit: pool.total,
          status: "active",
          startsAt: now,
          collaborationLimitsProvisioned: true,
          ...defaultCapsForPlan(planId),
          allowParentInvitations: true,
          allowCaregiverInvitations: true,
          allowTeacherInvitations: true,
          allowTherapistInvitations: true,
          updatedAt: now,
        })
        .returning();
    } else if (!contract.collaborationLimitsProvisioned) {
      [contract] = await tx
        .update(enterpriseContracts)
        .set({
          collaborationLimitsProvisioned: true,
          ...defaultCapsForPlan(planId),
          allowParentInvitations: true,
          allowCaregiverInvitations: true,
          allowTeacherInvitations: true,
          allowTherapistInvitations: true,
          updatedAt: now,
        })
        .where(eq(enterpriseContracts.id, contract.id))
        .returning();
    }

    const [existingSeat] = await tx
      .select({ id: enterpriseSeatAssignments.id })
      .from(enterpriseSeatAssignments)
      .where(
        and(
          eq(enterpriseSeatAssignments.contractId, contract.id),
          eq(enterpriseSeatAssignments.learnerId, input.learnerId),
          eq(enterpriseSeatAssignments.status, "active"),
        ),
      )
      .limit(1);

    if (!existingSeat) {
      await tx.insert(enterpriseSeatAssignments).values({
        contractId: contract.id,
        learnerId: input.learnerId,
        tenantId: input.tenantId,
        schoolId: input.schoolId ?? null,
        assignedBy: input.assignedBy ?? null,
        status: "active",
        assignedAt: now,
        updatedAt: now,
      });
    }

    const [existingPlan] = await tx
      .select({ id: learnerPlanAssignments.id })
      .from(learnerPlanAssignments)
      .where(eq(learnerPlanAssignments.learnerId, input.learnerId))
      .orderBy(desc(learnerPlanAssignments.createdAt))
      .limit(1);

    const planPatch = {
      tenantId: input.tenantId,
      accountOwnerId: input.accountOwnerId ?? null,
      planId,
      planVersion: PLAN_CATALOG[planId].version,
      status: "active",
      sponsorshipType: "enterprise",
      enterpriseContractId: contract.id,
      currentPeriodStart: contract.startsAt ?? now,
      currentPeriodEnd: contract.endsAt ?? null,
      graceEndsAt: contract.graceEndsAt ?? null,
      cancelAtPeriodEnd: false,
      updatedAt: now,
    };

    if (existingPlan) {
      await tx
        .update(learnerPlanAssignments)
        .set(planPatch)
        .where(eq(learnerPlanAssignments.id, existingPlan.id));
    } else {
      await tx.insert(learnerPlanAssignments).values({
        learnerId: input.learnerId,
        ...planPatch,
        effectiveAt: now,
      });
    }

    const [cnt] = await tx
      .select({ n: count() })
      .from(enterpriseSeatAssignments)
      .where(
        and(
          eq(enterpriseSeatAssignments.contractId, contract.id),
          eq(enterpriseSeatAssignments.status, "active"),
        ),
      );
    const nextUsed = Number(cnt?.n ?? 1);
    await tx
      .update(seatPools)
      .set({ used: nextUsed, updatedAt: now })
      .where(eq(seatPools.id, pool.id));

    return {
      ok: true,
      contractId: contract.id,
      planId,
      used: nextUsed,
      total: pool.total,
    };
  };

  if (typeof db.transaction === "function") {
    return db.transaction(run);
  }
  return run(db);
}
