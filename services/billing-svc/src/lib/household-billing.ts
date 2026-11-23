/**
 * Household multi-learner billing — canonical internal economics.
 *
 * Implements the authoritative per-learner model on the household tables
 * (packages/db/src/schema/household-billing.ts):
 *
 *   - every paid learner has ONE individually attributable
 *     `learner_subscriptions` row (one billing record never grants access
 *     to more than one learner);
 *   - the graduated additional-learner discount (policy
 *     `household-graduated.v3` in @aivo/billing-entitlements) applies by
 *     PAID-LEARNER POSITION, ranked by original paid activation time —
 *     oldest active paid learner is the primary full-price learner and
 *     customers can never reorder positions;
 *   - rebalancing is transactional AND idempotent: allocations are diffed
 *     against the current ledger and history is append-only (superseded
 *     rows are expired, never rewritten — historical invoice economics and
 *     the policy version used at purchase survive every recalculation);
 *   - checkout consumes a SIGNED, EXPIRING server price snapshot; clients
 *     can never supply an amount, discount, position, or household total;
 *   - the discount changes PRICE ONLY. Nothing here is readable by the
 *     entitlement resolver, and nothing here writes entitlement state.
 */

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { authorizeEnrollment, hasEnrollmentPolicy } from "./enrollment-qualification.js";
import {
  householdBillingAccounts,
  learnerSubscriptions,
  householdDiscountAllocations,
  billingPriceSnapshots,
  learnerPlanAssignments,
  learners,
  districtSettings,
} from "@aivo/db";
import {
  createTenantFlagResolver,
  killSwitchEnvVar,
  readBooleanFromSource,
} from "@aivo/feature-flags";
import {
  acquisitionOfferVersion,
  cancelStripeSubscriptionNow,
  resolveStripePrice,
  stripeConfigured,
  StripeNotConfiguredError,
  syncHouseholdSubscriptionDiscountOnStripe,
} from "./stripe.js";
import {
  computeHouseholdAllocations,
  computeHouseholdDiscount,
  countsTowardHouseholdPosition,
  getActiveHouseholdDiscountPolicy,
  getHouseholdDiscountPolicy,
  householdTotalCents,
  isHouseholdBillingInterval,
  listAmountCentsForPlan,
  resolveOfferVersion,
  type HouseholdAllocationInput,
  type HouseholdAllocationRow,
  type HouseholdBillingInterval,
  type HouseholdDiscountPolicyDefinition,
  type SelfServePlanId,
} from "@aivo/billing-entitlements";

// ── feature flag & cohort policy resolution ─────────────────────────────────

/**
 * Migration rollout flag for the graduated discount policy. When disabled,
 * the per-learner subscription model stays fully in force but every position
 * prices at list (0% off) — existing economics are untouched until the
 * rollout flips the flag. Enabled by default outside production so dev/test
 * exercise the real ladder.
 */
export const HOUSEHOLD_DISCOUNT_FLAG_ENV = "AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY";

/**
 * Comma-separated allowlist of household IDs, accountOwner IDs, or tenant IDs
 * eligible for the graduated discount policy while the fleet flag remains off
 * in staging/production canary cohorts.
 */
export const HOUSEHOLD_DISCOUNT_COHORT_ENV = "AIVO_HOUSEHOLD_DISCOUNT_COHORT_IDS";

function isTruthyFlagString(raw: string | undefined): boolean {
  const v = (raw ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

function parseCohortAllowlist(env: Record<string, string | undefined> = process.env): Set<string> {
  const raw = env[HOUSEHOLD_DISCOUNT_COHORT_ENV] ?? "";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(ids);
}

export function householdDiscountPolicyEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (readBooleanFromSource(env, killSwitchEnvVar("householdDiscountPolicy"), false)) {
    return false;
  }
  const raw = (env[HOUSEHOLD_DISCOUNT_FLAG_ENV] ?? "").trim().toLowerCase();
  if (raw === "1" || raw === "true" || raw === "on" || raw === "yes") return true;
  if (raw === "0" || raw === "false" || raw === "off" || raw === "no") return false;
  return env.NODE_ENV !== "production";
}

/** The zero-discount ladder used while the rollout flag is off. */
export const ZERO_DISCOUNT_POLICY: HouseholdDiscountPolicyDefinition = {
  id: "household-flat-list",
  version: "household-flat-list.v1",
  effectiveAt: "1970-01-01T00:00:00.000Z",
  expiresAt: null,
  status: "active",
  tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }],
};

/**
 * E3 — unverified households charge LIST. The discount is HELD (not lost):
 * pricing runs under this zero ladder with its own version string so the
 * allocation history reads unambiguously as a verification hold, and the
 * held ladder amounts are reported alongside so the parent sees exactly
 * what verification unlocks. On verification the household rebalances under
 * the active policy and the difference is credited retroactively.
 */
export const VERIFICATION_HOLD_POLICY: HouseholdDiscountPolicyDefinition = {
  id: "household-verification-hold",
  version: "household-verification-hold.v1",
  effectiveAt: "1970-01-01T00:00:00.000Z",
  expiresAt: null,
  status: "active",
  tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }],
};

export function resolveHouseholdPolicy(
  now: Date = new Date(),
  env: Record<string, string | undefined> = process.env,
): HouseholdDiscountPolicyDefinition {
  return householdDiscountPolicyEnabled(env)
    ? getActiveHouseholdDiscountPolicy(now)
    : ZERO_DISCOUNT_POLICY;
}

/**
 * Server-owned effective policy resolution across catalog, quote, checkout,
 * and reconciliation. Precedence:
 *   1. Verification hold (`pending_verification`) -> VERIFICATION_HOLD_POLICY
 *   2. Emergency kill switch (`AIVO_KILL_HOUSEHOLD_DISCOUNT_POLICY`) -> ZERO_DISCOUNT_POLICY
 *   3. Explicit tenant override (`district_settings.feature_overrides.householdDiscountPolicy`)
 *   4. Canary cohort allowlist (`AIVO_HOUSEHOLD_DISCOUNT_COHORT_IDS` matching householdId, accountOwnerId, or tenantId)
 *   5. Process/fleet default (`AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY`)
 */
export async function resolveEffectiveHouseholdPolicyForAccount(
  db: any,
  account: {
    id?: string | null;
    accountOwnerId?: string | null;
    tenantId?: string | null;
    status?: string | null;
  } | null,
  opts: {
    now?: Date;
    tenantId?: string | null;
    accountOwnerId?: string | null;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<HouseholdDiscountPolicyDefinition> {
  const now = opts.now ?? new Date();
  const env = opts.env ?? process.env;
  if (account?.status === "pending_verification") return VERIFICATION_HOLD_POLICY;
  if (readBooleanFromSource(env, killSwitchEnvVar("householdDiscountPolicy"), false)) {
    return ZERO_DISCOUNT_POLICY;
  }

  const effectiveTenantId = opts.tenantId ?? account?.tenantId ?? null;
  if (effectiveTenantId && typeof db?.select === "function") {
    try {
      const [dsRow] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, effectiveTenantId))
        .limit(1);
      const rawOverrides = dsRow?.featureOverrides as Record<string, unknown> | null | undefined;
      if (rawOverrides && typeof rawOverrides.householdDiscountPolicy === "boolean") {
        const resolver = createTenantFlagResolver({
          loadOverrides: async () => rawOverrides as Record<string, boolean>,
          env: env as Record<string, string | undefined>,
          cacheTtlMs: 0,
        });
        const flags = await resolver.resolveForTenant(effectiveTenantId);
        return flags.householdDiscountPolicy ? getActiveHouseholdDiscountPolicy(now) : ZERO_DISCOUNT_POLICY;
      }
    } catch {
      /* lightweight test doubles without district_settings fall through */
    }
  }

  const cohortIds = parseCohortAllowlist(env);
  if (cohortIds.size > 0) {
    const candidates = [
      account?.id ?? null,
      account?.accountOwnerId ?? opts.accountOwnerId ?? null,
      effectiveTenantId,
    ].filter((v): v is string => typeof v === "string" && v.length > 0);
    if (candidates.some((id) => cohortIds.has(id))) {
      return getActiveHouseholdDiscountPolicy(now);
    }
    if (isTruthyFlagString(env[HOUSEHOLD_DISCOUNT_FLAG_ENV])) {
      return getActiveHouseholdDiscountPolicy(now);
    }
    return ZERO_DISCOUNT_POLICY;
  }

  return resolveHouseholdPolicy(now, env);
}

/**
 * Read-only viewer resolution for GET /api/billing/plans so the served
 * household discount ladder matches the caller's effective cohort/tenant
 * policy without creating a household_billing_accounts row.
 */
export async function resolveEffectiveHouseholdPolicyForViewer(
  db: any,
  input: {
    tenantId?: string | null;
    accountOwnerId?: string | null;
    now?: Date;
    env?: Record<string, string | undefined>;
  },
): Promise<HouseholdDiscountPolicyDefinition> {
  let account: any = null;
  if (input.accountOwnerId && typeof db?.select === "function") {
    try {
      const rows = await db
        .select()
        .from(householdBillingAccounts)
        .where(eq(householdBillingAccounts.accountOwnerId, input.accountOwnerId))
        .orderBy(desc(householdBillingAccounts.createdAt))
        .limit(5);
      account = rows.find((r: any) => r.status !== "closed") ?? null;
    } catch {
      account = null;
    }
  }
  return resolveEffectiveHouseholdPolicyForAccount(db, account, input);
}

// ── lifecycle vocabulary ────────────────────────────────────────────────────

/** States in which a row occupies its learner/provider-item unique slots. */
export const LIVE_LEARNER_SUBSCRIPTION_STATUSES: readonly string[] = [
  "pending_provider",
  "trialing",
  "active",
  "past_due",
];

