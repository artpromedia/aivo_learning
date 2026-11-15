import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  boolean,
  integer,
  text,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { subscriptionStatusEnum } from "./enums.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
    stripePriceId: varchar("stripe_price_id", { length: 255 }),
    plan: varchar("plan", { length: 100 }).notNull(),
    status: subscriptionStatusEnum("status").default("ACTIVE"),
    /**
     * Mirror of Stripe `subscription.status` in lowercase form. The
     * legacy `status` enum stays for backward compatibility, but
     * `stripeStatus` is the authoritative state used by entitlements.
     */
    stripeStatus: varchar("stripe_status", { length: 32 }),
    paymentStatus: varchar("payment_status", { length: 32 }),
    /**
     * Stripe `payment_method.id` for the customer's default card. Set
     * from the `payment_method.attached` webhook; surfaces in the
     * customer-facing payment-method strip and drives "card on file"
     * banners.
     */
    defaultPaymentMethodId: varchar("default_payment_method_id", { length: 255 }),
    /** Last 4 digits of the default card, captured at attach time. */
    defaultPaymentMethodLast4: varchar("default_payment_method_last4", { length: 8 }),
    /** Card brand (e.g., "visa"), captured at attach time. */
    defaultPaymentMethodBrand: varchar("default_payment_method_brand", { length: 32 }),
    /**
     * When the most recent `customer.subscription.trial_will_end` event
     * fired. Used by comms-svc to avoid sending duplicate trial-ending
     * reminders.
     */
    trialWillEndNotifiedAt: timestamp("trial_will_end_notified_at"),
    /**
     * Idempotency latch for the daily trial-ending reminder job
     * (billing.daily-trial-ending-reminders). Set after a reminder is
     * successfully dispatched so retries never double-send.
     */
    trialEndingReminderSentAt: timestamp("trial_ending_reminder_sent_at"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    canceledAt: timestamp("canceled_at"),
    trialEndsAt: timestamp("trial_ends_at"),
    /** Stripe subscription.trial_start — proves the 30-day trial window. */
    trialStartedAt: timestamp("trial_started_at"),
    /**
     * When the parent accepted the trial auto-conversion terms ("charge my
     * card when the trial ends unless I cancel"). Stamped from the Stripe
     * subscription metadata written at Checkout creation; durable consent
     * for the automatic first charge.
     */
    trialConsentedAt: timestamp("trial_consented_at"),
    /** PLAN_CATALOG_VERSION the accepted terms described. */
    trialConsentTermsVersion: varchar("trial_consent_terms_version", { length: 40 }),
    /**
     * Timestamp of the most recent Stripe event we've applied to this
     * row, sourced from `event.created`. Webhook handlers compare
     * incoming events against this value and skip writes that would
     * regress the row from a newer event — Stripe can deliver events
     * out of order under retries.
     */
    lastStripeEventAt: timestamp("last_stripe_event_at"),
    /**
     * Payment rail this subscription is billed on: 'stripe' (web/Android
     * checkout) or 'apple' (iOS StoreKit IAP, drizzle/0155). Both rails
     * converge onto THIS table so entitlement reads have one source of
     * truth; the provider column keeps the gateway reference columns
     * (`stripe_subscription_id` vs `apple_original_transaction_id`)
     * unambiguous and lets the verify path 409 a cross-rail double-buy.
     */
    provider: varchar("provider", { length: 16 }).default("stripe").notNull(),
    /**
     * Apple's originalTransactionId — the App Store analog of
     * `stripe_subscription_id` (stable across renewals). Set only when
     * provider = 'apple'.
     */
    appleOriginalTransactionId: varchar("apple_original_transaction_id", { length: 64 }),
    /**
     * Apple's `signedDate` of the most recent verified JWS applied to this
     * row — the App Store analog of `last_stripe_event_at`. Notification
     * handlers skip writes older than this (out-of-order redelivery guard).
     */
    lastAppleSignedDate: timestamp("last_apple_signed_date"),
    /**
     * Google Play purchase token — the Play analog of
     * `stripe_subscription_id` / `apple_original_transaction_id` (stable for
     * the life of the subscription; upgrades mint a new one chained via
     * linkedPurchaseToken, and the upsert rebinds this column). Set only
     * when provider = 'google' (drizzle/0191).
     */
    googlePurchaseToken: varchar("google_purchase_token", { length: 255 }),
    /**
     * DeveloperNotification `eventTimeMillis` of the most recent RTDN (or
     * verify time) applied to this row — the Play analog of
     * `last_stripe_event_at`. Handlers skip writes older than this
     * (out-of-order redelivery guard).
     */
    lastGoogleEventTime: timestamp("last_google_event_time"),
    /**
     * Canonical SubscriptionLifecycleStatus (@aivo/billing-entitlements
     * SUBSCRIPTION_LIFECYCLE_STATUSES) — the ONE vocabulary every billing
     * status surface switches on. Written by all three rails; old rows
     * (null) are projected at read time via deriveLifecycleStatus.
     */
    lifecycleStatus: varchar("lifecycle_status", { length: 32 }),
    /**
     * Lifecycle side-band facts the status cards render: graceExpiresAt,
     * holdStartedAt, pauseResumesAt, revokedAt… Shape is additive JSON —
     * consumers must tolerate missing keys.
     */
    lifecycleContext: jsonb("lifecycle_context"),
    /**
     * In-flight store purchase awaiting settlement (Play PENDING / RTDN
     * resolution): { rail, orderRef, productId, createdAt }. Cleared when the
     * purchase settles or is cancelled; drives the client's pending card.
     */
    pendingPurchase: jsonb("pending_purchase"),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("subscriptions_tenant_idx").on(table.tenantId),
    uniqueIndex("subscriptions_stripe_sub_unique").on(table.stripeSubscriptionId),
    // One local subscription row per Apple subscription (originalTransactionId
    // is stable across renewals). NULLs (Stripe rows) don't participate.
    uniqueIndex("subscriptions_apple_orig_txn_unique").on(table.appleOriginalTransactionId),
    // One local subscription row per Play subscription (purchaseToken is
    // stable across renewals). NULLs (Stripe/Apple rows) don't participate.
    uniqueIndex("subscriptions_google_purchase_token_unique").on(table.googlePurchaseToken),
  ],
);

