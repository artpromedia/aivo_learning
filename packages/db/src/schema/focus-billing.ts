import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  boolean,
  integer,
  bigserial,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";

/**
 * AIVO Focus add-on billing tables (drizzle/0193_focus_addon_subscriptions.sql).
 *
 * Add-ons are per-learner subscriptions layered ON TOP of a base plan; they
 * are NOT plans and never touch `subscriptions` / `learner_plan_assignments`.
 * Cancelling a Focus add-on never cancels Pro/Premium and vice versa — the
 * two domains share no rows.
 *
 * Two concerns, mirroring the existing billing design:
 *
 *   1. `focus_addon_subscriptions` — the ONE canonical per-learner add-on
 *      subscription row all three purchase rails (Stripe / Apple / Google)
 *      converge onto. Provider identities are stored EXACTLY like the
 *      `subscriptions` table stores them (raw values with a plain UNIQUE
 *      index each — NULLs don't participate), which doubles as the global
 *      replay guard per rail:
 *        - `stripe_subscription_id`         (Stripe rail)
 *        - `apple_original_transaction_id`  (Apple rail, stable across renewals)
 *        - `google_purchase_token`          (Play rail, stable across renewals)
 *      The partial-unique `focus_addon_subs_live_unique` enforces the core
 *      invariant: at most ONE live paid row per (tenant, learner, add_on)
 *      across ALL rails — a second-origin purchase attempt 409s with
 *      "managed on <origin>" instead of double-charging.
 *
 *      Aivo Pad inclusion (`device_included`) and enterprise-contract
 *      inclusion are NEVER rows here: the Pad grant is device-scoped and
 *      resolved by the device domain; the contract grant lives on
 *      `enterprise_contract_entitlements` (entitlement_type='addon').
 *
 *   2. `focus_addon_events` — an append-only lifecycle event log
 *      (focus.addon.activated / deactivated / lifecycle_changed). billing-svc
 *      does not publish onto the web BFF's in-process event spine, so this
 *      table + the internal poll API
 *      (GET /api/internal/focus-addons/events?afterSeq=) IS the publication
 *      seam the web projector consumes; `seq` is the monotone cursor.
 *
 * Statuses come from @aivo/focus-contract `AddOnSubscriptionStatus`:
 *   pending | active | grace | billing_retry | on_hold | paused |
 *   canceled | expired | revoked | refunded
 * Grace/billing_retry KEEP the entitlement granted (never punish the learner
 * for a billing hiccup); pending NEVER grants; `cancel_at_period_end` is a
 * flag, not a status.
 */
