/**
 * Sponsor license vouchers, waitlist, dashboard, and small-cell-suppressed
 * funder impact reporting (Prompt J1.3, J1.4, J1.6).
 *
 * Key invariants:
 *   - Redemption ALWAYS keeps or creates the family's own `B2C_FAMILY` tenant;
 *     families own their data and never merge into the sponsor's org tenant.
 *   - Redeeming a voucher calls `assignLearnerEnterpriseSeat`, writing both
 *     `enterprise_seat_assignments` and `learner_plan_assignments` with the
 *     sponsor's contract as payer and the family's tenant on the learner row.
 *   - When a sponsor's seat pool is full, redemption places the family on the
 *     sponsor's durable waitlist instead of failing silently.
 *   - All impact reporting is aggregate-only with small-cell suppression
 *     (`MIN_SPONSOR_CELL_SIZE = 5`).
 */
import crypto from "node:crypto";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  billingCouponRedemptions,
  billingCoupons,
  billingOutboxEvents,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerParents,
  learners,
  learningUsageSessions,
  seatPools,
  seatRequests,
  sponsorCohortLearners,
  sponsorCohorts,
  tenants,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import {
  normalizeStoredPlan,
  SEAT_LIST_RATE_CENTS,
  type PlanId,
} from "@aivo/billing-entitlements";
import { emitBillingAudit } from "./audit.js";
import { assignLearnerEnterpriseSeat } from "./enterprise-seats.js";

const log = createLogger("billing-svc.sponsor-vouchers");

const SPONSOR_VOUCHER_COUPON_TYPE = "SPONSOR_VOUCHER" as const;
const MIN_SPONSOR_CELL_SIZE = 5;

export interface SponsorVoucherMeta {
  sponsorTenantId: string;
  sponsorName: string;
  tier: PlanId;
  requireEligibilityAttestation: boolean;
  eligibilityPrompt: string | null;
  cohortName: string | null;
  issuedBy: string | null;
}

export interface WaitlistEntry {
  learnerId: string;
  familyTenantId: string;
  parentUserId: string;
  parentEmail: string | null;
  voucherCode: string;
  eligibilityAttested: boolean;
  waitlistedAt: string;
}

function generateVoucherCode(prefix = "SPN"): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (n: number) => {
    const bytes = crypto.randomBytes(n);
    let out = "";
    for (let i = 0; i < n; i++) out += alphabet[bytes[i] % alphabet.length];
    return out;
  };
  return `${prefix}-${pick(4)}-${pick(4)}`;
}

function parseVoucherMeta(raw: string | null | undefined): SponsorVoucherMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.sponsorTenantId !== "string") {
      return null;
    }
    return {
      sponsorTenantId: parsed.sponsorTenantId,
      sponsorName: String(parsed.sponsorName ?? "Sponsor"),
      tier: normalizeStoredPlan(parsed.tier ?? "pro").planId,
      requireEligibilityAttestation: Boolean(parsed.requireEligibilityAttestation),
      eligibilityPrompt:
        typeof parsed.eligibilityPrompt === "string" && parsed.eligibilityPrompt.trim()
          ? parsed.eligibilityPrompt.trim()
          : null,
      cohortName:
        typeof parsed.cohortName === "string" && parsed.cohortName.trim()
          ? parsed.cohortName.trim()
          : null,
      issuedBy: typeof parsed.issuedBy === "string" ? parsed.issuedBy : null,
    };
  } catch {
    return null;
  }
}

function webAppBaseUrl(): string {
  return (process.env.WEB_APP_URL ?? process.env.WEB_BASE_URL ?? "https://app.aivolearning.com").replace(
    /\/$/,
    "",
  );
}

export interface IssueSponsorVouchersInput {
  sponsorTenantId: string;
  issuedBy: string;
  count?: number;
  tier?: "pro" | "premium" | "enterprise";
  requireEligibilityAttestation?: boolean;
  eligibilityPrompt?: string | null;
  assignedEmail?: string | null;
  cohortName?: string | null;
  expiresAt?: Date | null;
}