export const tutorSubscriptions = pgTable(
  "tutor_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    tutorSku: varchar("tutor_sku", { length: 100 }).notNull(),
    status: varchar("status", { length: 20 }).default("active"),
    stripeItemId: varchar("stripe_item_id", { length: 255 }),
    activatedAt: timestamp("activated_at").defaultNow().notNull(),
    deactivatedAt: timestamp("deactivated_at"),
    graceEndsAt: timestamp("grace_ends_at"),
  },
  (table) => [
    index("tutor_subs_user_idx").on(table.userId),
    // Partial unique: at most one active/grace_period entitlement per
    // (user, tutor). Canceled rows are kept for audit and don't
    // participate in the uniqueness constraint.
    uniqueIndex("tutor_subs_user_sku_unique")
      .on(table.userId, table.tutorSku)
      .where(sql`${table.status} in ('active', 'grace_period')`),
    // Migration 0410: the daily add-on grace-expiry job (billing-svc
    // jobs/addon-grace-expiry.ts) reads only rows still in grace.
    index("tutor_subs_grace_expiry_idx")
      .on(table.graceEndsAt)
      .where(sql`${table.status} = 'grace_period'`),
  ],
);

/**
 * Persisted view of Stripe invoices for a tenant. Webhook handlers
 * upsert by `stripeInvoiceId`; the customer-facing invoice list reads
 * from here so it survives page reload and app restart.
 */
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    stripeInvoiceId: varchar("stripe_invoice_id", { length: 255 }).notNull(),
    stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
    number: varchar("number", { length: 64 }),
    status: varchar("status", { length: 32 }).notNull(),
    amountDue: integer("amount_due").default(0).notNull(),
    amountPaid: integer("amount_paid").default(0).notNull(),
    currency: varchar("currency", { length: 8 }).default("usd").notNull(),
    hostedInvoiceUrl: text("hosted_invoice_url"),
    invoicePdf: text("invoice_pdf"),
    periodStart: timestamp("period_start"),
    periodEnd: timestamp("period_end"),
    paidAt: timestamp("paid_at"),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    /** Stripe `event.created` of the last event applied to this row. */
    lastStripeEventAt: timestamp("last_stripe_event_at"),
  },
  (table) => [
    index("invoices_tenant_idx").on(table.tenantId),
    uniqueIndex("invoices_stripe_id_unique").on(table.stripeInvoiceId),
  ],
);

/**
 * Sprint 4 — district seat pooling.
 *
 * One pool per parent tenant (a district). `total` is the contracted
 * seat count; `allocated` is the materialized sum of effective child
 * allocations; `used` is the latest figure from the nightly utilization
 * job. `hardCap`, when set, is the one ceiling that blocks usage — by
 * default over-utilization only raises a `billing.overage` event. See
 * ADR 0033 and `services/billing-svc/src/domain/seats.ts`.
 */