export type HouseholdRebalanceReason =
  | "checkout"
  | "activation"
  | "cancel"
  | "expire"
  | "plan_change"
  | "interval_change"
  | "sponsorship_start"
  | "sponsorship_end"
  | "refund"
  | "chargeback"
  | "household_merge"
  | "household_split"
  | "migration"
  | "verification"
  | "manual";

/**
 * How the household's prices should currently be read (design spec
 * `price_state`). `held_pending_verification` = the household is not yet
 * verified, so learners are charged LIST and the graduated discount is held
 * (credited retroactively on verification); `provider_reconciling` = at
 * least one subscription is awaiting its provider's confirmation and is
 * excluded from ladder math until it lands; otherwise `fresh` (the client
 * adds its own transient `recalculating`/`stale` states).
 */
export type HouseholdPriceState = "fresh" | "provider_reconciling" | "held_pending_verification";

// ── account resolution ──────────────────────────────────────────────────────

export interface EnsureHouseholdInput {
  accountOwnerId: string;
  tenantId?: string | null;
  billingCustomerId?: string | null;
  currency?: string;
}

/**
 * Load-or-create the owner's single live household billing account. The
 * partial-unique index (owner, live statuses) makes the create race-safe:
 * a concurrent insert conflicts and the loser re-reads.
 */
export async function ensureHouseholdBillingAccount(
  db: any,
  input: EnsureHouseholdInput,
): Promise<{ id: string; accountOwnerId: string; tenantId: string | null; status: string; currency: string; billingCustomerId: string | null }> {
  const load = async () => {
    const rows = await db
      .select()
      .from(householdBillingAccounts)
      .where(eq(householdBillingAccounts.accountOwnerId, input.accountOwnerId))
      .orderBy(desc(householdBillingAccounts.createdAt))
      .limit(5);
    return rows.find((r: any) => r.status !== "closed") ?? null;
  };
  const existing = await load();
  if (existing) return existing;
  try {
    const [inserted] = await db
      .insert(householdBillingAccounts)
      .values({
        accountOwnerId: input.accountOwnerId,
        tenantId: input.tenantId ?? null,
        billingCustomerId: input.billingCustomerId ?? null,
        currency: input.currency ?? "USD",
        status: "active",
      })
      .returning();
    return inserted;
  } catch {
    const raced = await load();
    if (raced) return raced;
    throw new Error("failed to create household billing account");
  }
}

export async function loadHouseholdAccount(db: any, householdId: string) {
  const [row] = await db
    .select()
    .from(householdBillingAccounts)
    .where(eq(householdBillingAccounts.id, householdId))
    .limit(1);
  return row ?? null;
}

// ── eligibility ─────────────────────────────────────────────────────────────

/**
 * Whether a learner_subscriptions row occupies a paid-learner position.
 * Counted: active/trial-converting CONSUMER-funded paid subscriptions.
 * Excluded: free learners, enterprise/district/school-funded, pilot grants,
 * scholarships, NGO-sponsored, and revoked/expired/refunded/charged-back/
 * canceled rows. (`pending_provider` holds the duplicate-purchase slot but
 * no position — nothing has activated or been paid yet.)
 */
export function subscriptionHoldsPosition(row: {
  planId: string;
  status: string;
  fundingSource: string;
}): boolean {
  return countsTowardHouseholdPosition({
    planId: row.planId,
    status: row.status,
    fundingSource: row.fundingSource,
  });
}

async function loadHouseholdSubscriptions(db: any, householdId: string) {
  return db
    .select()
    .from(learnerSubscriptions)
    .where(eq(learnerSubscriptions.householdBillingAccountId, householdId));
}

function toAllocationInput(row: any): HouseholdAllocationInput {
  return {
    id: row.id,
    learnerId: row.learnerId,
    listAmountCents: row.listAmountCents,
    // Rows that were never stamped fall back to created_at so ranking stays
    // total; stamping happens at activation and never changes afterwards.
    paidActivatedAt: row.paidActivatedAt ?? row.createdAt,
  };
}

// ── transactional, idempotent rebalance ─────────────────────────────────────

export interface RebalanceResult {
  householdId: string;
  changed: boolean;
  policyVersion: string;
  allocations: HouseholdAllocationRow[];
  householdTotalCents: number;
}

/**
 * Recalculate the household ladder. Runs in a transaction with the account
 * row locked (`FOR UPDATE`) so concurrent triggers — an activation and a
 * cancellation landing together, or a duplicate webhook delivery — serialize
 * and converge. Idempotent by construction: when the computed allocations
 * equal the current ledger rows, nothing is written.
 *
 * History is append-only: superseded allocations get `expires_at` set (never
 * rewritten or deleted), and replacements are inserted with the triggering
 * `reason` — historic invoice economics keep the policy version and amounts
 * they were computed under.
 */
function resolveCommittedGraduatedPolicy(
  version: string | null | undefined,
): HouseholdDiscountPolicyDefinition | null {
  if (!version) return null;
  if (version === ZERO_DISCOUNT_POLICY.version || version === VERIFICATION_HOLD_POLICY.version) {
    return null;
  }
  return getHouseholdDiscountPolicy(version) ?? null;
}

export async function rebalanceHousehold(
  db: any,
  input: {
    householdId: string;
    reason: HouseholdRebalanceReason;
    now?: Date;
    committedPolicyBySubId?: Record<string, string | null | undefined>;
  },
): Promise<RebalanceResult> {
  const now = input.now ?? new Date();
  const stripeSyncQueue: Array<{
    stripeSubscriptionId: string;
    discountPercent: number;
    policyVersion: string;
    householdId: string;
    learnerId: string;
  }> = [];

  const run = async (tx: any): Promise<RebalanceResult> => {
    stripeSyncQueue.length = 0;
    // Serialize concurrent rebalances of the same household. Fake/in-memory
    // test drivers may not implement execute(); the partial-unique current-
    // allocation index still backstops correctness there.
    if (typeof tx.execute === "function") {
      try {
        await tx.execute(
          sql`select id from household_billing_accounts where id = ${input.householdId} for update`,
        );
      } catch {
        /* row-lock unsupported on this driver */
      }
    }

    // E3: an unverified household prices at LIST under the hold ladder —
    // the account row decides the policy every recalculation applies.
    const account = await loadHouseholdAccount(tx, input.householdId);
    const policy = await resolveEffectiveHouseholdPolicyForAccount(tx, account, { now });

    const subs = await loadHouseholdSubscriptions(tx, input.householdId);
    const eligible = subs.filter(subscriptionHoldsPosition);
    const subById = new Map<string, any>(subs.map((r: any) => [r.id, r]));

    const current: any[] = await tx
      .select()
      .from(householdDiscountAllocations)
      .where(
        and(
          eq(householdDiscountAllocations.householdId, input.householdId),
          isNull(householdDiscountAllocations.expiresAt),
        ),
      );

    const currentBySub = new Map<string, any>(current.map((r) => [r.learnerSubscriptionId, r]));

    let target: HouseholdAllocationRow[];
    if (
      input.reason !== "manual" &&
      account?.status !== "pending_verification" &&
      policy.version === ZERO_DISCOUNT_POLICY.version &&
      eligible.length > 0
    ) {
      // Controlled rollback: new quotes receive ZERO_DISCOUNT_POLICY, while
      // active subscriptions and in-flight pending orders that consented under
      // a graduated policy retain their committed policy version across
      // provider reconciliation and sibling lifecycle changes.
      const consumedRows: any[] = await tx
        .select()
        .from(billingPriceSnapshots)
        .where(
          and(
            eq(billingPriceSnapshots.householdId, input.householdId),
            eq(billingPriceSnapshots.status, "consumed"),
          ),
        );
      const latestConsumedByLearner = new Map<string, any>();
      for (const snap of consumedRows) {
        const prev = latestConsumedByLearner.get(snap.learnerId);
        const snapTime = new Date(snap.consumedAt ?? snap.createdAt ?? 0).getTime();
        const prevTime = prev ? new Date(prev.consumedAt ?? prev.createdAt ?? 0).getTime() : -1;
        if (!prev || snapTime >= prevTime) {
          latestConsumedByLearner.set(snap.learnerId, snap);
        }
      }

      const positioned = computeHouseholdAllocations(eligible.map(toAllocationInput), ZERO_DISCOUNT_POLICY);
      target = positioned.map((base) => {
        const existingAlloc = currentBySub.get(base.learnerSubscriptionId);
        const explicitVer = input.committedPolicyBySubId?.[base.learnerSubscriptionId];
        const fallbackSnapVer = existingAlloc
          ? existingAlloc.policyVersion
          : latestConsumedByLearner.get(base.learnerId)?.policyVersion;
        const committedPolicy = resolveCommittedGraduatedPolicy(explicitVer ?? fallbackSnapVer);
        if (!committedPolicy) return base;
        const d = computeHouseholdDiscount(
          base.listAmountCents,
          base.paidLearnerPosition,
          committedPolicy,
        );
        return {
          ...base,
          discountPercent: d.discountPercent,
          discountAmountCents: d.discountAmountCents,
          netAmountCents: d.netAmountCents,
          policyVersion: committedPolicy.version,
        };
      });
    } else {
      target = computeHouseholdAllocations(eligible.map(toAllocationInput), policy);
    }

    const effectiveResultPolicyVersion =
      target.length > 0 && target.every((t) => t.policyVersion === target[0]!.policyVersion)
        ? target[0]!.policyVersion
        : policy.version;

    const unchanged = (t: HouseholdAllocationRow, c: any): boolean =>
      c &&
      c.paidLearnerPosition === t.paidLearnerPosition &&
      c.listAmountCents === t.listAmountCents &&
      c.discountPercent === t.discountPercent &&
      c.discountAmountCents === t.discountAmountCents &&
      c.netAmountCents === t.netAmountCents &&
      c.policyVersion === t.policyVersion;

    const toInsert = target.filter((t) => !unchanged(t, currentBySub.get(t.learnerSubscriptionId)));
    const targetIds = new Set(target.map((t) => t.learnerSubscriptionId));
    const toExpire = current.filter(
      (c) =>
        !targetIds.has(c.learnerSubscriptionId) ||
        toInsert.some((t) => t.learnerSubscriptionId === c.learnerSubscriptionId),
    );

    if (toInsert.length === 0 && toExpire.length === 0) {
      return {
        householdId: input.householdId,
        changed: false,
        policyVersion: effectiveResultPolicyVersion,
        allocations: target,
        householdTotalCents: householdTotalCents(target),
      };
    }

    if (toExpire.length > 0) {
      await tx
        .update(householdDiscountAllocations)
        .set({ expiresAt: now })
        .where(
          inArray(
            householdDiscountAllocations.id,
            toExpire.map((r) => r.id),
          ),
        );
    }
    for (const t of toInsert) {
      const prev = currentBySub.get(t.learnerSubscriptionId);
      const subRow = subById.get(t.learnerSubscriptionId);
      await tx.insert(householdDiscountAllocations).values({
        householdId: input.householdId,
        learnerSubscriptionId: t.learnerSubscriptionId,
        learnerId: t.learnerId,
        policyVersion: t.policyVersion,
        paidLearnerPosition: t.paidLearnerPosition,
        listAmountCents: t.listAmountCents,
        discountPercent: t.discountPercent,
        discountAmountCents: t.discountAmountCents,
        netAmountCents: t.netAmountCents,
        effectiveAt: now,
        expiresAt: null,
        reason: input.reason,
      });
      // Mirror the CURRENT net onto the subscription row (the ledger keeps
      // the history). Price only — no entitlement field is touched.
      await tx
        .update(learnerSubscriptions)
        .set({ netAmountCents: t.netAmountCents, updatedAt: now })
        .where(eq(learnerSubscriptions.id, t.learnerSubscriptionId));

      if (
        subRow?.provider === "stripe" &&
        subRow?.fundingSource === "consumer" &&
        typeof subRow?.providerSubscriptionId === "string" &&
        subRow.providerSubscriptionId.length > 0 &&
        ["trialing", "active", "past_due"].includes(String(subRow.status)) &&
        (prev ? prev.discountPercent !== t.discountPercent : subRow.netAmountCents !== t.netAmountCents)
      ) {
        stripeSyncQueue.push({
          stripeSubscriptionId: subRow.providerSubscriptionId,
          discountPercent: t.discountPercent,
          policyVersion: t.policyVersion,
          householdId: input.householdId,
          learnerId: t.learnerId,
        });
      }
    }

    return {
      householdId: input.householdId,
      changed: true,
      policyVersion: effectiveResultPolicyVersion,
      allocations: target,
      householdTotalCents: householdTotalCents(target),
    };
  };

  const result = typeof db.transaction === "function" ? await db.transaction(run) : await run(db);
  for (const syncItem of stripeSyncQueue) {
    try {
      await syncHouseholdSubscriptionDiscountOnStripe(syncItem);
    } catch {
      /* provider coupon sync is best-effort post-commit; DB ledger remains canonical */
    }
  }
  return result;
}

