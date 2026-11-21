/**
 * Household multi-learner billing schema.
 *
 * Aivo's authoritative multi-learner model: there is NO flat household/Family
 * subscription. Every paid learner has an individually attributable
 * `learner_subscriptions` row (own plan, own provider subscription/item, own
 * invoice economics); one billing record NEVER grants access to more than one
 * learner (enforced by partial-unique indexes below).
 *
 * The graduated additional-learner discount (Household Discount Policy V1,
 * `household-graduated.v3` in @aivo/billing-entitlements) applies to PRICE
 * ONLY. Positions, percentages, and amounts live in the allocation ledger —
 * entitlement resolution must never read these tables.
 *
 * Money is integer cents. History is append-only: rebalances EXPIRE
 * allocations (set expires_at) and insert new rows; historical invoice
 * economics and policy versions are never overwritten.
 *
 * Migration: drizzle/0247_household_billing.sql
 */

import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  boolean,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";

// ── household billing account ───────────────────────────────────────────────

/**
 * One verified billing account per household. The account owner is the
 * authorized billing parent; `billing_customer_id` is the payment-provider
 * customer (e.g. Stripe customer id). All discounted learner subscriptions
 * must belong to the same household billing account.
 */
export const householdBillingAccounts = pgTable(
  "household_billing_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountOwnerId: uuid("account_owner_id")
      .references(() => users.id)
      .notNull(),
    /** Family tenant this household maps to (authorization scope). */
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** Provider customer id (Stripe customer, etc.). */
    billingCustomerId: varchar("billing_customer_id", { length: 255 }),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    /** active | suspended | closed | pending_verification. */
    status: varchar("status", { length: 24 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("household_billing_accounts_tenant_idx").on(t.tenantId),
    // One live household billing account per owner.
    uniqueIndex("household_billing_accounts_owner_active_unique")
      .on(t.accountOwnerId)
      .where(sql`${t.status} in ('active','pending_verification','suspended')`),
  ],
);

// ── per-learner subscriptions ───────────────────────────────────────────────

/**
 * One row per learner subscription. Strictly per learner: the partial-unique
 * indexes guarantee (a) at most one live subscription per learner and (b) one
 * live provider subscription item never backs two learners.
 *
 * `list_amount_cents` / `net_amount_cents` mirror the CURRENT canonical
 * economics (the allocation ledger keeps the history); `paid_activated_at`
 * is the ORIGINAL paid activation time and is the ranking key for
 * paid-learner positions — it never changes on plan/interval changes.
 */
export const learnerSubscriptions = pgTable(
  "learner_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdBillingAccountId: uuid("household_billing_account_id")
      .references(() => householdBillingAccounts.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** Canonical plan id (pro | premium). */
    planId: varchar("plan_id", { length: 20 }).notNull(),
    planVersion: varchar("plan_version", { length: 40 }).notNull(),
    /** stripe | apple | google. */
    provider: varchar("provider", { length: 20 }).notNull().default("stripe"),
    providerSubscriptionId: varchar("provider_subscription_id", { length: 255 }),
    providerSubscriptionItemId: varchar("provider_subscription_item_id", { length: 255 }),
    /** monthly | annual. */
    billingInterval: varchar("billing_interval", { length: 10 }).notNull().default("monthly"),
    /** Canonical per-learner list price at the current plan+interval. */
    listAmountCents: integer("list_amount_cents").notNull(),
    /** Current net after the household positional discount. */
    netAmountCents: integer("net_amount_cents").notNull(),
    /**
     * pending_provider | trialing | active | past_due | canceled | expired
     * | refunded | chargeback | sponsored_transition.
     * Only active/trialing consumer-funded rows hold household positions.
     */
    status: varchar("status", { length: 24 }).notNull().default("pending_provider"),
    /**
     * consumer | free | enterprise | district | school | pilot | scholarship
     * | ngo — who funds this subscription. Non-consumer rows never count
     * toward paid-learner positions.
     */
    fundingSource: varchar("funding_source", { length: 16 }).notNull().default("consumer"),
    /** Original paid activation time — the immutable position-ranking key. */
    paidActivatedAt: timestamp("paid_activated_at", { withTimezone: true }),
    /**
     * Creation time of the NEWEST provider event applied to this row — the
     * out-of-order delivery clock. Only provider reconciliation writes it;
     * local wall-clock writes (cancel/restore flags, rebalance net mirrors)
     * never touch it, so a redelivered older provider event can never be
     * mistaken for newer than real provider state.
     */
    lastProviderEventAt: timestamp("last_provider_event_at", { withTimezone: true }),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("learner_subscriptions_household_idx").on(t.householdBillingAccountId),
    index("learner_subscriptions_learner_idx").on(t.learnerId),
    index("learner_subscriptions_provider_sub_idx").on(t.providerSubscriptionId),
    // At most ONE live subscription per learner (duplicate purchase guard).
    uniqueIndex("learner_subscriptions_learner_live_unique")
      .on(t.learnerId)
      .where(sql`${t.status} in ('pending_provider','trialing','active','past_due')`),
    // One live provider subscription item grants access to exactly ONE
    // learner — a shared item is a data error, refused at reconcile time and
    // made impossible here under concurrency.
    uniqueIndex("learner_subscriptions_item_live_unique")
      .on(t.providerSubscriptionItemId)
      .where(
        sql`${t.status} in ('pending_provider','trialing','active','past_due') and ${t.providerSubscriptionItemId} is not null`,
      ),
  ],
);

// ── discount policy (persisted mirror of the versioned configuration) ──────

/**
 * Persisted policy versions. The catalog in @aivo/billing-entitlements is
 * the source the ACTIVE version is seeded from; rows here exist so historic
 * allocations/invoices remain joinable and auditable after future policy
 * versions ship. Rows are append-only.
 */
export const householdDiscountPolicies = pgTable(
  "household_discount_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** e.g. "household-graduated.v3" — immutable once written. */
    version: varchar("version", { length: 64 }).notNull(),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** draft | active | retired. */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("household_discount_policies_version_unique").on(t.version)],
);