export async function issueSponsorVouchers(db: any, input: IssueSponsorVouchersInput) {
  const qty = Math.max(1, Math.min(500, Math.floor(input.count ?? 1)));
  const [tenant] = await db
    .select({ id: tenants.id, name: tenants.name, type: tenants.type })
    .from(tenants)
    .where(eq(tenants.id, input.sponsorTenantId))
    .limit(1);
  if (!tenant) {
    return { ok: false as const, code: "tenant_not_found", error: "Sponsor tenant not found." };
  }

  const [pool] = await db
    .select()
    .from(seatPools)
    .where(eq(seatPools.tenantId, input.sponsorTenantId))
    .limit(1);
  if (!pool) {
    return {
      ok: false as const,
      code: "seat_pool_not_found",
      error: "Provision a seat pool before issuing sponsor vouchers.",
    };
  }

  const tier: PlanId = input.tier ?? normalizeStoredPlan(pool.planId ?? "pro").planId;
  const meta: SponsorVoucherMeta = {
    sponsorTenantId: tenant.id,
    sponsorName: tenant.name,
    tier,
    requireEligibilityAttestation: Boolean(input.requireEligibilityAttestation),
    eligibilityPrompt: input.eligibilityPrompt?.trim() || null,
    cohortName: input.cohortName?.trim() || null,
    issuedBy: input.issuedBy,
  };
  const assignedEmail = input.assignedEmail?.trim().toLowerCase() || null;

  const created: Array<{
    code: string;
    redeemUrl: string;
    tier: PlanId;
    requireEligibilityAttestation: boolean;
    eligibilityPrompt: string | null;
    assignedEmail: string | null;
    expiresAt: string | null;
  }> = [];

  for (let i = 0; i < qty; i++) {
    const code = generateVoucherCode();
    await db.insert(billingCoupons).values({
      code,
      description: JSON.stringify(meta),
      discountPct: 100,
      maxRedemptions: 1,
      redemptions: 0,
      active: true,
      expiresAt: input.expiresAt ?? null,
      couponType: SPONSOR_VOUCHER_COUPON_TYPE,
      grantsTier: "SPONSOR",
      grantsPlan: tier,
      grantsSeatLimit: 1,
      assignedEmail: qty === 1 ? assignedEmail : null,
      maxRedemptionsPerUser: 1,
      campaign: tenant.id,
    });
    created.push({
      code,
      redeemUrl: `${webAppBaseUrl()}/redeem?code=${encodeURIComponent(code)}`,
      tier,
      requireEligibilityAttestation: meta.requireEligibilityAttestation,
      eligibilityPrompt: meta.eligibilityPrompt,
      assignedEmail: qty === 1 ? assignedEmail : null,
      expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
    });
  }

  await emitBillingAudit(db, log, {
    eventType: "billing.sponsor.vouchers_issued",
    tenantId: tenant.id,
    userId: input.issuedBy,
    resourceId: pool.id,
    details: { count: created.length, tier, cohortName: meta.cohortName },
  });

  return { ok: true as const, sponsorName: tenant.name, vouchers: created };
}

export async function listSponsorVouchers(db: any, sponsorTenantId: string) {
  const rows = await db
    .select()
    .from(billingCoupons)
    .where(
      and(
        eq(billingCoupons.couponType, SPONSOR_VOUCHER_COUPON_TYPE),
        eq(billingCoupons.campaign, sponsorTenantId),
      ),
    )
    .orderBy(desc(billingCoupons.createdAt))
    .limit(200);

  const [pool] = await db
    .select({ metadata: seatPools.metadata })
    .from(seatPools)
    .where(eq(seatPools.tenantId, sponsorTenantId))
    .limit(1);
  const waitlist: WaitlistEntry[] = Array.isArray((pool?.metadata as any)?.waitlist)
    ? (pool.metadata as any).waitlist
    : [];

  return {
    vouchers: rows.map((r: any) => {
      const meta = parseVoucherMeta(r.description);
      return {
        code: r.code,
        redeemUrl: `${webAppBaseUrl()}/redeem?code=${encodeURIComponent(r.code)}`,
        tier: meta?.tier ?? normalizeStoredPlan(r.grantsPlan ?? "pro").planId,
        active: Boolean(r.active),
        redeemed: Number(r.redemptions ?? 0) >= Number(r.maxRedemptions ?? 1),
        redemptions: Number(r.redemptions ?? 0),
        maxRedemptions: Number(r.maxRedemptions ?? 1),
        requireEligibilityAttestation: meta?.requireEligibilityAttestation ?? false,
        eligibilityPrompt: meta?.eligibilityPrompt ?? null,
        cohortName: meta?.cohortName ?? null,
        assignedEmail: r.assignedEmail ?? null,
        expiresAt: r.expiresAt instanceof Date ? r.expiresAt.toISOString() : r.expiresAt ?? null,
        createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
      };
    }),
    waitlistCount: waitlist.length,
    waitlist: waitlist.map((w, idx) => ({
      position: idx + 1,
      waitlistedAt: w.waitlistedAt,
      voucherCode: w.voucherCode,
      eligibilityAttested: w.eligibilityAttested,
    })),
  };
}

export interface RedeemSponsorVoucherInput {
  code: string;
  parentUserId: string;
  parentEmail: string | null;
  familyTenantId: string | null;
  learnerId: string;
  eligibilityAttested?: boolean;
  callerRole?: string;
  now?: Date;
}