export const seatPools = pgTable(
  "seat_pools",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    planId: varchar("plan_id", { length: 100 }).notNull(),
    total: integer("total").default(0).notNull(),
    allocated: integer("allocated").default(0).notNull(),
    used: integer("used").default(0).notNull(),
    /** Per-tenant hard usage ceiling. NULL = overage allowed (event only). */
    hardCap: integer("hard_cap"),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("seat_pools_tenant_unique").on(table.tenantId)],
);

/**
 * Immutable log of seat moves. `fromTenantId` NULL means a fresh grant
 * from the pool's unallocated remainder. `effectiveAt` may be future-
 * dated — the row is persisted immediately but only folded into the
 * materialized state once its effective instant passes (the nightly job
 * promotes matured rows). `version` increments per pool so the matrix
 * can show ordering; `supersededBy` marks a row replaced by a correction.
 */
export const seatAllocations = pgTable(
  "seat_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    poolId: uuid("pool_id")
      .references(() => seatPools.id)
      .notNull(),
    fromTenantId: uuid("from_tenant_id").references(() => tenants.id),
    toTenantId: uuid("to_tenant_id")
      .references(() => tenants.id)
      .notNull(),
    count: integer("count").notNull(),
    effectiveAt: timestamp("effective_at").notNull(),
    /** pending → effective once `effectiveAt` passes; superseded on correction. */
    status: varchar("status", { length: 24 }).default("pending").notNull(),
    version: integer("version").default(1).notNull(),
    supersededBy: uuid("superseded_by"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("seat_allocations_pool_idx").on(table.poolId),
    index("seat_allocations_to_idx").on(table.toTenantId),
    index("seat_allocations_effective_idx").on(table.effectiveAt),
  ],
);

/**
 * Versioned audit trail for every allocation change (create, supersede,
 * promote). Distinct from `seat_allocations` (the live log) so a
 * correction never loses the prior shape — required for ASC 606 and the
 * billing-disputes runbook.
 */
export const seatAllocationHistory = pgTable(
  "seat_allocation_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    allocationId: uuid("allocation_id").notNull(),
    poolId: uuid("pool_id").notNull(),
    action: varchar("action", { length: 24 }).notNull(),
    fromTenantId: uuid("from_tenant_id"),
    toTenantId: uuid("to_tenant_id").notNull(),
    count: integer("count").notNull(),
    effectiveAt: timestamp("effective_at").notNull(),
    version: integer("version").notNull(),
    actorId: uuid("actor_id"),
    details: jsonb("details").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("seat_allocation_history_pool_idx").on(table.poolId, table.createdAt)],
);

/**
 * District-rollup cache of Stripe invoices. Distinct from `invoices`
 * (the per-tenant customer-facing mirror): this is keyed for fast
 * cross-school listing and stores the object-storage key + signed-URL
 * expiry for the cached PDF rather than Stripe's hosted URL.
 */
export const invoicesCache = pgTable(
  "invoices_cache",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    stripeInvoiceId: varchar("stripe_invoice_id", { length: 255 }).notNull(),
    number: varchar("number", { length: 64 }),
    status: varchar("status", { length: 32 }).notNull(),
    amountDue: integer("amount_due").default(0).notNull(),
    amountPaid: integer("amount_paid").default(0).notNull(),
    currency: varchar("currency", { length: 8 }).default("usd").notNull(),
    /** Object-storage key for the cached PDF; served via signed URL. */
    pdfObjectKey: text("pdf_object_key"),
    pdfSignedUrlExpiresAt: timestamp("pdf_signed_url_expires_at"),
    hostedInvoiceUrl: text("hosted_invoice_url"),
    periodStart: timestamp("period_start"),
    periodEnd: timestamp("period_end"),
    issuedAt: timestamp("issued_at"),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("invoices_cache_tenant_idx").on(table.tenantId, table.issuedAt),
    uniqueIndex("invoices_cache_stripe_id_unique").on(table.stripeInvoiceId),
  ],
);

/**
 * Stripe webhook idempotency. Insert the event id at the start of
 * handling; if the row already exists, the webhook is a replay and we
 * acknowledge without re-processing.
 */