// ── signed, expiring price previews ─────────────────────────────────────────

/** Preview lifetime: the household position is pinned for 24 hours. */
export const PRICE_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

function previewSigningSecret(): string {
  const v = process.env.BILLING_PREVIEW_SIGNING_SECRET || process.env.INTERNAL_SERVICE_KEY;
  if (v && v.length >= 16) return v;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "BILLING_PREVIEW_SIGNING_SECRET (or INTERNAL_SERVICE_KEY) must be configured to sign price previews",
    );
  }
  return "aivo-dev-preview-signing-secret";
}

function snapshotSignaturePayload(s: {
  id: string;
  householdId: string;
  learnerId: string;
  planId: string;
  billingInterval: string;
  listAmountCents: number;
  paidLearnerPosition: number;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  householdTotalBeforeCents: number;
  householdTotalAfterCents: number;
  policyVersion: string;
  expiresAt: Date;
  /** RT-02: selected campaign (first-charge offer). Appended to the payload
   *  ONLY when present so pre-existing issued snapshots keep verifying. */
  campaignCode?: string | null;
  campaignDiscountPct?: number | null;
}): string {
  const base = [
    s.id,
    s.householdId,
    s.learnerId,
    s.planId,
    s.billingInterval,
    s.listAmountCents,
    s.paidLearnerPosition,
    s.discountPercent,
    s.discountAmountCents,
    s.netAmountCents,
    s.householdTotalBeforeCents,
    s.householdTotalAfterCents,
    s.policyVersion,
    s.expiresAt.toISOString(),
  ];
  if (s.campaignCode) {
    base.push(`campaign:${s.campaignCode}:${s.campaignDiscountPct ?? 0}`);
  }
  return base.join("|");
}

export function signSnapshot(payload: string): string {
  return createHmac("sha256", previewSigningSecret()).update(payload).digest("hex");
}

export interface PricePreviewResult {
  /** Signed client token: `<snapshotId>.<signature>` — "" for estimates. */
  previewId: string;
  checkoutAttemptId: string;
  learnerId: string;
  planId: SelfServePlanId;
  billingInterval: HouseholdBillingInterval;
  currency: string;
  listAmountCents: number;
  paidLearnerPosition: number;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  /**
   * Household totals are PER BILLING INTERVAL — a monthly and an annual
   * subscription are different recurring charges and are never summed into
   * one mislabeled number. The unqualified fields are the MONTHLY bucket
   * (…/mo); the `…Annual…` fields are the annual bucket (…/yr).
   */
  currentHouseholdTotalCents: number;
  currentHouseholdAnnualTotalCents: number;
  projectedHouseholdTotalCents: number;
  projectedHouseholdAnnualTotalCents: number;
  policyVersion: string;
  expiresAt: string;
  /**
   * E3 — "applied" normally; "held_pending_verification" when the household
   * is unverified: the charged amounts above are LIST, and the held ladder
   * values below say exactly what verification unlocks (credited
   * retroactively).
   */
  discountState: "applied" | "held_pending_verification";
  heldDiscountPercent: number | null;
  heldDiscountAmountCents: number | null;
  /** RT-02: how the supplied campaign code was evaluated (null = no code). */
  campaignEvaluation: CampaignEvaluation | null;
}

/**
 * RT-02 — campaign evaluation inside the household quote, under the explicit
 * non-stacking policy: the provider accepts ONE discount per session, and
 * the recurring positional household discount is kept whenever it exists
 * (it repeats every renewal; a seasonal campaign applies once). A campaign
 * is therefore SELECTED only for a learner with no positional discount, as
 * a first-charge offer — the recurring consented amounts are untouched.
 */
export interface CampaignEvaluation {
  code: string;
  eligible: boolean;
  /** Stable reason when not selected: campaign.<reason>. */
  reason:
    | null
    | "not_found"
    | "not_a_price_campaign"
    | "inactive"
    | "not_active_yet"
    | "expired"
    | "exhausted"
    | "customer_restricted"
    // Round-2 S2: a console price campaign limited to other plans or to
    // other checkout channels (codes without a campaign row never get these).
    | "plan_not_eligible"
    | "channel_not_eligible"
    | "household_discount_selected"
    | "household_pending_verification";
  /** The selected single offer for this quote. */
  selectedOffer: "household" | "campaign" | "none";
  discountPercent: number | null;
  /** First-charge discount amount (campaign offers apply once). */
  firstChargeDiscountCents: number | null;
  firstChargeNetAmountCents: number | null;
  /** The renewal price is always the recurring (household-ladder) net. */
  renewalNetAmountCents: number;
  explanation: string;
}

export class HouseholdBillingError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number = 409,
  ) {
    super(message);
    this.name = "HouseholdBillingError";
  }
}

/**
 * Compute and persist a signed, expiring price preview for adding ONE
 * learner. The learner's position, percentage, amounts, and both household
 * totals are server-calculated from the locked policy/catalog — this row is
 * the only thing checkout will accept.
 */