export const householdDiscountTiers = pgTable(
  "household_discount_tiers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    policyId: uuid("policy_id")
      .references(() => householdDiscountPolicies.id)
      .notNull(),
    paidLearnerPositionFrom: integer("paid_learner_position_from").notNull(),
    /** NULL = open-ended tier (position N and above). */
    paidLearnerPositionTo: integer("paid_learner_position_to"),
    percentageOff: integer("percentage_off").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("household_discount_tiers_policy_idx").on(t.policyId),
    uniqueIndex("household_discount_tiers_policy_from_unique").on(
      t.policyId,
      t.paidLearnerPositionFrom,
    ),
  ],
);

// ── discount allocation ledger (append-only) ────────────────────────────────

/**
 * The per-learner discount ledger. The CURRENT allocation for a subscription
 * is the row with `expires_at IS NULL`; a rebalance expires superseded rows
 * and appends replacements. Historical rows preserve the exact economics
 * (position, percent, amounts, policy version) every invoice was computed
 * under — they are never updated in place or deleted.
 */
export const householdDiscountAllocations = pgTable(
  "household_discount_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .references(() => householdBillingAccounts.id)
      .notNull(),
    learnerSubscriptionId: uuid("learner_subscription_id")
      .references(() => learnerSubscriptions.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    policyVersion: varchar("policy_version", { length: 64 }).notNull(),
    paidLearnerPosition: integer("paid_learner_position").notNull(),
    listAmountCents: integer("list_amount_cents").notNull(),
    discountPercent: integer("discount_percent").notNull(),
    discountAmountCents: integer("discount_amount_cents").notNull(),
    netAmountCents: integer("net_amount_cents").notNull(),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).defaultNow().notNull(),
    /** NULL while current; set (never rewritten) when a rebalance supersedes it. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /**
     * Why this allocation was (re)computed: checkout | activation | cancel |
     * expire | plan_change | interval_change | sponsorship_start |
     * sponsorship_end | refund | chargeback | household_merge |
     * household_split | migration | verification | manual.
     */
    reason: varchar("reason", { length: 32 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("household_discount_allocations_household_idx").on(t.householdId),
    index("household_discount_allocations_learner_idx").on(t.learnerId),
    // One CURRENT allocation per learner subscription.
    uniqueIndex("household_discount_allocations_current_unique")
      .on(t.learnerSubscriptionId)
      .where(sql`${t.expiresAt} is null`),
  ],
);

// ── signed, expiring price snapshots (checkout previews) ────────────────────

/**
 * Server-computed price previews. Checkout accepts ONLY a previewId (plus
 * explicit consent) — never client-supplied amounts, discounts, positions,
 * or totals. A snapshot is single-use (`status` issued → consumed) and
 * expires; a stale or already-consumed snapshot cannot be checked out.
 * `signature` is an HMAC over the priced fields so a tampered id/row is
 * rejected even if the table is written through another path.
 */
export const billingPriceSnapshots = pgTable(
  "billing_price_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Client-visible checkout attempt correlation id. */
    checkoutAttemptId: varchar("checkout_attempt_id", { length: 64 }).notNull(),
    householdId: uuid("household_id")
      .references(() => householdBillingAccounts.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    planId: varchar("plan_id", { length: 20 }).notNull(),
    /** Purchased/quoted catalog version (e.g. "2026-11-20.1"), covered by HMAC signature. */
    planVersion: varchar("plan_version", { length: 40 }),
    /** monthly | annual. */
    billingInterval: varchar("billing_interval", { length: 10 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    listAmountCents: integer("list_amount_cents").notNull(),
    paidLearnerPosition: integer("paid_learner_position").notNull(),
    discountPercent: integer("discount_percent").notNull(),
    discountAmountCents: integer("discount_amount_cents").notNull(),
    netAmountCents: integer("net_amount_cents").notNull(),
    householdTotalBeforeCents: integer("household_total_before_cents").notNull(),
    householdTotalAfterCents: integer("household_total_after_cents").notNull(),
    policyVersion: varchar("policy_version", { length: 64 }).notNull(),
    /**
     * RT-02: campaign code selected for this quote (non-stacking — only when
     * the learner has no positional household discount). First-charge offer;
     * the recurring amounts above are untouched. Covered by the signature.
     */
    campaignCode: varchar("campaign_code", { length: 64 }),
    campaignDiscountPct: integer("campaign_discount_pct"),
    /** HMAC-SHA256 (hex) over the priced fields. */
    signature: varchar("signature", { length: 128 }).notNull(),
    /** issued | consumed | expired. */
    status: varchar("status", { length: 16 }).notNull().default("issued"),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("billing_price_snapshots_household_idx").on(t.householdId),
    index("billing_price_snapshots_learner_idx").on(t.learnerId),
    uniqueIndex("billing_price_snapshots_attempt_unique").on(t.checkoutAttemptId),
  ],
);