/**
 * Stripe provider-event inbox.
 *
 * GL-F04: this was a bare dedup table — insert the event id, dispatch, then
 * stamp `processed_at` or `error`. A redelivery conflicted on the id and was
 * acknowledged as a duplicate WITHOUT consulting `processed_at`, so an event
 * whose dispatch had failed (or whose process died after the insert) was
 * acknowledged forever and never retried. The inbox columns below make the
 * row a state machine instead of a marker: see
 * services/billing-svc/src/lib/provider-inbox.ts.
 */
export const stripeWebhookEvents = pgTable(
  "stripe_webhook_events",
  {
    id: varchar("id", { length: 255 }).primaryKey(),
    type: varchar("type", { length: 128 }).notNull(),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
    processedAt: timestamp("processed_at"),
    error: text("error"),
    /** received | processing | applied | retryable | dead_letter */
    status: varchar("status", { length: 16 }).default("received").notNull(),
    /** Dispatch attempts so far — drives the backoff and the dead-letter cap. */
    attempts: integer("attempts").default(0).notNull(),
    /** Worker identity holding the processing lease (null when unheld). */
    leaseOwner: varchar("lease_owner", { length: 64 }),
    /** When the lease expires; an expired lease may be stolen by any worker. */
    leaseExpiresAt: timestamp("lease_expires_at"),
    /** Earliest time a `retryable` row may be re-dispatched. */
    nextAttemptAt: timestamp("next_attempt_at"),
    /** Last failure, sanitized — never a raw provider payload. */
    lastError: text("last_error"),
  },
  (table) => [
    index("stripe_webhook_events_status_idx").on(table.status, table.nextAttemptAt),
  ],
);

/**
 * Coupon engine source of truth (Sprint 7; canonicalised in Sprint 4 of the
 * district-pilot pack). Previously bootstrapped by defensive
 * `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE … ADD COLUMN` DDL inside
 * `services/billing-svc/src/routes/coupons.ts`; now a real migration
 * (drizzle/0090_billing_coupons.sql) so fresh DBs and schema-drift agree.
 *
 *   - DISCOUNT      → `discount_pct`
 *   - SUBSCRIPTION  → `grants_duration_days`
 *   - PROVISIONING  → `grants_tier` + `grants_plan` (+ `grants_seat_limit`,
 *                     `grants_duration_days`); the district-pilot path mints +
 *                     redeems these.
 */
export const billingCoupons = pgTable("billing_coupons", {
  code: varchar("code", { length: 64 }).primaryKey(),
  description: text("description"),
  discountPct: integer("discount_pct").notNull().default(0),
  maxRedemptions: integer("max_redemptions"),
  redemptions: integer("redemptions").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  couponType: varchar("coupon_type", { length: 20 }).notNull().default("DISCOUNT"),
  grantsTier: varchar("grants_tier", { length: 30 }),
  grantsPlan: varchar("grants_plan", { length: 50 }),
  grantsSeatLimit: integer("grants_seat_limit"),
  grantsDurationDays: integer("grants_duration_days"),
  // Coupon hardening (drizzle/0146): binding, windowing, per-user caps,
  // campaign grouping. All nullable — existing coupons behave as before.
  assignedEmail: varchar("assigned_email", { length: 255 }),
  maxRedemptionsPerUser: integer("max_redemptions_per_user"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  campaign: varchar("campaign", { length: 100 }),
});

/**
 * Durable per-redemption ledger (drizzle/0146). One row per redemption
 * ATTEMPT — succeeded and failed alike — so the platform can enforce
 * per-user caps, keep re-redeems idempotent, show admins real redemption
 * history including failures, and aggregate campaign analytics. The global
 * `billing_coupons.redemptions` counter remains authoritative for the
 * exhaustion check; the redeem path claims it atomically before provisioning.
 */
export const billingCouponRedemptions = pgTable(
  "billing_coupon_redemptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 64 }).notNull(),
    campaign: varchar("campaign", { length: 100 }),
    couponType: varchar("coupon_type", { length: 20 }).notNull(),
    userId: uuid("user_id"),
    email: varchar("email", { length: 255 }),
    tenantId: uuid("tenant_id"),
    status: varchar("status", { length: 20 }).notNull().default("succeeded"),
    failureReason: varchar("failure_reason", { length: 64 }),
    details: jsonb("details"),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    codeIdx: index("billing_coupon_redemptions_code_idx").on(t.code),
    userIdx: index("billing_coupon_redemptions_user_idx").on(t.userId),
    timeIdx: index("billing_coupon_redemptions_time_idx").on(t.redeemedAt),
  }),
);