export async function createPricePreview(
  db: any,
  input: {
    householdId: string;
    learnerId: string;
    planId: SelfServePlanId;
    billingInterval: HouseholdBillingInterval;
    /**
     * Display-only estimate: identical server-computed numbers but NOTHING
     * is persisted or signed (previewId/checkoutAttemptId come back empty
     * and cannot be checked out). Used by order-summary renders so browsing
     * plans never mints snapshot rows or audit events.
     */
    estimateOnly?: boolean;
    /** RT-02: campaign code to evaluate inside this quote (non-stacking). */
    campaignCode?: string | null;
    /** The billing owner's email, for customer-restricted campaign codes. */
    userEmail?: string | null;
    now?: Date;
  },
): Promise<PricePreviewResult> {
  const now = input.now ?? new Date();
  const account = await loadHouseholdAccount(db, input.householdId);
  const policy = await resolveEffectiveHouseholdPolicyForAccount(db, account, { now });
  const verificationHeld = policy.version === VERIFICATION_HOLD_POLICY.version;
  if (!isHouseholdBillingInterval(input.billingInterval)) {
    throw new HouseholdBillingError("INVALID_INTERVAL", "billingInterval must be monthly or annual", 400);
  }

  const subs = await loadHouseholdSubscriptions(db, input.householdId);

  // Duplicate / sponsored guards → no preview. A sponsored learner (E2)
  // must never be double-purchased: their sponsor covers full entitlements.
  const live = subs.find(
    (r: any) =>
      r.learnerId === input.learnerId && LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status),
  );
  if (live) {
    if (live.fundingSource !== "consumer") {
      throw new HouseholdBillingError(
        "LEARNER_SPONSORED",
        "This learner's access is sponsored — they don't need a household subscription",
        409,
      );
    }
    throw new HouseholdBillingError(
      "DUPLICATE_SUBSCRIPTION",
      "This learner already has a live subscription",
      409,
    );
  }
  // The LEGACY per-learner pipeline (onboarding checkout → Stripe →
  // learner_plan_assignments) is still live during rollout and its rows
  // never appear in learner_subscriptions. Without this guard a learner who
  // already pays through it reads as "no subscription yet" and can be
  // purchased a SECOND time — two live provider subscriptions for one
  // learner. Sponsored/enterprise assignments are E2, paid ones E1.
  const legacyLive: any[] = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, input.learnerId));
  const legacy = legacyLive.find((a) =>
    ["active", "trialing", "grace", "past_due"].includes(a.status),
  );
  if (legacy && (legacy.planId === "pro" || legacy.planId === "premium" || legacy.sponsorshipType === "enterprise")) {
    if (legacy.sponsorshipType === "enterprise") {
      throw new HouseholdBillingError(
        "LEARNER_SPONSORED",
        "This learner's access is sponsored — they don't need a household subscription",
        409,
      );
    }
    throw new HouseholdBillingError(
      "DUPLICATE_SUBSCRIPTION",
      "This learner already has a live subscription",
      409,
    );
  }

  const eligible = subs.filter(subscriptionHoldsPosition);
  const currentAllocations = computeHouseholdAllocations(eligible.map(toAllocationInput), policy);
  // Totals are bucketed PER BILLING INTERVAL — never one number mixing
  // monthly and annual recurring charges.
  const intervalBySub = new Map<string, string>(
    eligible.map((r: any) => [r.id, r.billingInterval]),
  );
  const bucket = (interval: string) =>
    currentAllocations
      .filter((a) => (intervalBySub.get(a.learnerSubscriptionId) ?? "monthly") === interval)
      .reduce((s, a) => s + a.netAmountCents, 0);
  const currentMonthlyTotal = bucket("monthly");
  const currentAnnualTotal = bucket("annual");

  // The new activation is the newest paid learner: existing positions never
  // shift on an ADD, so its position is eligibleCount + 1.
  const paidLearnerPosition = eligible.length + 1;
  // A quote for a new learner subscription is priced under the offer ON SALE.
  const quoteOfferVersion = acquisitionOfferVersion();
  const listAmountCents = listAmountCentsForPlan(
    input.planId,
    input.billingInterval,
    quoteOfferVersion,
  );
  const d = computeHouseholdDiscount(listAmountCents, paidLearnerPosition, policy);
  // What the ladder WOULD grant this position — reported (never charged)
  // while the household is unverified, so the parent sees what verification
  // unlocks and the retroactive credit is auditable.
  const activeLadderPolicy = verificationHeld
    ? await resolveEffectiveHouseholdPolicyForAccount(db, account ? { ...account, status: "active" } : null, { now })
    : null;
  const held = activeLadderPolicy
    ? computeHouseholdDiscount(listAmountCents, paidLearnerPosition, activeLadderPolicy)
    : null;

  // ── RT-02: campaign evaluation inside the signed quote (non-stacking) ──
  let campaignEvaluation: CampaignEvaluation | null = null;
  if (input.campaignCode && input.campaignCode.trim()) {
    campaignEvaluation = await evaluateCampaignForQuote(db, {
      code: input.campaignCode.trim(),
      planId: input.planId,
      userEmail: input.userEmail ?? null,
      householdDiscountPercent: d.discountPercent,
      verificationHeld,
      netAmountCents: d.netAmountCents,
    });
  }
  const selectedCampaign =
    campaignEvaluation && campaignEvaluation.selectedOffer === "campaign"
      ? { code: campaignEvaluation.code, pct: campaignEvaluation.discountPercent ?? 0 }
      : null;

  const expiresAt = new Date(now.getTime() + PRICE_PREVIEW_TTL_MS);
  // The new subscription lands in ITS OWN interval bucket; the other bucket
  // is untouched by this add.
  const annualAdd = input.billingInterval === "annual";
  const affectedBefore = annualAdd ? currentAnnualTotal : currentMonthlyTotal;
  const affectedAfter = affectedBefore + d.netAmountCents;
  const projectedMonthlyTotal = annualAdd ? currentMonthlyTotal : currentMonthlyTotal + d.netAmountCents;
  const projectedAnnualTotal = annualAdd ? currentAnnualTotal + d.netAmountCents : currentAnnualTotal;

  const base = {
    learnerId: input.learnerId,
    planId: input.planId,
    billingInterval: input.billingInterval,
    currency: "USD",
    listAmountCents,
    paidLearnerPosition,
    discountPercent: d.discountPercent,
    discountAmountCents: d.discountAmountCents,
    netAmountCents: d.netAmountCents,
    currentHouseholdTotalCents: currentMonthlyTotal,
    currentHouseholdAnnualTotalCents: currentAnnualTotal,
    projectedHouseholdTotalCents: projectedMonthlyTotal,
    projectedHouseholdAnnualTotalCents: projectedAnnualTotal,
    policyVersion: policy.version,
    expiresAt: expiresAt.toISOString(),
    discountState: (verificationHeld ? "held_pending_verification" : "applied") as
      | "applied"
      | "held_pending_verification",
    heldDiscountPercent: held ? held.discountPercent : null,
    heldDiscountAmountCents: held ? held.discountAmountCents : null,
    campaignEvaluation,
  };

  // Display-only estimate: same numbers, nothing persisted or signed.
  if (input.estimateOnly) {
    return { previewId: "", checkoutAttemptId: "", ...base };
  }

  const id = randomUUID();
  const signature = signSnapshot(
    snapshotSignaturePayload({
      id,
      householdId: input.householdId,
      learnerId: input.learnerId,
      planId: input.planId,
      billingInterval: input.billingInterval,
      listAmountCents,
      paidLearnerPosition,
      discountPercent: d.discountPercent,
      discountAmountCents: d.discountAmountCents,
      netAmountCents: d.netAmountCents,
      householdTotalBeforeCents: affectedBefore,
      householdTotalAfterCents: affectedAfter,
      policyVersion: policy.version,
      expiresAt,
      campaignCode: selectedCampaign?.code ?? null,
      campaignDiscountPct: selectedCampaign?.pct ?? null,
    }),
  );
  const checkoutAttemptId = `hca_${id.replaceAll("-", "")}`;

  await db.insert(billingPriceSnapshots).values({
    id,
    checkoutAttemptId,
    householdId: input.householdId,
    learnerId: input.learnerId,
    planId: input.planId,
    billingInterval: input.billingInterval,
    currency: "USD",
    listAmountCents,
    paidLearnerPosition,
    discountPercent: d.discountPercent,
    discountAmountCents: d.discountAmountCents,
    netAmountCents: d.netAmountCents,
    // Stored totals are the bucket of THIS subscription's interval — the
    // exact recurring charge the consent changes.
    householdTotalBeforeCents: affectedBefore,
    householdTotalAfterCents: affectedAfter,
    policyVersion: policy.version,
    // RT-02: the campaign the parent consented to (first-charge offer),
    // covered by the signature so checkout can neither add nor drop it.
    campaignCode: selectedCampaign?.code ?? null,
    campaignDiscountPct: selectedCampaign?.pct ?? null,
    signature,
    status: "issued",
    expiresAt,
  });

  return { previewId: `${id}.${signature}`, checkoutAttemptId, ...base };
}

/**
 * RT-02 — evaluate a campaign code for a household quote under the explicit
 * non-stacking policy. Never throws: every outcome is a renderable
 * evaluation with a stable reason. Selection rule (documented policy):
 *   - a learner WITH a positional household discount keeps it (recurring
 *     beats a one-time seasonal offer; the provider takes one discount per
 *     session anyway) → reason `household_discount_selected`;
 *   - a household in the verification hold applies no discount of either
 *     kind → reason `household_pending_verification`;
 *   - otherwise a valid, unrestricted DISCOUNT code is selected as a
 *     FIRST-CHARGE offer (campaign Stripe coupons are `duration: "once"`,
 *     so the renewal price is the recurring net, stated explicitly).
 */
async function evaluateCampaignForQuote(
  db: any,
  args: {
    code: string;
    planId: string;
    userEmail: string | null;
    householdDiscountPercent: number;
    verificationHeld: boolean;
    netAmountCents: number;
  },
): Promise<CampaignEvaluation> {
  const { lookupCoupon, validateCouponRow } = await import("./coupon-store.js");
  const base = {
    code: args.code.toUpperCase(),
    eligible: false,
    discountPercent: null as number | null,
    firstChargeDiscountCents: null as number | null,
    firstChargeNetAmountCents: null as number | null,
    renewalNetAmountCents: args.netAmountCents,
    selectedOffer: (args.householdDiscountPercent > 0 ? "household" : "none") as
      | "household"
      | "campaign"
      | "none",
  };
  const row = await lookupCoupon(db, args.code);
  if (!row) {
    return { ...base, reason: "not_found", explanation: "This code does not exist." };
  }
  if ((row.coupon_type ?? "DISCOUNT") !== "DISCOUNT") {
    return {
      ...base,
      reason: "not_a_price_campaign",
      explanation: "This code grants access rather than a price discount; redeem it from the coupons page.",
    };
  }
  const check = validateCouponRow(row);
  if (!check.valid) {
    return {
      ...base,
      reason: check.reason as CampaignEvaluation["reason"],
      explanation: `This code cannot be applied (${check.reason}).`,
    };
  }
  if (
    row.assigned_email &&
    String(row.assigned_email).toLowerCase() !== (args.userEmail ?? "").toLowerCase()
  ) {
    return {
      ...base,
      reason: "customer_restricted",
      explanation: "This code is reserved for a different account.",
    };
  }
  // Round-2 S2: a console price campaign may be limited to some plans and
  // checkout channels; this quote is the household checkout channel.
  const { priceCampaignGate } = await import("./price-campaigns.js");
  const gate = await priceCampaignGate(db, args.code, { planId: args.planId, channel: "household_checkout" });
  if (gate === "inactive") {
    return { ...base, reason: "inactive", explanation: "This code cannot be applied (inactive)." };
  }
  if (gate === "plan_not_eligible") {
    return {
      ...base,
      reason: "plan_not_eligible",
      explanation: "This code does not apply to the plan you chose.",
    };
  }
  if (gate === "channel_not_eligible") {
    return {
      ...base,
      reason: "channel_not_eligible",
      explanation: "This code cannot be used for a household checkout.",
    };
  }
  if (args.verificationHeld) {
    return {
      ...base,
      reason: "household_pending_verification",
      explanation:
        "Discounts are held until the household is verified; the code can be applied afterwards.",
    };
  }
  if (args.householdDiscountPercent > 0) {
    return {
      ...base,
      reason: "household_discount_selected",
      explanation:
        `Your ${args.householdDiscountPercent}% household discount repeats every renewal and was kept instead of the one-time code (one discount per checkout).`,
    };
  }
  const pct = Number(row.discount_pct ?? 0);
  const firstChargeDiscountCents = Math.round((args.netAmountCents * pct) / 100);
  return {
    code: String(row.code),
    eligible: true,
    reason: null,
    selectedOffer: "campaign",
    discountPercent: pct,
    firstChargeDiscountCents,
    firstChargeNetAmountCents: args.netAmountCents - firstChargeDiscountCents,
    renewalNetAmountCents: args.netAmountCents,
    explanation: `${pct}% off your first charge; renewals bill at the regular price.`,
  };
}

