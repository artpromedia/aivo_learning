import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Google Play Billing tables — the Play analog of apple-billing.ts
 * (drizzle/0191_google_play_billing.sql).
 *
 * Two concerns, mirroring the Apple/Stripe design:
 *
 *   1. `google_play_transactions` — a ledger of every purchase token this
 *      server has verified against the Play Developer API. Unlike Apple's
 *      per-transaction ledger, Play's `purchaseToken` is STABLE for the life
 *      of a subscription (renewals reuse it; only an upgrade/downgrade mints
 *      a new one, chained via `linkedPurchaseToken`), so the token itself is
 *      the row identity. The UNIQUE index on `purchase_token` is the global
 *      replay guard: one purchase can never attach to a second tenant /
 *      learner / user / environment, because verify refuses a token that is
 *      already bound to a different tenant (409 cross_tenant_replay).
 *
 *      The ledger also carries the server-side acknowledgement state
 *      (`ack_state`): Google revokes purchases not acknowledged within
 *      3 days, so the `billing.google-ack-retry` job re-attempts pending
 *      acknowledgements until they succeed or the cliff passes.
 *
 *   2. `google_play_notification_events` — replay protection for Real-Time
 *      Developer Notifications delivered via Pub/Sub push, keyed by the
 *      Pub/Sub `messageId`. Direct analog of `stripe_webhook_events` /
 *      `apple_notification_events`: insert-onConflictDoNothing is the dedup
 *      signal, `processedAt`/`error` stamping lets reconciliation find stuck
 *      notifications. The pushed payload is only a POINTER — every
 *      notification is re-verified against the Play API before any write.
 *
 * Canonical subscription/entitlement state does NOT live here — the Google
 * paths converge onto the SAME `subscriptions` + `learner_plan_assignments`
 * rows the Stripe webhooks maintain (see the `google_purchase_token`,
 * `last_google_event_time`, `lifecycle_status`, `lifecycle_context` and
 * `pending_purchase` columns on `subscriptions`).
 */
export const googlePlayTransactions = pgTable(
  "google_play_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Account owner (parent) the purchase was verified for. */
    userId: uuid("user_id"),
    /** Learner the plan applies to; null when attribution is unknown
     *  (RTDN-first arrival). Deliberately no FK (mirrors apple_transactions)
     *  so learner data-governance deletion is never blocked by billing. */
    learnerId: uuid("learner_id"),
    /** Play purchase token — stable subscription identity, globally unique. */
    purchaseToken: varchar("purchase_token", { length: 255 }).notNull(),
    /** Play order id of the latest verified order (GPA.xxxx-xxxx-...). */
    orderId: varchar("order_id", { length: 255 }),
    /** Play subscription product id (e.g. aivo.pro.monthly). */
    productId: varchar("product_id", { length: 255 }).notNull(),
    /** Base plan id inside the product (contract default: "monthly"). */
    basePlanId: varchar("base_plan_id", { length: 64 }),
    /** Previous token when this purchase replaced another (upgrade/downgrade). */
    linkedPurchaseToken: varchar("linked_purchase_token", { length: 255 }),
    /** Canonical AIVO plan the product maps to (pro | premium). */
    plan: varchar("plan", { length: 100 }).notNull(),
    /** How the token reached us: verify | restore | rtdn. */
    source: varchar("source", { length: 16 }).default("verify").notNull(),
    /** Play API resource kind (e.g. androidpublisher#subscriptionPurchaseV2). */
    kind: varchar("kind", { length: 64 }),
    /** subscriptionState at last verification (SUBSCRIPTION_STATE_*). */
    subscriptionState: varchar("subscription_state", { length: 64 }),
    /** Latest line-item expiryTime at last verification. */
    expiresAt: timestamp("expires_at"),
    /**
     * Server-side acknowledgement progress:
     *   pending      → Play reported ACKNOWLEDGEMENT_STATE_PENDING and our
     *                  acknowledge call has not succeeded yet (retry job).
     *   acknowledged → acknowledge succeeded (or Play already reported acked).
     *   not_required → nothing to acknowledge (pending purchase, RTDN-expired…).
     *   exhausted    → the 3-day cliff passed unacked (ops-alert raised).
     */
    ackState: varchar("ack_state", { length: 16 }).default("pending").notNull(),
    ackAttempts: integer("ack_attempts").default(0).notNull(),
    lastAckAttemptAt: timestamp("last_ack_attempt_at"),
    acknowledgedAt: timestamp("acknowledged_at"),
    /** Set when a later purchase replaced this token (linkedPurchaseToken). */
    supersededAt: timestamp("superseded_at"),
    supersededByPurchaseToken: varchar("superseded_by_purchase_token", { length: 255 }),
    /**
     * SANITIZED subscriptionsv2 payload (audit evidence). PII-bearing fields
     * (externalAccountIdentifiers, subscribeWithGoogleInfo) are stripped
     * before storage — see billing-svc lib/google.ts sanitizeGooglePurchase.
     */
    rawPayload: jsonb("raw_payload").default({}).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // THE global replay/cross-tenant guard: one Play purchase token, one row,
    // one tenant binding — forever.
    uniqueIndex("google_txn_purchase_token_unique").on(table.purchaseToken),
    index("google_txn_tenant_idx").on(table.tenantId),
    index("google_txn_ack_state_idx").on(table.ackState),
  ],
);

/**
 * RTDN (Pub/Sub push) idempotency/replay protection. Insert the Pub/Sub
 * `messageId` at the start of handling; a conflict means Pub/Sub re-delivered
 * the message and we acknowledge without re-processing.
 */
export const googlePlayNotificationEvents = pgTable("google_play_notification_events", {
  /** Pub/Sub message id — the dedupe target. */
  messageId: varchar("message_id", { length: 128 }).primaryKey(),
  /** DeveloperNotification type (numeric code as string, e.g. "2"/"13"/"voided"). */
  notificationType: varchar("notification_type", { length: 64 }),
  /** Play subscription product id the notification refers to. */
  subscriptionId: varchar("subscription_id", { length: 255 }),
  purchaseToken: varchar("purchase_token", { length: 255 }),
  /** DeveloperNotification version (e.g. "1.0"). */
  version: varchar("version", { length: 16 }),
  /** Pub/Sub publish time. */
  publishedAt: timestamp("published_at"),
  /** DeveloperNotification eventTimeMillis — the out-of-order guard input. */
  eventTime: timestamp("event_time"),
  receivedAt: timestamp("received_at").defaultNow().notNull(),
  processedAt: timestamp("processed_at"),
  error: text("error"),
  // GL-F04 inbox state — see the note on stripeWebhookEvents.
  /** received | processing | applied | retryable | dead_letter */
  status: varchar("status", { length: 16 }).default("received").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  leaseOwner: varchar("lease_owner", { length: 64 }),
  leaseExpiresAt: timestamp("lease_expires_at"),
  nextAttemptAt: timestamp("next_attempt_at"),
  lastError: text("last_error"),
});