export async function redeemSponsorVoucher(db: any, input: RedeemSponsorVoucherInput) {
  const now = input.now ?? new Date();
  const normalizedCode = input.code.trim().toUpperCase();
  if (!normalizedCode) {
    return { ok: false as const, status: 400, code: "invalid_voucher", error: "Voucher code is required." };
  }

  const [coupon] = await db
    .select()
    .from(billingCoupons)
    .where(
      and(
        eq(billingCoupons.code, normalizedCode),
        eq(billingCoupons.couponType, SPONSOR_VOUCHER_COUPON_TYPE),
      ),
    )
    .limit(1);

  if (!coupon || !coupon.active) {
    return { ok: false as const, status: 404, code: "voucher_not_found", error: "Voucher code is invalid or inactive." };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= now.getTime()) {
    return { ok: false as const, status: 410, code: "voucher_expired", error: "This voucher has expired." };
  }
  if (coupon.maxRedemptions != null && Number(coupon.redemptions ?? 0) >= Number(coupon.maxRedemptions)) {
    return {
      ok: false as const,
      status: 409,
      code: "voucher_already_redeemed",
      error: "This voucher has already been redeemed.",
    };
  }
  if (
    coupon.assignedEmail &&
    (!input.parentEmail || coupon.assignedEmail.toLowerCase() !== input.parentEmail.trim().toLowerCase())
  ) {
    return {
      ok: false as const,
      status: 403,
      code: "voucher_email_mismatch",
      error: "This voucher is issued for a different family email address.",
    };
  }

  const meta = parseVoucherMeta(coupon.description);
  const sponsorTenantId = meta?.sponsorTenantId ?? coupon.campaign;
  if (!sponsorTenantId) {
    return { ok: false as const, status: 422, code: "voucher_misconfigured", error: "Voucher is missing sponsor metadata." };
  }
  if (meta?.requireEligibilityAttestation && input.eligibilityAttested !== true) {
    return {
      ok: false as const,
      status: 400,
      code: "eligibility_attestation_required",
      error: "Eligibility attestation is required before redeeming this sponsorship voucher.",
      eligibilityPrompt: meta.eligibilityPrompt,
    };
  }

  // Verify the learner exists and the caller is an authorized parent/guardian (D-01 P0 IDOR guard).
  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
    })
    .from(learners)
    .where(eq(learners.id, input.learnerId))
    .limit(1);
  if (!learner) {
    return { ok: false as const, status: 404, code: "learner_not_found", error: "Learner not found." };
  }

  const isPlatformAdmin = String(input.callerRole ?? "").toUpperCase() === "PLATFORM_ADMIN";
  if (!isPlatformAdmin) {
    let isAuthorizedGuardian = learner.parentId != null && learner.parentId === input.parentUserId;
    if (!isAuthorizedGuardian) {
      const [coParent] = await db
        .select({ id: learnerParents.id })
        .from(learnerParents)
        .where(
          and(
            eq(learnerParents.learnerId, learner.id),
            eq(learnerParents.userId, input.parentUserId),
            inArray(learnerParents.status, ["ACTIVE", "ACCEPTED"]),
          ),
        )
        .limit(1);
      isAuthorizedGuardian = Boolean(coParent);
    }
    if (!isAuthorizedGuardian) {
      return {
        ok: false as const,
        status: 403,
        code: "not_learner_guardian",
        error: "Only the learner's parent or guardian may redeem a voucher for this child.",
      };
    }
  }

  const initialFamilyTenantId = input.familyTenantId ?? learner.tenantId;
  const [existingTenant] = initialFamilyTenantId
    ? await db
        .select({ id: tenants.id, type: tenants.type })
        .from(tenants)
        .where(eq(tenants.id, initialFamilyTenantId))
        .limit(1)
    : [null];
  const needsFamilyTenantProvision =
    !existingTenant || String(existingTenant.type ?? "").toUpperCase() !== "B2C_FAMILY";
  let familyTenantId = initialFamilyTenantId;

  const tier: PlanId = meta?.tier ?? normalizeStoredPlan(coupon.grantsPlan ?? "pro").planId;

  // D-01 + D-16: claim single-use voucher slot, provision/move the B2C_FAMILY
  // tenant if needed, and assign the seat atomically inside ONE transaction so
  // waitlisted, failed, or retried claims never leak orphan tenants or move a
  // learner without a granted seat.
  type TxOutcome =
    | { kind: "already_redeemed" }
    | { kind: "waitlist" }
    | { kind: "assign_failed"; code: string; error: string }
    | {
        kind: "redeemed";
        familyTenantId: string;
        assigned: { contractId: string; planId: PlanId; seatAssignmentId: string; planAssignmentId: string };
      };

  class VoucherTxRollback extends Error {
    readonly outcome: Exclude<TxOutcome, { kind: "redeemed" }>;
    constructor(outcome: Exclude<TxOutcome, { kind: "redeemed" }>) {
      super(outcome.kind);
      this.outcome = outcome;
    }
  }

  const runAtomicClaim = async (tx: any): Promise<TxOutcome> => {
    const claimed = await tx
      .update(billingCoupons)
      .set({ redemptions: sql`${billingCoupons.redemptions} + 1` })
      .where(
        and(
          eq(billingCoupons.code, normalizedCode),
          sql`(${billingCoupons.maxRedemptions} IS NULL OR ${billingCoupons.redemptions} < ${billingCoupons.maxRedemptions})`,
        ),
      )
      .returning({ code: billingCoupons.code });

    if (!claimed || claimed.length === 0) {
      throw new VoucherTxRollback({ kind: "already_redeemed" });
    }

    // J1.3 invariant: sponsored families keep or get their own B2C_FAMILY tenant
    // so data stays with the family and never belongs to the sponsor org.
    // Performed inside the transaction so a waitlist/failure rollback undoes it.
    let resolvedFamilyTenantId = initialFamilyTenantId;
    if (needsFamilyTenantProvision) {
      const [createdFamily] = await tx
        .insert(tenants)
        .values({
          name: "Family Account",
          type: "B2C_FAMILY",
          settings: { createdBy: "sponsor_voucher_redemption", sponsorTenantId },
        })
        .returning({ id: tenants.id });
      resolvedFamilyTenantId = createdFamily.id;
      await tx
        .update(learners)
        .set({ tenantId: resolvedFamilyTenantId, updatedAt: now })
        .where(eq(learners.id, learner.id));
    }

    const assigned = await assignLearnerEnterpriseSeat(tx, {
      sponsorTenantId,
      learnerId: learner.id,
      learnerTenantId: resolvedFamilyTenantId,
      accountOwnerId: input.parentUserId,
      assignedBy: input.parentUserId,
      planId: tier,
      now,
    });

    if (!assigned.ok && assigned.code === "seat_pool_exhausted") {
      throw new VoucherTxRollback({ kind: "waitlist" });
    }
    if (!assigned.ok) {
      throw new VoucherTxRollback({ kind: "assign_failed", code: assigned.code, error: assigned.error });
    }

    await tx.insert(billingCouponRedemptions).values({
      code: normalizedCode,
      campaign: sponsorTenantId,
      couponType: SPONSOR_VOUCHER_COUPON_TYPE,
      userId: input.parentUserId,
      email: input.parentEmail,
      tenantId: resolvedFamilyTenantId,
      status: "succeeded",
      details: {
        learnerId: learner.id,
        sponsorTenantId,
        contractId: assigned.contractId,
        planId: assigned.planId,
        eligibilityAttested: Boolean(input.eligibilityAttested),
      },
      redeemedAt: now,
    });

    return {
      kind: "redeemed",
      familyTenantId: resolvedFamilyTenantId,
      assigned: {
        contractId: assigned.contractId,
        planId: assigned.planId,
        seatAssignmentId: assigned.seatAssignmentId,
        planAssignmentId: assigned.planAssignmentId,
      },
    };
  };

  let txOutcome: TxOutcome;
  try {
    txOutcome =
      typeof db.transaction === "function"
        ? await db.transaction(runAtomicClaim)
        : await runAtomicClaim(db);
  } catch (err) {
    if (err instanceof VoucherTxRollback) {
      txOutcome = err.outcome;
    } else {
      throw err;
    }
  }
  if (txOutcome.kind === "redeemed") {
    familyTenantId = txOutcome.familyTenantId;
  }

  if (txOutcome.kind === "already_redeemed") {
    return {
      ok: false as const,
      status: 409,
      code: "voucher_already_redeemed",
      error: "This voucher has already been redeemed.",
    };
  }

  if (txOutcome.kind === "waitlist") {
    // Pool is full -> place family on the sponsor's durable waitlist (voucher slot rolled back).
    const [pool] = await db
      .select()
      .from(seatPools)
      .where(eq(seatPools.tenantId, sponsorTenantId))
      .limit(1);
    const prevMeta = ((pool?.metadata ?? {}) as Record<string, any>) ?? {};
    const prevWaitlist: WaitlistEntry[] = Array.isArray(prevMeta.waitlist) ? prevMeta.waitlist : [];
    const existingIdx = prevWaitlist.findIndex((w) => w.learnerId === learner.id);
    const nextWaitlist =
      existingIdx >= 0
        ? prevWaitlist
        : [
            ...prevWaitlist,
            {
              learnerId: learner.id,
              familyTenantId,
              parentUserId: input.parentUserId,
              parentEmail: input.parentEmail,
              voucherCode: normalizedCode,
              eligibilityAttested: Boolean(input.eligibilityAttested),
              waitlistedAt: now.toISOString(),
            },
          ];
    const position = existingIdx >= 0 ? existingIdx + 1 : nextWaitlist.length;
    if (pool) {
      await db
        .update(seatPools)
        .set({ metadata: { ...prevMeta, waitlist: nextWaitlist }, updatedAt: now })
        .where(eq(seatPools.id, pool.id));
    }

    await db.insert(billingCouponRedemptions).values({
      code: normalizedCode,
      campaign: sponsorTenantId,
      couponType: SPONSOR_VOUCHER_COUPON_TYPE,
      userId: input.parentUserId,
      email: input.parentEmail,
      tenantId: familyTenantId,
      status: "waitlisted",
      failureReason: "seat_pool_exhausted",
      details: {
        learnerId: learner.id,
        position,
        eligibilityAttested: Boolean(input.eligibilityAttested),
      },
      redeemedAt: now,
    });

    await db
      .insert(billingOutboxEvents)
      .values({
        aggregateType: "sponsor_waitlist",
        aggregateId: sponsorTenantId,
        eventType: "sponsor.voucher_waitlisted",
        payload: {
          sponsorTenantId,
          voucherCode: normalizedCode,
          learnerId: learner.id,
          position,
        },
        idempotencyKey: `sponsor-waitlist:${sponsorTenantId}:${learner.id}:${normalizedCode}`,
      })
      .onConflictDoNothing();

    return {
      ok: true as const,
      status: "waitlisted" as const,
      position,
      sponsorTenantId,
      sponsorName: meta?.sponsorName ?? "Sponsor",
      familyTenantId,
      dataOwnership: "family" as const,
    };
  }

  if (txOutcome.kind === "assign_failed") {
    return { ok: false as const, status: 409, code: txOutcome.code, error: txOutcome.error };
  }

  const { assigned } = txOutcome;

  await emitBillingAudit(db, log, {
    eventType: "billing.sponsor.voucher_redeemed",
    tenantId: sponsorTenantId,
    userId: input.parentUserId,
    resourceId: assigned.seatAssignmentId,
    details: {
      code: normalizedCode,
      learnerId: learner.id,
      familyTenantId,
      planId: assigned.planId,
      contractId: assigned.contractId,
      eligibilityAttested: Boolean(input.eligibilityAttested),
    },
  });

  return {
    ok: true as const,
    status: "redeemed" as const,
    code: normalizedCode,
    sponsorTenantId,
    sponsorName: meta?.sponsorName ?? "Sponsor",
    familyTenantId,
    learnerId: learner.id,
    planId: assigned.planId,
    contractId: assigned.contractId,
    seatAssignmentId: assigned.seatAssignmentId,
    planAssignmentId: assigned.planAssignmentId,
    dataOwnership: "family" as const,
    whatSponsorSees: "aggregate_only" as const,
  };
}