/**
 * Recompute live household economics for an issued snapshot. If the account
 * status, effective discount policy, sibling paid positions, or interval
 * totals have drifted since the quote was signed, returns a stable staleness
 * reason so the caller expires the snapshot and forces fresh consent.
 */
async function evaluateSnapshotFreshness(
  db: any,
  row: any,
  now: Date,
): Promise<string | null> {
  if (new Date(row.expiresAt).getTime() <= now.getTime()) {
    return "Price preview has expired — request a fresh preview and consent again";
  }
  const account = await loadHouseholdAccount(db, row.householdId);
  if (!account) {
    return "Household billing account changed — request a fresh preview and consent again";
  }
  const policy = await resolveEffectiveHouseholdPolicyForAccount(db, account, { now });
  if (row.policyVersion !== policy.version) {
    return "Household discount policy changed — request a fresh preview and consent again";
  }
  const subs = await loadHouseholdSubscriptions(db, row.householdId);
  const eligible = subs.filter(subscriptionHoldsPosition);
  const currentAllocations = computeHouseholdAllocations(eligible.map(toAllocationInput), policy);
  const intervalBySub = new Map<string, string>(
    eligible.map((r: any) => [r.id, r.billingInterval]),
  );
  const expectedPosition = eligible.length + 1;
  // Recomputed under the offer on sale NOW: a quote issued before the offer
  // on sale changed no longer matches and is rejected as stale below, so a
  // family can never check out at a price that is no longer offered.
  const expectedList = listAmountCentsForPlan(
    row.planId as SelfServePlanId,
    row.billingInterval as HouseholdBillingInterval,
    acquisitionOfferVersion(),
  );
  const expectedDiscount = computeHouseholdDiscount(expectedList, expectedPosition, policy);
  const annualAdd = row.billingInterval === "annual";
  const targetInterval = annualAdd ? "annual" : "monthly";
  const expectedBefore = currentAllocations
    .filter((a) => (intervalBySub.get(a.learnerSubscriptionId) ?? "monthly") === targetInterval)
    .reduce((sum, a) => sum + a.netAmountCents, 0);
  const expectedAfter = expectedBefore + expectedDiscount.netAmountCents;

  if (
    row.paidLearnerPosition !== expectedPosition ||
    row.listAmountCents !== expectedList ||
    row.discountPercent !== expectedDiscount.discountPercent ||
    row.discountAmountCents !== expectedDiscount.discountAmountCents ||
    row.netAmountCents !== expectedDiscount.netAmountCents ||
    row.householdTotalBeforeCents !== expectedBefore ||
    row.householdTotalAfterCents !== expectedAfter
  ) {
    return "Household pricing changed since this quote was issued — request a fresh preview and consent again";
  }
  return null;
}

export async function verifyPricePreviewForCheckout(
  db: any,
  input: { previewId: string; learnerId: string; householdId: string; now?: Date },
): Promise<any> {
  const now = input.now ?? new Date();
  const dot = input.previewId.indexOf(".");
  if (dot <= 0) {
    throw new HouseholdBillingError("PREVIEW_INVALID", "previewId is malformed", 400);
  }
  const id = input.previewId.slice(0, dot);
  const sig = input.previewId.slice(dot + 1);
  const [row] = await db
    .select()
    .from(billingPriceSnapshots)
    .where(eq(billingPriceSnapshots.id, id))
    .limit(1);
  if (!row) throw new HouseholdBillingError("PREVIEW_INVALID", "Unknown price preview", 404);

  const expected = signSnapshot(
    snapshotSignaturePayload({
      id: row.id,
      householdId: row.householdId,
      learnerId: row.learnerId,
      planId: row.planId,
      billingInterval: row.billingInterval,
      listAmountCents: row.listAmountCents,
      paidLearnerPosition: row.paidLearnerPosition,
      discountPercent: row.discountPercent,
      discountAmountCents: row.discountAmountCents,
      netAmountCents: row.netAmountCents,
      householdTotalBeforeCents: row.householdTotalBeforeCents,
      householdTotalAfterCents: row.householdTotalAfterCents,
      policyVersion: row.policyVersion,
      expiresAt: new Date(row.expiresAt),
      campaignCode: row.campaignCode ?? null,
      campaignDiscountPct: row.campaignDiscountPct ?? null,
    }),
  );
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  const sigOk = a.length === b.length && timingSafeEqual(a, b) && row.signature === expected;
  if (!sigOk) {
    throw new HouseholdBillingError("PREVIEW_INVALID", "Price preview signature mismatch", 400);
  }
  if (row.learnerId !== input.learnerId) {
    throw new HouseholdBillingError("PREVIEW_LEARNER_MISMATCH", "Preview was issued for a different learner", 409);
  }
  if (row.householdId !== input.householdId) {
    throw new HouseholdBillingError("PREVIEW_HOUSEHOLD_MISMATCH", "Preview was issued for a different household", 409);
  }
  if (row.status === "expired") {
    throw new HouseholdBillingError(
      "QUOTE_STALE",
      "Price preview is stale or expired — request a fresh preview and consent again",
      409,
    );
  }
  if (row.status !== "issued") {
    throw new HouseholdBillingError("PREVIEW_CONSUMED", "Price preview was already used", 409);
  }
  const staleReason = await evaluateSnapshotFreshness(db, row, now);
  if (staleReason) {
    await db
      .update(billingPriceSnapshots)
      .set({ status: "expired" })
      .where(and(eq(billingPriceSnapshots.id, row.id), eq(billingPriceSnapshots.status, "issued")));
    throw new HouseholdBillingError("QUOTE_STALE", staleReason, 409);
  }
  return row;
}

// ── checkout (internal record) ──────────────────────────────────────────────

/**
 * Consume a verified snapshot and create the pending learner subscription in
 * one transaction. The partial-unique live-per-learner index turns a
 * concurrent duplicate checkout into a clean conflict. Returns the new row;
 * the provider session is created by the caller AFTER this commits, and the
 * verified provider webhook activates the row (never the redirect).
 */
export async function consumePreviewAndCreateSubscription(
  db: any,
  input: {
    snapshot: any;
    provider?: "stripe" | "apple" | "google";
    now?: Date;
  },
): Promise<any> {
  const now = input.now ?? new Date();
  const s = input.snapshot;
  const planId = s.planId as SelfServePlanId;

  const run = async (tx: any): Promise<{ staleReason?: string; inserted?: any }> => {
    if (hasEnrollmentPolicy(db)) {
      const [learner] = await tx.select().from(learners).where(eq(learners.id, s.learnerId)).limit(1);
      if (!learner) throw new HouseholdBillingError("LEARNER_NOT_FOUND", "Learner not found", 404);
      await authorizeEnrollment(db, { operation: "checkout", tenantId: learner.tenantId, learnerId: s.learnerId, planId }, tx);
    }
    if (typeof tx.execute === "function") {
      try {
        await tx.execute(
          sql`select id from household_billing_accounts where id = ${s.householdId} for update`,
        );
      } catch {
        /* row-lock unsupported on this driver */
      }
    }
    const staleReason = await evaluateSnapshotFreshness(tx, s, now);
    if (staleReason) {
      await tx
        .update(billingPriceSnapshots)
        .set({ status: "expired" })
        .where(
          and(eq(billingPriceSnapshots.id, s.id), eq(billingPriceSnapshots.status, "issued")),
        );
      return { staleReason };
    }
    const consumed = await tx
      .update(billingPriceSnapshots)
      .set({ status: "consumed", consumedAt: now })
      .where(
        and(eq(billingPriceSnapshots.id, s.id), eq(billingPriceSnapshots.status, "issued")),
      )
      .returning({ id: billingPriceSnapshots.id });
    if (!consumed || consumed.length === 0) {
      throw new HouseholdBillingError("PREVIEW_CONSUMED", "Price preview was already used", 409);
    }
    let inserted: any;
    try {
      [inserted] = await tx
        .insert(learnerSubscriptions)
        .values({
          householdBillingAccountId: s.householdId,
          learnerId: s.learnerId,
          planId,
          // The snapshot was just verified against the offer on sale, so that
          // is the offer this subscription is bought under.
          planVersion: acquisitionOfferVersion(),
          provider: input.provider ?? "stripe",
          billingInterval: s.billingInterval,
          listAmountCents: s.listAmountCents,
          netAmountCents: s.netAmountCents,
          status: "pending_provider",
          fundingSource: "consumer",
        })
        .returning();
    } catch (err: any) {
      // ONLY a unique-constraint conflict means "duplicate": the partial
      // live-per-learner index turning a concurrent checkout into a clean
      // 409. Anything else (connection drop, FK failure, serialization
      // error) is an infrastructure fault — rethrow so it surfaces as one
      // instead of sending support after a phantom duplicate.
      const unique =
        err?.code === "23505" || /unique/i.test(String(err?.message ?? ""));
      if (unique) {
        throw new HouseholdBillingError(
          "DUPLICATE_SUBSCRIPTION",
          "This learner already has a live subscription",
          409,
        );
      }
      throw err;
    }
    return { inserted };
  };

  const outcome = typeof db.transaction === "function" ? await db.transaction(run) : await run(db);
  if (outcome.staleReason) {
    throw new HouseholdBillingError("QUOTE_STALE", outcome.staleReason, 409);
  }
  return outcome.inserted;
}

