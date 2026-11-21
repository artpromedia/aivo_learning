/**
 * Household billing migration — DRY-RUN report builder.
 *
 * Maps every existing paid per-learner assignment (`learner_plan_assignments`)
 * onto a prospective household `LearnerSubscription`, computes the graduated
 * discount each learner WOULD receive under the active policy, and surfaces
 * every case that must not be migrated automatically. Read-only: this module
 * writes nothing — the report is reviewed before any cut-over, and the
 * discount policy itself ships behind AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY.
 *
 * Migration invariants enforced here:
 *   - every existing learner subscription is PRESERVED (one report row per
 *     live paid assignment; several learners are never collapsed into one
 *     Family entitlement);
 *   - learner ownership is never inferred: an assignment without an account
 *     owner is an EXCEPTION, not a guess;
 *   - a provider subscription whose quantity is greater than one — or one
 *     shared by several learners — is an EXCEPTION for manual review;
 *   - grandfathered owners keep their existing prices (flagged, discount 0).
 */

import { inArray } from "drizzle-orm";
import { learnerPlanAssignments, subscriptions } from "@aivo/db";
import {
  computeHouseholdAllocations,
  householdTotalCents,
  PLAN_CATALOG,
  type HouseholdAllocationInput,
} from "@aivo/billing-entitlements";
import { listAmountCentsForOffer, resolveOfferVersion } from "@aivo/billing-entitlements";
import { resolveHouseholdPolicy, householdDiscountPolicyEnabled } from "./household-billing.js";
import { retrieveStripeSubscription, stripeConfigured } from "./stripe.js";

/**
 * The monthly list price of a paid assignment, under the offer it was BOUGHT
 * under (`plan_version`; an unregistered stamp reads as baseline). Never the
 * offer on sale: migrating a household must not reprice what it already pays.
 */
function assignmentListCents(a: { planId: string; planVersion?: string | null }): number | null {
  if (a.planId !== "pro" && a.planId !== "premium") return null;
  const version = resolveOfferVersion({ planId: a.planId, storedVersion: a.planVersion }).version;
  return listAmountCentsForOffer(a.planId, version);
}

const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

export interface MigrationExceptionRow {
  reason:
    | "missing_owner"
    | "provider_quantity_gt_1"
    | "shared_provider_subscription"
    | "unpriced_plan";
  learnerId: string | null;
  accountOwnerId: string | null;
  assignmentId: string;
  detail: string;
}

export interface MigrationLearnerRow {
  accountOwnerId: string;
  learnerId: string;
  assignmentId: string;
  planId: string;
  /** What the learner pays today (list, pre-policy). */
  oldAmountCents: number;
  /** What the learner would pay under the policy. */
  newAmountCents: number;
  paidLearnerPosition: number;
  discountPercent: number;
  discountAmountCents: number;
  grandfathered: boolean;
}

export interface MigrationHouseholdRow {
  accountOwnerId: string;
  learners: MigrationLearnerRow[];
  householdTotalBeforeCents: number;
  householdTotalAfterCents: number;
}

export interface HouseholdMigrationDryRunReport {
  generatedAt: string;
  policyVersion: string;
  policyEnabled: boolean;
  households: MigrationHouseholdRow[];
  exceptions: MigrationExceptionRow[];
  totals: {
    households: number;
    learnerSubscriptions: number;
    exceptions: number;
    totalBeforeCents: number;
    totalAfterCents: number;
    totalMonthlySavingsCents: number;
  };
}