export const focusAddonSubscriptions = pgTable(
  "focus_addon_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** Account owner (parent) who purchased the add-on. */
    accountOwnerId: uuid("account_owner_id").references(() => users.id),
    /** Canonical AddOnId from @aivo/billing-entitlements ("focus"). */
    addOnId: varchar("add_on_id", { length: 20 }).notNull(),
    /** Purchase rail that owns this row: 'stripe' | 'apple' | 'google'. */
    provider: varchar("provider", { length: 16 }).notNull(),
    /** AddOnSubscriptionStatus (@aivo/focus-contract). */
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    /** Stripe customer id (Stripe rail only; billing-portal hand-off). */
    externalCustomerId: varchar("external_customer_id", { length: 255 }),
    /** Stripe subscription id — replay-unique on the Stripe rail. */
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 255 }),
    /** Apple originalTransactionId — replay-unique on the Apple rail. */
    appleOriginalTransactionId: varchar("apple_original_transaction_id", { length: 64 }),
    /** Play purchase token — replay-unique on the Google rail. */
    googlePurchaseToken: varchar("google_purchase_token", { length: 255 }),
    /** Store/Stripe product or price identity actually billed. */
    productId: varchar("product_id", { length: 255 }),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    /** Cancel scheduled for period end — a flag, never a status. */
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    /** End of the store grace window while status = 'grace'. */
    graceExpiresAt: timestamp("grace_expires_at", { withTimezone: true }),
    /**
     * True while a store purchase is unsettled (Play PENDING). A pending
     * row holds the live slot (no double purchase) but NEVER grants — and
     * never enables enforcement claims.
     */
    pendingPurchase: boolean("pending_purchase").notNull().default(false),
    /**
     * Play linkedPurchaseToken / Apple linked transaction this purchase
     * replaced (resignup/plan-change chains) — audit continuity only.
     */
    linkedReplacementTransactionId: varchar("linked_replacement_transaction_id", { length: 255 }),
    /** ADDON_CATALOG_VERSION the purchase was made under. */
    catalogVersion: varchar("catalog_version", { length: 40 }).notNull(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /**
     * Google server-side acknowledgement progress (Google rail only; the
     * plan rail keeps its own on google_play_transactions):
     * pending | acknowledged | not_required | exhausted. NULL on non-Google
     * rows. The billing.google-ack-retry job also scans THESE rows.
     */
    ackState: varchar("ack_state", { length: 16 }),
    ackAttempts: integer("ack_attempts").notNull().default(0),
    lastAckAttemptAt: timestamp("last_ack_attempt_at", { withTimezone: true }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    /** Out-of-order guards, one per rail (same semantics as `subscriptions`). */
    lastStripeEventAt: timestamp("last_stripe_event_at", { withTimezone: true }),
    lastAppleSignedDate: timestamp("last_apple_signed_date", { withTimezone: true }),
    lastGoogleEventTime: timestamp("last_google_event_time", { withTimezone: true }),
    metadata: jsonb("metadata").default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("focus_addon_subs_tenant_idx").on(t.tenantId),
    index("focus_addon_subs_learner_idx").on(t.learnerId),
    index("focus_addon_subs_ack_state_idx").on(t.ackState),
    // THE cross-rail invariant: at most one LIVE add-on subscription per
    // (tenant, learner, add-on). Terminal rows (canceled/expired/revoked/
    // refunded) are kept for audit and don't hold the slot.
    uniqueIndex("focus_addon_subs_live_unique")
      .on(t.tenantId, t.learnerId, t.addOnId)
      .where(
        sql`${t.status} in ('pending','active','grace','billing_retry','on_hold','paused')`,
      ),
    // Per-rail replay protection — one row per provider identity, forever.
    uniqueIndex("focus_addon_subs_stripe_sub_unique").on(t.stripeSubscriptionId),
    uniqueIndex("focus_addon_subs_apple_orig_txn_unique").on(t.appleOriginalTransactionId),
    uniqueIndex("focus_addon_subs_google_token_unique").on(t.googlePurchaseToken),
  ],
);

/**
 * Append-only Focus add-on lifecycle log — the billing-svc → web BFF
 * publication seam (see the table doc above). One row per REAL state
 * change; webhook redelivery is deduped upstream (stripe_webhook_events /
 * apple_notification_events / google_play_notification_events) and
 * out-of-order rail events never append.
 */
export const focusAddonEvents = pgTable(
  "focus_addon_events",
  {
    /** Monotone cursor for the internal poll API. */
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    subscriptionId: uuid("subscription_id").references(() => focusAddonSubscriptions.id),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    addOnId: varchar("add_on_id", { length: 20 }).notNull(),
    /** focus.addon.activated | focus.addon.deactivated | focus.addon.lifecycle_changed */
    eventType: varchar("event_type", { length: 48 }).notNull(),
    provider: varchar("provider", { length: 16 }),
    status: varchar("status", { length: 24 }).notNull(),
    /** Whether the entitlement is GRANTED after this change. */
    granted: boolean("granted").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    payload: jsonb("payload").default({}),
  },
  (t) => [
    index("focus_addon_events_tenant_idx").on(t.tenantId),
    index("focus_addon_events_learner_idx").on(t.learnerId),
  ],
);