// ── provider reconciliation (webhook-driven) ────────────────────────────────

/**
 * Reconcile a VERIFIED provider subscription event onto the learner's
 * subscription row. Idempotent: keyed by provider subscription id with the
 * pending row matched by (household, learner). Enforces one provider item ↔
 * one learner (a mismatch throws so the event dead-letters loudly), stamps
 * `paidActivatedAt` exactly once (the original paid activation — the
 * immutable ranking key), then rebalances the household.
 */
export async function reconcileHouseholdSubscriptionFromProvider(
  db: any,
  input: {
    householdId: string;
    learnerId: string;
    provider: "stripe" | "apple" | "google";
    providerSubscriptionId: string;
    providerSubscriptionItemId: string | null;
    status: "trialing" | "active" | "past_due" | "canceled" | "expired";
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
    eventTime: Date;
    /**
     * The billed provider Price on this event, so plan/interval changes made
     * at the provider (Stripe portal, plan-change API) sync onto the
     * canonical row — without this, every later discount would keep pricing
     * from a stale list.
     */
    providerPriceId?: string | null;
    providerPriceInterval?: "month" | "year" | null;
    /** Policy version stamped on provider metadata at checkout time. */
    committedPolicyVersion?: string | null;
    /**
     * True when the caller re-fetched the live subscription from the provider
     * API (`subscriptions.retrieve`), allowing out-of-order or same-second
     * distinct events to converge directly to provider-current state.
     */
    authoritativeProviderState?: boolean;
  },
): Promise<{ subscriptionId: string; rebalance: RebalanceResult } | null> {
  // One provider item ↔ one learner, checked BEFORE any write.
  if (input.providerSubscriptionItemId) {
    const holders = await db
      .select()
      .from(learnerSubscriptions)
      .where(
        eq(learnerSubscriptions.providerSubscriptionItemId, input.providerSubscriptionItemId),
      );
    const liveOther = holders.find(
      (h: any) =>
        h.learnerId !== input.learnerId && LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(h.status),
    );
    if (liveOther) {
      throw new Error(
        `provider item ${input.providerSubscriptionItemId} is already live for learner ` +
          `${liveOther.learnerId}; refusing to attach it to ${input.learnerId} — ` +
          `one billing record grants access to exactly one learner`,
      );
    }
  }

  const rows = await loadHouseholdSubscriptions(db, input.householdId);
  const byProviderId = rows.find(
    (r: any) => r.providerSubscriptionId === input.providerSubscriptionId,
  );
  const pending = rows.find(
    (r: any) =>
      r.learnerId === input.learnerId &&
      r.status === "pending_provider" &&
      r.provider === input.provider,
  );
  // Orphan-charge recovery: a checkout the parent "canceled" locally before
  // the provider confirmed leaves a canceled, never-attached row — but the
  // Stripe Checkout session stays completable for its lifetime. If payment
  // then happens, RECORD it (resurrect that row) rather than dropping a
  // verified charge on the floor with no household record to cancel.
  const orphan =
    !byProviderId && !pending && (input.status === "trialing" || input.status === "active")
      ? rows
          .filter(
            (r: any) =>
              r.learnerId === input.learnerId &&
              r.provider === input.provider &&
              r.status === "canceled" &&
              r.providerSubscriptionId == null,
          )
          .sort(
            (a: any, b: any) =>
              new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
          )[0]
      : undefined;
  const target = byProviderId ?? pending ?? orphan;
  if (!target) return null;
  if (target.learnerId !== input.learnerId) {
    throw new Error(
      `provider subscription ${input.providerSubscriptionId} belongs to learner ` +
        `${target.learnerId}; event claims ${input.learnerId} — refusing cross-learner attach`,
    );
  }

  const committedPolicyBySubId = input.committedPolicyVersion
    ? { [target.id]: input.committedPolicyVersion }
    : undefined;

  // Out-of-order delivery guard on the PROVIDER event clock only (unless the
  // caller already re-fetched live authoritative state from the provider API).
  if (
    !input.authoritativeProviderState &&
    target.lastProviderEventAt &&
    input.eventTime.getTime() < new Date(target.lastProviderEventAt).getTime() &&
    target.providerSubscriptionId === input.providerSubscriptionId
  ) {
    return {
      subscriptionId: target.id,
      rebalance: await rebalanceHousehold(db, {
        householdId: input.householdId,
        reason: "activation",
        now: new Date(),
        committedPolicyBySubId,
      }),
    };
  }

  const now = input.eventTime;
  const effectiveLastEventAt =
    target.lastProviderEventAt &&
    new Date(target.lastProviderEventAt).getTime() > now.getTime()
      ? new Date(target.lastProviderEventAt)
      : now;

  // A SPONSORED row outliving its provider subscription is expected — the
  // household rail cancels the provider sub when a sponsor takes over, and
  // the sponsor (not the provider) now funds access. The provider's
  // cancellation event must not end sponsored access.
  const sponsoredRow = target.fundingSource !== "consumer";
  const applyStatus =
    sponsoredRow && (input.status === "canceled" || input.status === "expired")
      ? target.status
      : input.status;

  // Plan/interval sync from the billed provider Price: a portal or API
  // price swap must never leave the canonical list stale (every later
  // discount would compound the error).
  const priceSync: Record<string, unknown> = {};
  if (input.providerPriceId) {
    // The billed Price is the purchase record: it names the plan AND the
    // offer version. A swap to another offer's Price moves the row's version
    // and list price with it; a renewal on the same Price changes nothing.
    const resolved = resolveStripePrice(input.providerPriceId);
    if (resolved) {
      const plan = resolved.plan;
      const interval: HouseholdBillingInterval =
        input.providerPriceInterval === "year"
          ? "annual"
          : input.providerPriceInterval === "month"
            ? "monthly"
            : resolved.interval;
      const storedOffer = resolveOfferVersion({
        planId: target.planId,
        storedVersion: target.planVersion,
      }).version;
      if (
        plan !== target.planId ||
        interval !== target.billingInterval ||
        resolved.offerVersion !== storedOffer
      ) {
        priceSync.planId = plan;
        priceSync.planVersion = resolved.offerVersion;
        priceSync.billingInterval = interval;
        priceSync.listAmountCents = listAmountCentsForPlan(plan, interval, resolved.offerVersion);
      }
    }
  }

  if (hasEnrollmentPolicy(db) && ["active", "trialing"].includes(applyStatus) && (!["active", "trialing"].includes(target.status) || priceSync.planId)) {
    const [learner] = await db.select().from(learners).where(eq(learners.id, input.learnerId)).limit(1);
    await authorizeEnrollment(db, { operation: "provider-assignment", tenantId: learner?.tenantId ?? null, learnerId: input.learnerId, planId: String(priceSync.planId ?? target.planId) });
  }
  // Original paid activation: stamped once per PAID HISTORY, never moved —
  // and carried forward across a sponsorship gap or an orphan-recovery
  // re-subscription, so positions always rank by the learner's original
  // paid activation (never customer-reorderable, never reset by churn).
  let activationStamp: Record<string, unknown> = {};
  if (target.paidActivatedAt == null && (applyStatus === "trialing" || applyStatus === "active")) {
    const earliestPrior = rows
      .filter((r: any) => r.learnerId === input.learnerId && r.paidActivatedAt != null)
      .map((r: any) => new Date(r.paidActivatedAt).getTime())
      .sort((a: number, b: number) => a - b)[0];
    activationStamp = {
      paidActivatedAt: earliestPrior != null && earliestPrior < now.getTime() ? new Date(earliestPrior) : now,
    };
  }

  await db
    .update(learnerSubscriptions)
    .set({
      provider: input.provider,
      providerSubscriptionId: input.providerSubscriptionId,
      providerSubscriptionItemId:
        input.providerSubscriptionItemId ?? target.providerSubscriptionItemId ?? null,
      status: applyStatus,
      currentPeriodStart: input.currentPeriodStart,
      currentPeriodEnd: input.currentPeriodEnd,
      cancelAtPeriodEnd: sponsoredRow ? false : input.cancelAtPeriodEnd,
      ...priceSync,
      ...activationStamp,
      lastProviderEventAt: effectiveLastEventAt,
      updatedAt: now,
    })
    .where(eq(learnerSubscriptions.id, target.id));

  const rebalance = await rebalanceHousehold(db, {
    householdId: input.householdId,
    reason: "activation",
    now,
    committedPolicyBySubId,
  });
  return { subscriptionId: target.id, rebalance };
}

/**
 * Eligibility-changing lifecycle transitions (cancel, expiry, refund,
 * chargeback, sponsorship moves, plan/interval changes). Applies the state
 * change and rebalances with the matching reason. Idempotent: re-applying
 * the same terminal state is a no-op rebalance.
 */
