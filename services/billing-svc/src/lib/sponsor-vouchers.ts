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
import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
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
import {
  decideSponsorDisclosure,
  type DisclosureRowReason,
  type DisclosureRowState,
  type DisclosureUsageReason,
  type SponsorDisclosureDecision,
  type SponsorDisclosureRow,
} from "./sponsor-disclosure.js";

export const sponsorVoucherLogger = createLogger("billing-svc.sponsor-vouchers");
const log = sponsorVoucherLogger;

const SPONSOR_VOUCHER_COUPON_TYPE = "SPONSOR_VOUCHER" as const;
const MIN_SPONSOR_CELL_SIZE = 5;

function errorFields(error: unknown): { errorName: string | null; errorCode: string | null } {
  const value = error && typeof error === "object"
    ? error as { name?: unknown; code?: unknown }
    : {};
  return {
    errorName: typeof value.name === "string" ? value.name : null,
    errorCode: typeof value.code === "string" ? value.code : null,
  };
}

function activeIdsFromSeconds(secondsByLearner: ReadonlyMap<string, number>): Set<string> {
  return new Set([...secondsByLearner].filter(([, seconds]) => seconds > 0).map(([id]) => id));
}

export interface SponsorDashboardActivity {
  activityState: "ok" | "suppressed" | "unavailable";
  activitySuppressed: boolean;
  activitySuppressionReason: `small_cell_n_lt_${number}` | `small_cell_pair_lt_${number}` | null;
  active: number | null;
  dormant: number | null;
  costPerActiveLearnerCents: number | null;
  costPerActiveLearnerState: "ok" | "empty" | "suppressed" | "unavailable";
}

export function shapeSponsorDashboardActivity(input: {
  totalDisclosure: SponsorDisclosureRow;
  activeIds: ReadonlySet<string> | null;
  seatCount: number;
  totalContractCents: number;
}): SponsorDashboardActivity {
  const { totalDisclosure, activeIds, seatCount, totalContractCents } = input;
  const activityState: SponsorDashboardActivity["activityState"] =
    totalDisclosure.usage === "empty" ? "ok" : totalDisclosure.usage;
  const activitySuppressed = activityState === "suppressed";
  const activitySuppressionReason =
    totalDisclosure.usageReason === "small_cell"
      ? `small_cell_n_lt_${MIN_SPONSOR_CELL_SIZE}` as const
      : totalDisclosure.usageReason === "pair_lt_min"
        ? `small_cell_pair_lt_${MIN_SPONSOR_CELL_SIZE}` as const
        : null;

  if (activityState === "unavailable") {
    return {
      activityState,
      activitySuppressed,
      activitySuppressionReason,
      active: null,
      dormant: null,
      costPerActiveLearnerCents: null,
      costPerActiveLearnerState: "unavailable",
    };
  }
  if (activitySuppressed) {
    return {
      activityState,
      activitySuppressed,
      activitySuppressionReason,
      active: null,
      dormant: null,
      costPerActiveLearnerCents: null,
      costPerActiveLearnerState: "suppressed",
    };
  }

  const activeCount = activeIds === null
    ? 0
    : totalDisclosure.countedIds.filter((learnerId) => activeIds.has(learnerId)).length;
  const hasSeats = seatCount > 0;
  const hasActiveLearners = activeCount > 0 && hasSeats;
  return {
    activityState,
    activitySuppressed,
    activitySuppressionReason,
    active: activeCount,
    dormant: totalDisclosure.countedIds.length - activeCount,
    costPerActiveLearnerCents: hasActiveLearners
      ? Math.round(totalContractCents / activeCount)
      : null,
    costPerActiveLearnerState: hasActiveLearners ? "ok" : "empty",
  };
}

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

  let activeIds: Set<string> | null = new Set();
  if (assignedLearnerIds.length > 0) {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    try {
      const usageRows = await db
        .select({
          learnerId: learningUsageSessions.learnerId,
          activeSeconds: learningUsageSessions.activeSeconds,
        })
        .from(learningUsageSessions)
        .where(
          and(
            inArray(learningUsageSessions.learnerId, assignedLearnerIds),
            gte(learningUsageSessions.createdAt, thirtyDaysAgo),
          ),
        );
      const secondsByLearner = new Map<string, number>();
      for (const row of usageRows) {
        secondsByLearner.set(
          row.learnerId,
          (secondsByLearner.get(row.learnerId) ?? 0) + Number(row.activeSeconds ?? 0),
        );
      }
      activeIds = activeIdsFromSeconds(secondsByLearner);
    } catch (error) {
      activeIds = null;
      log.warn({
        sponsorTenantId,
        read: "sponsor_dashboard_usage",
        ...errorFields(error),
      });
    }
  }
  const disclosure = decideSponsorDisclosure({
    seatHolderIds: assignedLearnerIds,
    activeIds,
    cohorts: [],
    minCellSize: MIN_SPONSOR_CELL_SIZE,
  });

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

  const totalDisclosure = disclosure.total;
  const activity = shapeSponsorDashboardActivity({
    totalDisclosure,
    activeIds,
    seatCount: assigned,
    totalContractCents,
  });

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
      active: activity.active,
      dormant: activity.dormant,
      available,
      waitlisted: waitlist.length,
      activityState: activity.activityState,
      activitySuppressed: activity.activitySuppressed,
      activitySuppressionReason: activity.activitySuppressionReason,
    },
    economics: {
      currency: "usd",
      perSeatCents,
      totalContractCents,
      costPerActiveLearnerCents: activity.costPerActiveLearnerCents,
      costPerActiveLearnerState: activity.costPerActiveLearnerState,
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

export type SponsorMetricReadState = DisclosureRowState;
export type SponsorCountSuppressionReason =
  | "small_cell_n_lt_5"
  | "complementary_region_lt_5"
  | null;
export type SponsorUsageSuppressionReason =
  | "small_cell_n_lt_5"
  | "pair_lt_5"
  | "cohort_usage_withheld"
  | null;

export interface SponsorCohortImpactRow {
  cohortId: string;
  cohortName: string;
  siteLabel: string;
  learnerCount: number | null;
  suppressed: boolean;
  suppressionReason: SponsorCountSuppressionReason;
  state: SponsorMetricReadState;
  usageState: SponsorMetricReadState;
  usageSuppressionReason: SponsorUsageSuppressionReason;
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
    learnerCount: number;
    suppressed: boolean;
    suppressionReason: SponsorCountSuppressionReason;
    state: "ok" | "suppressed" | "unavailable";
    usageState: SponsorMetricReadState;
    usageSuppressionReason: SponsorUsageSuppressionReason;
    learningMinutes: number | null;
    attendanceRatePct: number | null;
    masteryGrowthPct: number | null;
  };
  cohorts: SponsorCohortImpactRow[];
}