/**
 * DISCOUNT-coupon redemption lifecycle (drizzle/0337, red-team RT-01).
 * A redeemed price-discount code is never "applied" at lookup time: it is
 * RESERVED here (claiming one `billing_coupons.redemptions` slot under a
 * TTL), attached to a provider checkout session as a REAL Stripe discount
 * (`checkout_created`), and only counted as redeemed (`consumed` + the
 * ledger's `succeeded` row) when the provider confirms the discounted
 * payment. Abandoned/expired checkouts release the slot back to the
 * campaign budget.
 *
 * status: reserved | checkout_created | consumed | released | expired.
 */
export const billingDiscountReservations = pgTable(
  "billing_discount_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 64 }).notNull(),
    userId: uuid("user_id"),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id"),
    status: varchar("status", { length: 24 }).notNull().default("reserved"),
    discountPct: integer("discount_pct").notNull(),
    checkoutSessionId: varchar("checkout_session_id", { length: 255 }),
    stripeCouponId: varchar("stripe_coupon_id", { length: 255 }),
    /** Provider-confirmed discount amount from the completed session. */
    amountDiscountCents: integer("amount_discount_cents"),
    currency: varchar("currency", { length: 8 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    details: jsonb("details"),
  },
  (t) => ({
    codeIdx: index("billing_discount_reservations_code_idx").on(t.code),
    userIdx: index("billing_discount_reservations_user_idx").on(t.userId),
    sweepIdx: index("billing_discount_reservations_sweep_idx").on(t.status, t.expiresAt),
    sessionUq: uniqueIndex("billing_discount_reservations_session_uq")
      .on(t.checkoutSessionId)
      .where(sql`"checkout_session_id" IS NOT NULL`),
  }),
);

/**
 * Price campaign console lifecycle (drizzle/0374, round-2 S2).
 *
 * NOT a second pricing model: the priced object is the DISCOUNT
 * `billing_coupons` row (same `code`) that the household quote, both
 * checkouts and the RT-01 reservation lifecycle evaluate. This row adds
 * what the console needs over it — lifecycle (draft | published | revoked,
 * mirrored onto `billing_coupons.active`), optimistic-concurrency
 * `version`, plan/channel eligibility (enforced by checkout and the quote
 * for codes that have a campaign row), the operator's wall-clock window
 * and timezone (the UTC instants live on the coupon row), and the
 * payment-provider sync outcome.
 */
export const billingPriceCampaigns = pgTable(
  "billing_price_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 64 })
      .notNull()
      .references(() => billingCoupons.code, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    lifecycle: varchar("lifecycle", { length: 16 }).notNull().default("draft"),
    name: varchar("name", { length: 200 }).notNull(),
    templateKey: varchar("template_key", { length: 64 }),
    offerKind: varchar("offer_kind", { length: 16 }).notNull().default("percent_off"),
    durationKind: varchar("duration_kind", { length: 16 }).notNull().default("once"),
    planIds: text("plan_ids").array().notNull(),
    channels: text("channels").array().notNull(),
    windowTimezone: varchar("window_timezone", { length: 64 }).notNull(),
    windowStartsLocal: varchar("window_starts_local", { length: 19 }).notNull(),
    windowEndsLocal: varchar("window_ends_local", { length: 19 }).notNull(),
    provider: varchar("provider", { length: 16 }).notNull().default("stripe"),
    providerSyncState: varchar("provider_sync_state", { length: 16 }).notNull().default("pending"),
    providerObjectId: varchar("provider_object_id", { length: 255 }),
    providerSyncError: text("provider_sync_error"),
    providerSyncAttemptedAt: timestamp("provider_sync_attempted_at", { withTimezone: true }),
    providerSyncedAt: timestamp("provider_synced_at", { withTimezone: true }),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    publishedBy: varchar("published_by", { length: 128 }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    revokedBy: varchar("revoked_by", { length: 128 }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeReason: text("revoke_reason"),
  },
  (t) => ({
    codeUq: uniqueIndex("billing_price_campaigns_code_uq").on(t.code),
    listIdx: index("billing_price_campaigns_list_idx").on(t.createdAt, t.id),
  }),
);

/**
 * Durable, multi-replica-safe token bucket for the coupon-redeem endpoint
 * (Sprint 4 hardening). Replaces the process-local `Map` so brute-force
 * protection actually holds across replicas. One row per `(scope, subject)`
 * window; the redeem limiter resets the row when the window expires.
 */
export const billingRateLimits = pgTable(
  "billing_rate_limits",
  {
    scope: varchar("scope", { length: 64 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    pk: uniqueIndex("billing_rate_limits_pk").on(t.scope, t.subject),
  }),
);