export async function applyLearnerSubscriptionTransition(
  db: any,
  input: {
    learnerSubscriptionId: string;
    status?: string;
    fundingSource?: string;
    planId?: SelfServePlanId;
    billingInterval?: HouseholdBillingInterval;
    reason: HouseholdRebalanceReason;
    now?: Date;
  },
): Promise<RebalanceResult> {
  const now = input.now ?? new Date();
  const [row] = await db
    .select()
    .from(learnerSubscriptions)
    .where(eq(learnerSubscriptions.id, input.learnerSubscriptionId))
    .limit(1);
  if (!row) {
    throw new HouseholdBillingError("SUBSCRIPTION_NOT_FOUND", "Unknown learner subscription", 404);
  }
  const planId = input.planId ?? (row.planId as SelfServePlanId);
  const interval = input.billingInterval ?? (row.billingInterval as HouseholdBillingInterval);
  const set: Record<string, unknown> = { updatedAt: now };
  if (input.status) set.status = input.status;
  if (input.fundingSource) set.fundingSource = input.fundingSource;
  if (input.planId || input.billingInterval) {
    // An explicit switch to a DIFFERENT plan is a new sale under the offer on
    // sale. An interval change on the SAME plan keeps the offer the row was
    // bought under.
    const offerVersion =
      planId !== row.planId
        ? acquisitionOfferVersion()
        : resolveOfferVersion({ planId, storedVersion: row.planVersion }).version;
    set.planId = planId;
    set.planVersion = offerVersion;
    set.billingInterval = interval;
    set.listAmountCents = listAmountCentsForPlan(planId, interval, offerVersion);
  }
  await db
    .update(learnerSubscriptions)
    .set(set)
    .where(eq(learnerSubscriptions.id, input.learnerSubscriptionId));
  return rebalanceHousehold(db, {
    householdId: row.householdBillingAccountId,
    reason: input.reason,
    now,
  });
}

// ── read models ─────────────────────────────────────────────────────────────

export interface HouseholdSummaryRow {
  learnerId: string;
  learnerSubscriptionId: string;
  planId: string;
  planVersion: string;
  provider: string;
  /**
   * Who OWNS the billing relationship (design `Provider` vocabulary):
   * "aivo:household" for household-paid Stripe rows, "apple"/"google" for
   * store-owned rows (price read-only, managed in the owning store), or
   * "sponsor:<source>" for sponsored access (no paid position).
   */
  providerOwnership: string;
  billingInterval: string;
  listAmountCents: number;
  paidLearnerPosition: number | null;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  status: string;
  fundingSource: string;
  renewalDate: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface HouseholdSummary {
  householdId: string;
  currency: string;
  status: string;
  discountPolicyVersion: string;
  /** fresh | provider_reconciling | held_pending_verification (E3/E5). */
  priceState: HouseholdPriceState;
  /**
   * Recurring totals are PER BILLING INTERVAL: `householdTotalCents` is the
   * monthly bucket (…/mo) and `annualHouseholdTotalCents` the annual bucket
   * (…/yr) — different recurring charges are never summed into one number.
   */
  householdTotalCents: number;
  annualHouseholdTotalCents: number;
  /**
   * E3: while the household is unverified, the monthly savings the active
   * ladder would grant the current paid learners — held, then credited
   * retroactively on verification. Null when nothing is held.
   */
  heldMonthlySavingsCents: number | null;
  calculatedAt: string;
  subscriptions: HouseholdSummaryRow[];
}

/**
 * Canonical household summary — one row per learner subscription with the
 * server-authoritative position/discount/net from the CURRENT allocation
 * ledger. Web and mobile render exactly this state; no client recomputes
 * ladder positions for real billing.
 */
export async function buildHouseholdSummary(db: any, householdId: string): Promise<HouseholdSummary | null> {
  const now = new Date();
  const account = await loadHouseholdAccount(db, householdId);
  if (!account) return null;
  const subs = await loadHouseholdSubscriptions(db, householdId);
  const current: any[] = await db
    .select()
    .from(householdDiscountAllocations)
    .where(
      and(
        eq(householdDiscountAllocations.householdId, householdId),
        isNull(householdDiscountAllocations.expiresAt),
      ),
    );
  const bySub = new Map(current.map((c) => [c.learnerSubscriptionId, c]));
  const policy = await resolveEffectiveHouseholdPolicyForAccount(db, account, { now });
  const verificationHeld = account.status === "pending_verification";

  const liveRows = subs.filter((r: any) => LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status));
  const rows: HouseholdSummaryRow[] = liveRows.map((r: any) => {
    const alloc = bySub.get(r.id);
    const providerOwnership =
      r.fundingSource !== "consumer"
        ? `sponsor:${r.fundingSource}`
        : r.provider === "stripe"
          ? "aivo:household"
          : r.provider;
    return {
      learnerId: r.learnerId,
      learnerSubscriptionId: r.id,
      planId: r.planId,
      planVersion: r.planVersion,
      provider: r.provider,
      providerOwnership,
      billingInterval: r.billingInterval,
      listAmountCents: r.listAmountCents,
      paidLearnerPosition: alloc?.paidLearnerPosition ?? null,
      discountPercent: alloc?.discountPercent ?? 0,
      discountAmountCents: alloc?.discountAmountCents ?? 0,
      netAmountCents: alloc?.netAmountCents ?? r.listAmountCents,
      status: r.status,
      fundingSource: r.fundingSource,
      renewalDate: r.currentPeriodEnd
        ? new Date(r.currentPeriodEnd).toISOString()
        : null,
      cancelAtPeriodEnd: Boolean(r.cancelAtPeriodEnd),
    };
  });

  const positioned = rows.filter((r) => r.paidLearnerPosition != null);
  const total = positioned
    .filter((r) => r.billingInterval !== "annual")
    .reduce((sum, r) => sum + r.netAmountCents, 0);
  const annualTotal = positioned
    .filter((r) => r.billingInterval === "annual")
    .reduce((sum, r) => sum + r.netAmountCents, 0);

  // E3: what the ACTIVE ladder would save the current paid learners while
  // the discount is held — reported so the verify banner shows real money.
  let heldMonthlySavingsCents: number | null = null;
  if (verificationHeld) {
    const wouldBePolicy = await resolveEffectiveHouseholdPolicyForAccount(
      db,
      { ...account, status: "active" },
      { now },
    );
    const wouldBe = computeHouseholdAllocations(
      liveRows.filter(subscriptionHoldsPosition).map(toAllocationInput),
      wouldBePolicy,
    );
    heldMonthlySavingsCents = wouldBe.reduce((s, a) => s + a.discountAmountCents, 0);
  }

  // E5: any subscription still awaiting its provider's confirmation keeps
  // the household in provider_reconciling (its row is excluded from ladder
  // math until the verified event lands).
  const priceState: HouseholdPriceState = verificationHeld
    ? "held_pending_verification"
    : liveRows.some((r: any) => r.status === "pending_provider")
      ? "provider_reconciling"
      : "fresh";

  return {
    householdId,
    currency: account.currency ?? "USD",
    status: account.status,
    discountPolicyVersion: policy.version,
    priceState,
    householdTotalCents: total,
    annualHouseholdTotalCents: annualTotal,
    heldMonthlySavingsCents,
    calculatedAt: now.toISOString(),
    subscriptions: rows,
  };
}

export interface CancellationPreview {
  learnerSubscriptionId: string;
  learnerId: string;
  currentNetAmountCents: number;
  /** Monthly bucket (…/mo); annual recurring charges are reported apart. */
  currentHouseholdTotalCents: number;
  currentHouseholdAnnualTotalCents: number;
  projectedHouseholdTotalCents: number;
  projectedHouseholdAnnualTotalCents: number;
  effectiveAt: string | null;
  policyVersion: string;
  remaining: Array<{
    learnerId: string;
    learnerSubscriptionId: string;
    fromPosition: number;
    toPosition: number;
    fromNetAmountCents: number;
    toNetAmountCents: number;
    deltaCents: number;
  }>;
}

/**
 * Side-effect-free cancellation impact preview: recompute the ladder without
 * the target subscription. Remaining learners shift UP (prices can rise);
 * the household and its discounts survive the primary learner's departure.
 */
export async function buildCancellationPreview(
  db: any,
  input: { householdId: string; learnerSubscriptionId: string; now?: Date },
): Promise<CancellationPreview> {
  const now = input.now ?? new Date();
  // Same policy resolution as every priced path — an unverified household's
  // preview must show the LIST amounts it is actually charged (E3), never a
  // ladder it isn't getting.
  const account = await loadHouseholdAccount(db, input.householdId);
  const policy = await resolveEffectiveHouseholdPolicyForAccount(db, account, { now });
  const subs = await loadHouseholdSubscriptions(db, input.householdId);
  const target = subs.find((r: any) => r.id === input.learnerSubscriptionId);
  if (!target) {
    throw new HouseholdBillingError("SUBSCRIPTION_NOT_FOUND", "Unknown learner subscription", 404);
  }
  const eligible = subs.filter(subscriptionHoldsPosition);
  const before = computeHouseholdAllocations(eligible.map(toAllocationInput), policy);
  const after = computeHouseholdAllocations(
    eligible.filter((r: any) => r.id !== target.id).map(toAllocationInput),
    policy,
  );
  const beforeBySub = new Map(before.map((a) => [a.learnerSubscriptionId, a]));
  const targetBefore = beforeBySub.get(target.id);

  const intervalOf = new Map<string, string>(eligible.map((r: any) => [r.id, r.billingInterval]));
  const bucketTotal = (allocs: readonly HouseholdAllocationRow[], interval: "monthly" | "annual") =>
    allocs
      .filter((a) => {
        const iv = intervalOf.get(a.learnerSubscriptionId) ?? "monthly";
        return interval === "annual" ? iv === "annual" : iv !== "annual";
      })
      .reduce((s, a) => s + a.netAmountCents, 0);

  return {
    learnerSubscriptionId: target.id,
    learnerId: target.learnerId,
    currentNetAmountCents: targetBefore?.netAmountCents ?? target.netAmountCents,
    currentHouseholdTotalCents: bucketTotal(before, "monthly"),
    currentHouseholdAnnualTotalCents: bucketTotal(before, "annual"),
    projectedHouseholdTotalCents: bucketTotal(after, "monthly"),
    projectedHouseholdAnnualTotalCents: bucketTotal(after, "annual"),
    effectiveAt: target.currentPeriodEnd
      ? new Date(target.currentPeriodEnd).toISOString()
      : null,
    policyVersion: policy.version,
    remaining: after.map((a) => {
      const b = beforeBySub.get(a.learnerSubscriptionId);
      return {
        learnerId: a.learnerId,
        learnerSubscriptionId: a.learnerSubscriptionId,
        fromPosition: b?.paidLearnerPosition ?? a.paidLearnerPosition,
        toPosition: a.paidLearnerPosition,
        fromNetAmountCents: b?.netAmountCents ?? a.netAmountCents,
        toNetAmountCents: a.netAmountCents,
        deltaCents: a.netAmountCents - (b?.netAmountCents ?? a.netAmountCents),
      };
    }),
  };
}