interface SponsorImpactCohortMetadata {
  id: string;
  name: string;
  siteLabel: string | null;
}

function publicCountReason(reason: DisclosureRowReason): SponsorCountSuppressionReason {
  if (reason === "small_cell") return `small_cell_n_lt_${MIN_SPONSOR_CELL_SIZE}`;
  if (reason === "complementary_region") return `complementary_region_lt_${MIN_SPONSOR_CELL_SIZE}`;
  return null;
}

function publicUsageReason(reason: DisclosureUsageReason): SponsorUsageSuppressionReason {
  if (reason === "small_cell") return `small_cell_n_lt_${MIN_SPONSOR_CELL_SIZE}`;
  if (reason === "pair_lt_min") return "pair_lt_5";
  if (reason === "cohort_usage_withheld") return "cohort_usage_withheld";
  return null;
}

function usageMetrics(
  ids: readonly string[],
  secondsByLearner: ReadonlyMap<string, number>,
): {
  learningMinutes: number;
  avgMinutesPerLearner: number;
  attendanceRatePct: number;
} {
  let totalSeconds = 0;
  let activeCount = 0;
  for (const id of ids) {
    const seconds = secondsByLearner.get(id) ?? 0;
    if (seconds > 0) {
      totalSeconds += seconds;
      activeCount += 1;
    }
  }
  const learningMinutes = Math.round(totalSeconds / 60);
  return {
    learningMinutes,
    avgMinutesPerLearner: ids.length > 0 ? Math.round(learningMinutes / ids.length) : 0,
    attendanceRatePct: ids.length > 0 ? Math.round((activeCount / ids.length) * 100) : 0,
  };
}