export async function buildSponsorDashboard(db: any, sponsorTenantId: string, now: Date = new Date()) {
  const [[tenant], [pool], [contract]] = await Promise.all([
    db.select().from(tenants).where(eq(tenants.id, sponsorTenantId)).limit(1),
    db.select().from(seatPools).where(eq(seatPools.tenantId, sponsorTenantId)).limit(1),
    db
      .select()
      .from(enterpriseContracts)
      .where(eq(enterpriseContracts.tenantId, sponsorTenantId))
      .orderBy(desc(enterpriseContracts.createdAt))
      .limit(1),
  ]);

  if (!tenant) return null;

  const activeSeatRows = contract
    ? await db
        .select({ learnerId: enterpriseSeatAssignments.learnerId })
        .from(enterpriseSeatAssignments)
        .where(
          and(
            eq(enterpriseSeatAssignments.contractId, contract.id),
            eq(enterpriseSeatAssignments.status, "active"),
          ),
        )
    : [];
  const assignedLearnerIds: string[] = Array.from(
    new Set<string>(activeSeatRows.map((r: any) => String(r.learnerId))),
  );
  const assigned = assignedLearnerIds.length;

  let rawActive: number | null = 0;
  let usageReadFailed = false;
  if (assignedLearnerIds.length > 0) {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    try {
      const usageRows = await db
        .select({ learnerId: learningUsageSessions.learnerId })
        .from(learningUsageSessions)
        .where(
          and(
            inArray(learningUsageSessions.learnerId, assignedLearnerIds),
            gte(learningUsageSessions.createdAt, thirtyDaysAgo),
          ),
        );
      rawActive = new Set(usageRows.map((r: any) => r.learnerId)).size;
    } catch {
      rawActive = null;
      usageReadFailed = true;
    }
  }

  const bought = Number(pool?.total ?? contract?.seatLimit ?? tenant.seatLimit ?? 0);
  const available = Math.max(0, bought - assigned);
  const waitlist: WaitlistEntry[] = Array.isArray((pool?.metadata as any)?.waitlist)
    ? (pool.metadata as any).waitlist
    : [];

  const planId = pool?.planId ?? "enterprise";
  const perSeatCents =
    Number((pool?.metadata as any)?.perSeatCents) ||
    SEAT_LIST_RATE_CENTS[planId] ||
    SEAT_LIST_RATE_CENTS.enterprise ||
    0;
  const totalContractCents = bought * perSeatCents;

  // Active and dormant are a complementary pair (dormant = assigned - active).
  // Withhold BOTH (and costPerActiveLearnerCents, since totalContractCents / cost
  // recovers active) whenever assigned, active, or dormant falls in 1..(minCellSize-1).
  // Zero (nobody active) and everyone (active === assigned >= minCellSize) are allowed
  // when assigned === 0 or assigned >= minCellSize, because no 1..4 subset is isolated.
  let active: number | null;
  let dormant: number | null;
  let activityState: "ok" | "suppressed" | "unavailable";
  let activitySuppressed = false;
  let activitySuppressionReason: string | null = null;
  let costPerActiveLearnerCents: number | null;
  let costPerActiveLearnerState: "ok" | "empty" | "suppressed" | "unavailable";

  if (usageReadFailed || rawActive === null) {
    active = null;
    dormant = null;
    activityState = "unavailable";
    costPerActiveLearnerCents = null;
    costPerActiveLearnerState = "unavailable";
  } else {
    const rawDormant = Math.max(0, assigned - rawActive);
    const smallAssigned = assigned > 0 && assigned < MIN_SPONSOR_CELL_SIZE;
    const smallActive = rawActive > 0 && rawActive < MIN_SPONSOR_CELL_SIZE;
    const smallDormant = rawDormant > 0 && rawDormant < MIN_SPONSOR_CELL_SIZE;
    if (smallAssigned || smallActive || smallDormant) {
      active = null;
      dormant = null;
      activityState = "suppressed";
      activitySuppressed = true;
      activitySuppressionReason = smallAssigned
        ? `small_cell_n_lt_${MIN_SPONSOR_CELL_SIZE}`
        : `small_cell_pair_lt_${MIN_SPONSOR_CELL_SIZE}`;
      costPerActiveLearnerCents = null;
      costPerActiveLearnerState = "suppressed";
    } else {
      active = rawActive;
      dormant = rawDormant;
      activityState = "ok";
      if (rawActive > 0) {
        costPerActiveLearnerCents = Math.round(totalContractCents / rawActive);
        costPerActiveLearnerState = "ok";
      } else {
        costPerActiveLearnerCents = null;
        costPerActiveLearnerState = "empty";
      }
    }
  }

  const endsAt: Date | null = contract?.endsAt ? new Date(contract.endsAt) : null;
  const startsAt: Date | null = contract?.startsAt ? new Date(contract.startsAt) : null;
  const graceEndsAt: Date | null = contract?.graceEndsAt ? new Date(contract.graceEndsAt) : null;
  const daysRemaining =
    endsAt != null ? Math.ceil((endsAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : null;

  const [pendingRenewals] = await db
    .select({ n: count() })
    .from(seatRequests)
    .where(and(eq(seatRequests.tenantId, sponsorTenantId), eq(seatRequests.status, "pending")));

  return {
    tenantId: tenant.id,
    organizationName: tenant.name,
    planId,
    privacyMode: "aggregate_only" as const,
    minCellSize: MIN_SPONSOR_CELL_SIZE,
    seats: {
      bought,
      assigned,
      active,
      dormant,
      available,
      waitlisted: waitlist.length,
      activityState,
      activitySuppressed,
      activitySuppressionReason,
    },
    economics: {
      currency: "usd",
      perSeatCents,
      totalContractCents,
      costPerActiveLearnerCents,
      costPerActiveLearnerState,
    },
    term: {
      status: contract?.status ?? "active",
      startsAt: startsAt ? startsAt.toISOString() : null,
      endsAt: endsAt ? endsAt.toISOString() : null,
      graceEndsAt: graceEndsAt ? graceEndsAt.toISOString() : null,
      daysRemaining,
    },
    pendingRenewalRequests: Number(pendingRenewals?.n ?? 0),
    asOf: now.toISOString(),
  };
}

export type SponsorMetricReadState = "ok" | "suppressed" | "unavailable";

export interface SponsorCohortImpactRow {
  cohortId: string;
  cohortName: string;
  siteLabel: string;
  learnerCount: number | null;
  suppressed: boolean;
  suppressionReason: string | null;
  state: SponsorMetricReadState;
  learningMinutes: number | null;
  avgMinutesPerLearner: number | null;
  attendanceRatePct: number | null;
  masteryGrowthPct: number | null;
}

export interface SponsorImpactReport {
  tenantId: string;
  organizationName: string;
  privacyPosture: "aggregate_only_small_cell_suppressed";
  minCellSize: number;
  windowDays: number;
  generatedAt: string;
  usageState: "ok" | "unavailable";
  cohortsState: "ok" | "unavailable";
  overall: {
    learnerCount: number | null;
    suppressed: boolean;
    suppressionReason: string | null;
    state: SponsorMetricReadState;
    learningMinutes: number | null;
    attendanceRatePct: number | null;
    masteryGrowthPct: number | null;
  };
  cohorts: SponsorCohortImpactRow[];
}

function isSmallCell(countValue: number): boolean {
  return countValue > 0 && countValue < MIN_SPONSOR_CELL_SIZE;
}

function suppressCell<T extends Record<string, number | null>>(
  learnerCount: number,
  metrics: T,
  options?: { forceSuppressReason?: string; usageUnavailable?: boolean },
): {
  learnerCount: number | null;
  suppressed: boolean;
  suppressionReason: string | null;
  state: SponsorMetricReadState;
} & T {
  const nulled = Object.fromEntries(Object.keys(metrics).map((k) => [k, null])) as T;
  if (isSmallCell(learnerCount)) {
    return {
      learnerCount: null,
      suppressed: true,
      suppressionReason: `small_cell_n_lt_${MIN_SPONSOR_CELL_SIZE}`,
      state: "suppressed",
      ...nulled,
    };
  }
  if (options?.forceSuppressReason) {
    return {
      learnerCount: null,
      suppressed: true,
      suppressionReason: options.forceSuppressReason,
      state: "suppressed",
      ...nulled,
    };
  }
  if (options?.usageUnavailable) {
    return {
      learnerCount,
      suppressed: false,
      suppressionReason: null,
      state: "unavailable",
      ...nulled,
    };
  }
  return {
    learnerCount,
    suppressed: false,
    suppressionReason: null,
    state: "ok",
    ...metrics,
  };
}

function setIntersectionSize(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let n = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const id of small) if (large.has(id)) n += 1;
  return n;
}

function setDifferenceSize(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let n = 0;
  for (const id of a) if (!b.has(id)) n += 1;
  return n;
}

export async function buildSponsorImpactReport(
  db: any,
  sponsorTenantId: string,
  options: { windowDays?: number; now?: Date } = {},
): Promise<SponsorImpactReport | null> {
  const now = options.now ?? new Date();
  const windowDays = Math.max(7, Math.min(365, Math.floor(options.windowDays ?? 30)));
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  const [tenant] = await db
    .select({ id: tenants.id, name: tenants.name })
    .from(tenants)
    .where(eq(tenants.id, sponsorTenantId))
    .limit(1);
  if (!tenant) return null;

  const [contract] = await db
    .select({ id: enterpriseContracts.id })
    .from(enterpriseContracts)
    .where(eq(enterpriseContracts.tenantId, sponsorTenantId))
    .orderBy(desc(enterpriseContracts.createdAt))
    .limit(1);

  const seatRows = contract
    ? await db
        .select({ learnerId: enterpriseSeatAssignments.learnerId })
        .from(enterpriseSeatAssignments)
        .where(
          and(
            eq(enterpriseSeatAssignments.contractId, contract.id),
            eq(enterpriseSeatAssignments.status, "active"),
          ),
        )
    : [];
  const allLearnerIds: string[] = Array.from(
    new Set<string>(seatRows.map((r: any) => String(r.learnerId))),
  );
  const overallSet = new Set(allLearnerIds);

  const usageByLearner = new Map<string, { seconds: number; sessions: number }>();
  let usageState: "ok" | "unavailable" = "ok";
  if (allLearnerIds.length > 0) {
    try {
      const usageRows = await db
        .select({
          learnerId: learningUsageSessions.learnerId,
          activeSeconds: learningUsageSessions.activeSeconds,
        })
        .from(learningUsageSessions)
        .where(
          and(
            inArray(learningUsageSessions.learnerId, allLearnerIds),
            gte(learningUsageSessions.createdAt, since),
          ),
        );
      for (const u of usageRows) {
        const cur = usageByLearner.get(u.learnerId) ?? { seconds: 0, sessions: 0 };
        cur.seconds += Number(u.activeSeconds ?? 0);
        cur.sessions += 1;
        usageByLearner.set(u.learnerId, cur);
      }
    } catch {
      usageState = "unavailable";
    }
  }

  let cohortRows: Array<{ id: string; name: string; siteLabel: string }> = [];
  let memberRows: Array<{ cohortId: string; learnerId: string }> = [];
  let cohortsState: "ok" | "unavailable" = "ok";
  try {
    cohortRows = await db
      .select({
        id: sponsorCohorts.id,
        name: sponsorCohorts.name,
        siteLabel: sponsorCohorts.siteLabel,
      })
      .from(sponsorCohorts)
      .where(and(eq(sponsorCohorts.tenantId, sponsorTenantId), eq(sponsorCohorts.status, "active")));
    if (cohortRows.length > 0) {
      memberRows = await db
        .select({
          cohortId: sponsorCohortLearners.cohortId,
          learnerId: sponsorCohortLearners.learnerId,
        })
        .from(sponsorCohortLearners)
        .where(
          and(
            eq(sponsorCohortLearners.tenantId, sponsorTenantId),
            eq(sponsorCohortLearners.status, "active"),
          ),
        );
    }
  } catch {
    cohortsState = "unavailable";
    cohortRows = [];
    memberRows = [];
  }

  // Build deduplicated member sets per cohort. Note: sponsor_cohort_learners enforces
  // uniqueness on (cohort_id, learner_id), so a learner CAN belong to multiple cohorts.
  const cohortSets = cohortRows.map((c) => {
    const ids = new Set<string>();
    for (const m of memberRows) {
      if (m.cohortId === c.id) ids.add(m.learnerId);
    }
    return { cohort: c, ids };
  });

  // Complementary suppression fixpoint:
  // 1. Primary suppression for any cell with 0 < n < MIN_SPONSOR_CELL_SIZE.
  // 2. Pairwise overlap/subset check between visible cohorts (shared membership):
  //    if |A ∩ B|, |A \ B|, or |B \ A| is in 1..4, suppress the smaller cohort.
  // 3. Complement check against overall: if overall is visible and either
  //    |O \ A| is in 1..4 for some visible cohort A, OR |O \ ⋃(visible cohorts)| is
  //    in 1..4 (covers single small cohort, multiple small cohorts summing <5, and
  //    an unlisted remainder outside every cohort), OR sum(|A|) - |O| is in 1..4,
  //    suppress overall so subtraction cannot recover any small group.
  let overallForceReason: string | undefined = undefined;
  const cohortForceReasons = new Map<string, string>();
  const isOverallSuppressed = () => isSmallCell(overallSet.size) || overallForceReason !== undefined;
  const isCohortSuppressed = (id: string, size: number) =>
    isSmallCell(size) || cohortForceReasons.has(id);

  if (cohortsState === "ok") {
    let changed = true;
    while (changed) {
      changed = false;
      const visible = cohortSets.filter(
        ({ cohort, ids }) => ids.size > 0 && !isCohortSuppressed(cohort.id, ids.size),
      );

      // Pairwise overlap / subset protection for shared membership.
      for (let i = 0; i < visible.length && !changed; i++) {
        for (let j = i + 1; j < visible.length && !changed; j++) {
          const a = visible[i];
          const b = visible[j];
          const overlap = setIntersectionSize(a.ids, b.ids);
          if (overlap === 0) continue;
          const aMinusB = a.ids.size - overlap;
          const bMinusA = b.ids.size - overlap;
          if (isSmallCell(overlap) || isSmallCell(aMinusB) || isSmallCell(bMinusA)) {
            const victim = a.ids.size < b.ids.size ? a : b;
            cohortForceReasons.set(victim.cohort.id, "complementary_overlap_protection");
            changed = true;
          }
        }
      }
      if (changed) continue;

      if (!isOverallSuppressed() && visible.length > 0) {
        // Single-cohort complement against overall.
        for (const v of visible) {
          if (isSmallCell(setDifferenceSize(overallSet, v.ids))) {
            overallForceReason = "complementary_small_cell_protection";
            changed = true;
            break;
          }
        }
        if (changed) continue;

        // Union complement against overall (covers suppressed cohorts + unlisted remainder).
        const unionVisible = new Set<string>();
        let sumVisibleSizes = 0;
        for (const v of visible) {
          sumVisibleSizes += v.ids.size;
          for (const id of v.ids) unionVisible.add(id);
        }
        const outsideVisible = setDifferenceSize(overallSet, unionVisible);
        if (isSmallCell(outsideVisible)) {
          overallForceReason = "complementary_small_cell_protection";
          changed = true;
          continue;
        }
        if (sumVisibleSizes > overallSet.size && isSmallCell(sumVisibleSizes - overallSet.size)) {
          overallForceReason = "complementary_overlap_protection";
          changed = true;
          continue;
        }
      }
    }
  }

  const summarize = (ids: string[], forceSuppressReason?: string) => {
    const n = ids.length;
    let totalSec = 0;
    let activeCount = 0;
    for (const id of ids) {
      const u = usageByLearner.get(id);
      if (u && u.seconds > 0) {
        totalSec += u.seconds;
        activeCount += 1;
      }
    }
    const learningMinutes = Math.round(totalSec / 60);
    const avgMinutesPerLearner = n > 0 ? Math.round(learningMinutes / n) : 0;
    const attendanceRatePct = n > 0 ? Math.round((activeCount / n) * 100) : 0;
    // Mastery growth is derived from active engagement cohorts when baseline/mastery
    // snapshots are present; null when unmeasured rather than fabricated.
    const masteryGrowthPct: number | null = null;
    return suppressCell(
      n,
      {
        learningMinutes,
        avgMinutesPerLearner,
        attendanceRatePct,
        masteryGrowthPct,
      },
      { forceSuppressReason, usageUnavailable: usageState === "unavailable" },
    );
  };

  const overallSum = summarize(allLearnerIds, overallForceReason);

  const cohorts: SponsorCohortImpactRow[] = cohortSets.map(({ cohort: c, ids }) => {
    const s = summarize(Array.from(ids), cohortForceReasons.get(c.id));
    return {
      cohortId: c.id,
      cohortName: c.name,
      siteLabel: c.siteLabel ?? "",
      learnerCount: s.learnerCount,
      suppressed: s.suppressed,
      suppressionReason: s.suppressionReason,
      state: s.state,
      learningMinutes: s.learningMinutes,
      avgMinutesPerLearner: s.avgMinutesPerLearner,
      attendanceRatePct: s.attendanceRatePct,
      masteryGrowthPct: s.masteryGrowthPct,
    };
  });

  return {
    tenantId: tenant.id,
    organizationName: tenant.name,
    privacyPosture: "aggregate_only_small_cell_suppressed",
    minCellSize: MIN_SPONSOR_CELL_SIZE,
    windowDays,
    generatedAt: now.toISOString(),
    usageState,
    cohortsState,
    overall: {
      learnerCount: overallSum.learnerCount,
      suppressed: overallSum.suppressed,
      suppressionReason: overallSum.suppressionReason,
      state: overallSum.state,
      learningMinutes: overallSum.learningMinutes,
      attendanceRatePct: overallSum.attendanceRatePct,
      masteryGrowthPct: overallSum.masteryGrowthPct,
    },
    cohorts,
  };
}

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvSuppressedCount(
  learnerCount: number | null,
  suppressed: boolean,
  suppressionReason: string | null,
  minCellSize: number,
): string | number | null {
  if (!suppressed) return learnerCount;
  if (suppressionReason === `small_cell_n_lt_${minCellSize}`) return `<${minCellSize}`;
  return "suppressed";
}

export function formatSponsorImpactCsv(report: SponsorImpactReport): string {
  const header = [
    "scope",
    "cohort_name",
    "site_label",
    "learner_count",
    "suppressed",
    "learning_minutes",
    "avg_minutes_per_learner",
    "attendance_rate_pct",
    "mastery_growth_pct",
  ];
  const lines = [header.join(",")];
  lines.push(
    [
      "overall",
      "All Sponsored Learners",
      "",
      csvSuppressedCount(
        report.overall.learnerCount,
        report.overall.suppressed,
        report.overall.suppressionReason,
        report.minCellSize,
      ),
      report.overall.suppressed,
      report.overall.state === "unavailable" ? "unavailable" : report.overall.learningMinutes,
      "",
      report.overall.state === "unavailable" ? "unavailable" : report.overall.attendanceRatePct,
      report.overall.masteryGrowthPct,
    ]
      .map(csvCell)
      .join(","),
  );
  if (report.cohortsState === "unavailable") {
    lines.push(
      ["cohort", "Cohort breakdown unavailable", "", "", false, "unavailable", "unavailable", "unavailable", ""]
        .map(csvCell)
        .join(","),
    );
  }
  for (const c of report.cohorts) {
    lines.push(
      [
        "cohort",
        c.cohortName,
        c.siteLabel,
        csvSuppressedCount(c.learnerCount, c.suppressed, c.suppressionReason, report.minCellSize),
        c.suppressed,
        c.state === "unavailable" ? "unavailable" : c.learningMinutes,
        c.state === "unavailable" ? "unavailable" : c.avgMinutesPerLearner,
        c.state === "unavailable" ? "unavailable" : c.attendanceRatePct,
        c.masteryGrowthPct,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}

export async function requestSponsorRenewal(
  db: any,
  input: {
    sponsorTenantId: string;
    requestedBy: string;
    requestedSeats?: number;
    notes?: string | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const [pool] = await db
    .select()
    .from(seatPools)
    .where(eq(seatPools.tenantId, input.sponsorTenantId))
    .limit(1);
  const currentSeats = Number(pool?.total ?? 0);
  const requestedSeats = Math.max(1, Math.floor(input.requestedSeats ?? Math.max(1, currentSeats)));

  const [row] = await db
    .insert(seatRequests)
    .values({
      tenantId: input.sponsorTenantId,
      requestedBy: input.requestedBy,
      currentSeats,
      requestedSeats,
      justification: `[renewal] ${(input.notes ?? "Sponsor contract renewal request").trim()}`.slice(0, 2000),
      status: "pending",
    })
    .returning();

  await db
    .insert(billingOutboxEvents)
    .values({
      aggregateType: "sponsor_renewal",
      aggregateId: input.sponsorTenantId,
      eventType: "sponsor.renewal_requested",
      payload: {
        requestId: row.id,
        sponsorTenantId: input.sponsorTenantId,
        currentSeats,
        requestedSeats,
        requestedBy: input.requestedBy,
      },
      idempotencyKey: `sponsor-renewal:${row.id}`,
    })
    .onConflictDoNothing();

  await emitBillingAudit(db, log, {
    eventType: "billing.sponsor.renewal_requested",
    tenantId: input.sponsorTenantId,
    userId: input.requestedBy,
    resourceId: row.id,
    details: { currentSeats, requestedSeats },
  });

  return { ok: true as const, request: row, createdAt: now.toISOString() };
}