// ── sponsored-access (provider ownership) transitions ───────────────────────

/** Sponsor funding sources a transition may move a learner to. */
export const SPONSOR_FUNDING_SOURCES: readonly string[] = [
  "district",
  "school",
  "enterprise",
  "pilot",
  "scholarship",
  "ngo",
];

/** Design `Provider` vocabulary → internal funding source (and back). */
export function providerOwnershipToFundingSource(to: string): string | null {
  if (to === "aivo:household") return "consumer";
  if (to.startsWith("sponsor:")) {
    const src = to.slice("sponsor:".length);
    return SPONSOR_FUNDING_SOURCES.includes(src) ? src : null;
  }
  return null;
}

export interface ProviderTransitionResult {
  learnerId: string;
  learnerSubscriptionId: string;
  fromProviderOwnership: string;
  toProviderOwnership: string;
  /**
   * True when a sponsorship ended with no live provider subscription to
   * resume: the household pays again only through a fresh consented
   * checkout — never by silently reactivating billing. The learner's
   * ORIGINAL paid activation carries forward, so re-subscribing restores
   * their original position.
   */
  resumeRequiresCheckout: boolean;
  policyVersion: string;
  householdTotalBeforeCents: number;
  householdTotalAfterCents: number;
  rebalanced: Array<{
    learnerId: string;
    fromPosition: number | null;
    toPosition: number | null;
    fromNetAmountCents: number | null;
    toNetAmountCents: number | null;
    deltaCents: number;
  }>;
}

/**
 * Screen 07 — move a learner between household-paid and sponsored access.
 *
 * Sponsorship starts: the learner LEAVES the paid ladder (their sponsor
 * covers full entitlements; nothing about tutors, Brain Clone, or progress
 * changes) and the remaining paid learners shift up. Sponsorship ends: the
 * household resumes payment and the learner re-enters ranked by their
 * ORIGINAL paid activation (positions are never customer-reorderable).
 * Returns the before/after ladder so callers can render the transition
 * honestly before/after the fact.
 */
export async function applyProviderTransition(
  db: any,
  input: { householdId: string; learnerId: string; to: string; now?: Date },
): Promise<ProviderTransitionResult> {
  const now = input.now ?? new Date();
  const toFundingSource = providerOwnershipToFundingSource(input.to);
  if (!toFundingSource) {
    throw new HouseholdBillingError(
      "INVALID_TRANSITION_TARGET",
      `Unknown provider ownership "${input.to}" — use "aivo:household" or "sponsor:<source>"`,
      400,
    );
  }
  const subs = await loadHouseholdSubscriptions(db, input.householdId);
  const target = subs.find(
    (r: any) =>
      r.learnerId === input.learnerId && LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status),
  );
  if (!target) {
    throw new HouseholdBillingError("SUBSCRIPTION_NOT_FOUND", "This learner has no live subscription", 404);
  }
  const fromProviderOwnership =
    target.fundingSource !== "consumer"
      ? `sponsor:${target.fundingSource}`
      : target.provider === "stripe"
        ? "aivo:household"
        : target.provider;
  if (target.fundingSource === toFundingSource) {
    throw new HouseholdBillingError(
      "TRANSITION_NOOP",
      `Subscription already has provider ownership ${fromProviderOwnership}`,
      409,
    );
  }

  const account = await loadHouseholdAccount(db, input.householdId);
  const policy = await resolveEffectiveHouseholdPolicyForAccount(db, account, { now });
  const eligibleBefore = subs.filter(subscriptionHoldsPosition);
  const before = computeHouseholdAllocations(eligibleBefore.map(toAllocationInput), policy);
  const beforeBySub = new Map(before.map((a) => [a.learnerSubscriptionId, a]));

  const startingSponsorship = toFundingSource !== "consumer";
  let resumeRequiresCheckout = false;
  if (startingSponsorship) {
    // The household must stop being charged the moment the sponsor takes
    // over — leaving the provider subscription billing while the row shows
    // "$0, covered by the sponsor" would silently double-charge. Stripe
    // rows are ended NOW (unused time credited); store-owned rows must be
    // ended in the owning store first (we cannot cancel them), and an
    // unreachable rail FAILS CLOSED rather than pretending.
    if (target.providerSubscriptionId) {
      if (target.provider !== "stripe") {
        throw new HouseholdBillingError(
          "PROVIDER_MANAGED",
          `This subscription is managed by ${target.provider}; end it there before the sponsorship transition.`,
          409,
        );
      }
      if (!stripeConfigured()) {
        throw new HouseholdBillingError(
          "PROVIDER_UNCONFIGURED",
          "Billing provider is unavailable; the household would keep being charged — try again shortly.",
          503,
        );
      }
      try {
        await cancelStripeSubscriptionNow(target.providerSubscriptionId);
      } catch (err) {
        if (err instanceof StripeNotConfiguredError) {
          throw new HouseholdBillingError("PROVIDER_UNCONFIGURED", err.message, 503);
        }
        throw err;
      }
    }
    await db
      .update(learnerSubscriptions)
      .set({
        fundingSource: toFundingSource,
        // Sponsor-funded: nothing billed to the household; the provider ids
        // are cleared because that subscription is ended (the audit trail
        // keeps them). A checkout that never completed is simply voided.
        netAmountCents: 0,
        providerSubscriptionId: null,
        providerSubscriptionItemId: null,
        cancelAtPeriodEnd: false,
        status: target.status === "pending_provider" ? "canceled" : target.status,
        updatedAt: now,
      })
      .where(eq(learnerSubscriptions.id, target.id));
  } else if (target.providerSubscriptionId) {
    // Legacy-shaped row that still has a live provider subscription (the
    // sponsor never took over billing): resuming is just a funding flip and
    // the rebalance below re-prices it.
    await db
      .update(learnerSubscriptions)
      .set({ fundingSource: toFundingSource, updatedAt: now })
      .where(eq(learnerSubscriptions.id, target.id));
  } else {
    // Sponsorship ended and there is NO live provider subscription (it was
    // ended when the sponsor took over). The household resumes payment only
    // through a fresh consented checkout — billing is never reactivated
    // silently. The row closes; the learner's original paid activation
    // carries forward onto the next subscription, restoring their position.
    resumeRequiresCheckout = true;
    await db
      .update(learnerSubscriptions)
      .set({ fundingSource: toFundingSource, status: "canceled", updatedAt: now })
      .where(eq(learnerSubscriptions.id, target.id));
  }

  const rebalance = await rebalanceHousehold(db, {
    householdId: input.householdId,
    reason: startingSponsorship ? "sponsorship_start" : "sponsorship_end",
    now,
  });
  const afterBySub = new Map(rebalance.allocations.map((a) => [a.learnerSubscriptionId, a]));

  const touched = new Set([
    ...before.map((a) => a.learnerSubscriptionId),
    ...rebalance.allocations.map((a) => a.learnerSubscriptionId),
  ]);
  const rebalanced = [...touched].map((subId) => {
    const b = beforeBySub.get(subId);
    const a = afterBySub.get(subId);
    const learnerId = b?.learnerId ?? a?.learnerId ?? "";
    return {
      learnerId,
      fromPosition: b?.paidLearnerPosition ?? null,
      toPosition: a?.paidLearnerPosition ?? null,
      fromNetAmountCents: b?.netAmountCents ?? null,
      toNetAmountCents: a?.netAmountCents ?? null,
      deltaCents: (a?.netAmountCents ?? 0) - (b?.netAmountCents ?? 0),
    };
  });

  return {
    learnerId: input.learnerId,
    learnerSubscriptionId: target.id,
    fromProviderOwnership,
    toProviderOwnership: input.to,
    resumeRequiresCheckout,
    policyVersion: rebalance.policyVersion,
    householdTotalBeforeCents: householdTotalCents(before),
    householdTotalAfterCents: rebalance.householdTotalCents,
    rebalanced,
  };
}

/**
 * E3 — mark the household verified and apply the graduated ladder. The
 * hold-period allocations stay in the ledger (list price, hold policy
 * version) so the retroactive credit is auditable; the response carries the
 * savings now applied.
 */
export async function verifyHouseholdAccount(
  db: any,
  input: { householdId: string; now?: Date },
): Promise<{ householdId: string; rebalance: RebalanceResult; appliedMonthlySavingsCents: number }> {
  const now = input.now ?? new Date();
  const account = await loadHouseholdAccount(db, input.householdId);
  if (!account) {
    throw new HouseholdBillingError("HOUSEHOLD_NOT_FOUND", "Unknown household billing account", 404);
  }
  if (account.status !== "pending_verification") {
    throw new HouseholdBillingError(
      "HOUSEHOLD_NOT_PENDING_VERIFICATION",
      `Household is ${account.status}; nothing to verify`,
      409,
    );
  }
  await db
    .update(householdBillingAccounts)
    .set({ status: "active", updatedAt: now })
    .where(eq(householdBillingAccounts.id, input.householdId));
  const rebalance = await rebalanceHousehold(db, {
    householdId: input.householdId,
    reason: "verification",
    now,
  });
  const appliedMonthlySavingsCents = rebalance.allocations.reduce(
    (s, a) => s + a.discountAmountCents,
    0,
  );
  return { householdId: input.householdId, rebalance, appliedMonthlySavingsCents };
}