export function shapeSponsorImpactReport(input: {
  tenantId: string;
  organizationName: string;
  windowDays: number;
  generatedAt: string;
  disclosure: SponsorDisclosureDecision;
  cohorts: readonly SponsorImpactCohortMetadata[];
  secondsByLearner: ReadonlyMap<string, number> | null;
}): SponsorImpactReport {
  const { disclosure, secondsByLearner } = input;
  const metricsFor = (ids: readonly string[]) =>
    secondsByLearner === null ? null : usageMetrics(ids, secondsByLearner);
  const overallMetrics =
    disclosure.total.usage === "ok" ? metricsFor(disclosure.total.countedIds) : null;
  const cohortMetadata = new Map(input.cohorts.map((cohort) => [cohort.id, cohort]));
  const cohorts: SponsorCohortImpactRow[] = (disclosure.cohorts ?? []).map((row) => {
    const metadata = cohortMetadata.get(row.id)!;
    const metrics = row.usage === "ok" ? metricsFor(row.countedIds) : null;
    return {
      cohortId: row.id,
      cohortName: metadata.name,
      siteLabel: metadata.siteLabel ?? "",
      learnerCount: row.row === "suppressed" ? null : row.countedIds.length,
      suppressed: row.row === "suppressed",
      suppressionReason: publicCountReason(row.rowReason),
      state: row.row,
      usageState: row.usage,
      usageSuppressionReason: publicUsageReason(row.usageReason),
      learningMinutes: metrics?.learningMinutes ?? null,
      avgMinutesPerLearner: metrics?.avgMinutesPerLearner ?? null,
      attendanceRatePct: metrics?.attendanceRatePct ?? null,
      masteryGrowthPct: null,
    };
  });

  return {
    tenantId: input.tenantId,
    organizationName: input.organizationName,
    privacyPosture: "aggregate_only_small_cell_suppressed",
    minCellSize: MIN_SPONSOR_CELL_SIZE,
    windowDays: input.windowDays,
    generatedAt: input.generatedAt,
    usageState: disclosure.total.usage === "unavailable" ? "unavailable" : "ok",
    cohortsState: disclosure.cohorts === null ? "unavailable" : "ok",
    overall: {
      learnerCount: disclosure.total.countedIds.length,
      suppressed: disclosure.total.row === "suppressed",
      suppressionReason: publicCountReason(disclosure.total.rowReason),
      state: disclosure.total.row === "empty" ? "ok" : disclosure.total.row,
      usageState: disclosure.total.usage,
      usageSuppressionReason: publicUsageReason(disclosure.total.usageReason),
      learningMinutes: overallMetrics?.learningMinutes ?? null,
      attendanceRatePct: overallMetrics?.attendanceRatePct ?? null,
      masteryGrowthPct: null,
    },
    cohorts,
  };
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

  const secondsByLearner = new Map<string, number>();
  let usageReadFailed = false;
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
        secondsByLearner.set(
          u.learnerId,
          (secondsByLearner.get(u.learnerId) ?? 0) + Number(u.activeSeconds ?? 0),
        );
      }
    } catch (error) {
      usageReadFailed = true;
      log.warn({
        sponsorTenantId,
        read: "sponsor_impact_usage",
        ...errorFields(error),
      });
    }
  }

  let cohortRows: Array<{ id: string; name: string; siteLabel: string }> = [];
  let memberRows: Array<{ cohortId: string; learnerId: string }> = [];
  let cohortReadFailed = false;
  try {
    cohortRows = await db
      .select({
        id: sponsorCohorts.id,
        name: sponsorCohorts.name,
        siteLabel: sponsorCohorts.siteLabel,
      })
      .from(sponsorCohorts)
      .where(and(eq(sponsorCohorts.tenantId, sponsorTenantId), eq(sponsorCohorts.status, "active")))
      .orderBy(asc(sponsorCohorts.id));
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
  } catch (error) {
    cohortReadFailed = true;
    cohortRows = [];
    memberRows = [];
    log.warn({
      sponsorTenantId,
      read: "sponsor_impact_cohorts",
      ...errorFields(error),
    });
  }

  const activeIds = usageReadFailed
    ? null
    : activeIdsFromSeconds(secondsByLearner);
  const disclosure = decideSponsorDisclosure({
    seatHolderIds: allLearnerIds,
    activeIds,
    cohorts: cohortReadFailed
      ? null
      : cohortRows.map((cohort) => ({
          id: cohort.id,
          memberIds: memberRows
            .filter((member) => member.cohortId === cohort.id)
            .map((member) => member.learnerId),
        })),
    minCellSize: MIN_SPONSOR_CELL_SIZE,
  });

  return shapeSponsorImpactReport({
    tenantId: tenant.id,
    organizationName: tenant.name,
    windowDays,
    generatedAt: now.toISOString(),
    disclosure,
    cohorts: cohortRows.map((cohort) => ({
      id: cohort.id,
      name: cohort.name,
      siteLabel: cohort.siteLabel,
    })),
    secondsByLearner: usageReadFailed ? null : secondsByLearner,
  });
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

function csvUsageCell(state: SponsorMetricReadState, value: number | null): string | number | null {
  if (state === "suppressed") return "suppressed";
  if (state === "unavailable") return "unavailable";
  return value;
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
      csvUsageCell(report.overall.usageState, report.overall.learningMinutes),
      report.overall.usageState === "suppressed"
        ? "suppressed"
        : report.overall.usageState === "unavailable"
          ? "unavailable"
          : "",
      csvUsageCell(report.overall.usageState, report.overall.attendanceRatePct),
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
        c.state === "empty" ? "empty" : c.suppressed,
        csvUsageCell(c.usageState, c.learningMinutes),
        csvUsageCell(c.usageState, c.avgMinutesPerLearner),
        csvUsageCell(c.usageState, c.attendanceRatePct),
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