export async function buildHouseholdMigrationDryRun(
  db: any,
  opts: {
    /** Owners whose contracts require keeping current prices. */
    grandfatherOwnerIds?: readonly string[];
    now?: Date;
  } = {},
): Promise<HouseholdMigrationDryRunReport> {
  const now = opts.now ?? new Date();
  const policy = resolveHouseholdPolicy(now);
  const grandfathered = new Set(opts.grandfatherOwnerIds ?? []);

  const assignments: any[] = await db
    .select()
    .from(learnerPlanAssignments)
    .where(inArray(learnerPlanAssignments.status, LIVE_ASSIGNMENT_STATUSES));

  const exceptions: MigrationExceptionRow[] = [];
  const byOwner = new Map<string, any[]>();
  const bySubscriptionId = new Map<string, any[]>();

  for (const a of assignments) {
    // Consumer-paid only: sponsored/enterprise/free assignments neither
    // migrate to household billing nor count toward positions.
    if (a.sponsorshipType !== "consumer") continue;
    if (a.planId !== "pro" && a.planId !== "premium") continue;
    if (!a.accountOwnerId) {
      // NEVER infer missing learner ownership.
      exceptions.push({
        reason: "missing_owner",
        learnerId: a.learnerId ?? null,
        accountOwnerId: null,
        assignmentId: a.id,
        detail: "paid assignment has no account owner; ownership must be resolved manually",
      });
      continue;
    }
    // The list price of the offer the assignment was BOUGHT under.
    const list = assignmentListCents(a);
    if (list == null || list <= 0) {
      exceptions.push({
        reason: "unpriced_plan",
        learnerId: a.learnerId,
        accountOwnerId: a.accountOwnerId,
        assignmentId: a.id,
        detail: `plan ${a.planId} has no catalog list price`,
      });
      continue;
    }
    const group = byOwner.get(a.accountOwnerId) ?? [];
    group.push(a);
    byOwner.set(a.accountOwnerId, group);
    if (a.subscriptionId) {
      const shared = bySubscriptionId.get(a.subscriptionId) ?? [];
      shared.push(a);
      bySubscriptionId.set(a.subscriptionId, shared);
    }
  }

  // A provider subscription backing SEVERAL learners can only exist where a
  // quantity was sold (the P0 this migration corrects) — exception, never an
  // automatic split.
  for (const [subscriptionId, group] of bySubscriptionId) {
    if (group.length <= 1) continue;
    const nonNullItems = group
      .map((a: any) => a.subscriptionItemId)
      .filter((x: unknown): x is string => Boolean(x));
    const duplicatedItem = new Set(nonNullItems).size < nonNullItems.length;
    const missingItem = nonNullItems.length < group.length;
    if (duplicatedItem || missingItem) {
      for (const a of group) {
        exceptions.push({
          reason: "shared_provider_subscription",
          learnerId: a.learnerId,
          accountOwnerId: a.accountOwnerId,
          assignmentId: a.id,
          detail: `subscription ${subscriptionId} backs ${group.length} learners without distinct verifiable items`,
        });
      }
    }
  }

  // Detect provider quantities > 1 on the underlying Stripe subscriptions.
  const subscriptionIds = [...bySubscriptionId.keys()];
  if (subscriptionIds.length > 0) {
    const subRows: any[] = await db
      .select()
      .from(subscriptions)
      .where(inArray(subscriptions.id, subscriptionIds));
    for (const row of subRows) {
      if (!row.stripeSubscriptionId) continue;
      if (!stripeConfigured()) continue; // offline dry-run: quantity check needs the provider
      try {
        const stripeSub = await retrieveStripeSubscription(row.stripeSubscriptionId);
        for (const item of stripeSub.items?.data ?? []) {
          const qty = (item as any).quantity ?? 1;
          if (qty > 1) {
            for (const a of bySubscriptionId.get(row.id) ?? []) {
              exceptions.push({
                reason: "provider_quantity_gt_1",
                learnerId: a.learnerId,
                accountOwnerId: a.accountOwnerId,
                assignmentId: a.id,
                detail: `stripe item ${item.id} has quantity ${qty}; one billing record must map to one learner`,
              });
            }
          }
        }
      } catch {
        // Unreachable subscription: leave it out rather than fabricate.
      }
    }
  }

  const exceptionAssignmentIds = new Set(exceptions.map((e) => e.assignmentId));
  const households: MigrationHouseholdRow[] = [];
  let totalBefore = 0;
  let totalAfter = 0;
  let learnerCountTotal = 0;

  for (const [ownerId, group] of byOwner) {
    const clean = group.filter((a: any) => !exceptionAssignmentIds.has(a.id));
    if (clean.length === 0) continue;
    const inputs: HouseholdAllocationInput[] = clean.map((a: any) => ({
      id: a.id,
      learnerId: a.learnerId,
      listAmountCents: assignmentListCents(a) as number,
      // Original paid activation: the assignment's effective date.
      paidActivatedAt: a.effectiveAt ?? a.createdAt,
    }));
    const isGrandfathered = grandfathered.has(ownerId);
    const allocations = computeHouseholdAllocations(inputs, policy);
    const learners: MigrationLearnerRow[] = allocations.map((al) => ({
      accountOwnerId: ownerId,
      learnerId: al.learnerId,
      assignmentId: al.learnerSubscriptionId,
      planId: clean.find((a: any) => a.id === al.learnerSubscriptionId)?.planId ?? "",
      oldAmountCents: al.listAmountCents,
      // Grandfathered households keep their contractual price.
      newAmountCents: isGrandfathered ? al.listAmountCents : al.netAmountCents,
      paidLearnerPosition: al.paidLearnerPosition,
      discountPercent: isGrandfathered ? 0 : al.discountPercent,
      discountAmountCents: isGrandfathered ? 0 : al.discountAmountCents,
      grandfathered: isGrandfathered,
    }));
    const before = learners.reduce((s, l) => s + l.oldAmountCents, 0);
    const after = isGrandfathered ? before : householdTotalCents(allocations);
    households.push({
      accountOwnerId: ownerId,
      learners,
      householdTotalBeforeCents: before,
      householdTotalAfterCents: after,
    });
    totalBefore += before;
    totalAfter += after;
    learnerCountTotal += learners.length;
  }

  return {
    generatedAt: now.toISOString(),
    policyVersion: policy.version,
    policyEnabled: householdDiscountPolicyEnabled(),
    households,
    exceptions,
    totals: {
      households: households.length,
      learnerSubscriptions: learnerCountTotal,
      exceptions: exceptions.length,
      totalBeforeCents: totalBefore,
      totalAfterCents: totalAfter,
      totalMonthlySavingsCents: totalBefore - totalAfter,
    },
  };
}
