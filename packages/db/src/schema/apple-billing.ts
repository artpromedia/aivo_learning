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
 * Apple In-App Purchase (StoreKit) billing tables — the App Store analog of
 * the Stripe machinery in billing.ts (drizzle/0155_apple_iap.sql).
 *
 * Two concerns, mirroring the Stripe design:
 *
 *   1. `apple_transactions` — an IMMUTABLE ledger of every server-verified
 *      signed transaction (JWS) we have accepted, whether it arrived from the
 *      mobile client (`POST /api/billing/apple/verify`, restore) or from an
 *      App Store Server Notification V2. Rows are insert-once and never
 *      updated (like `seat_allocations`); the (originalTransactionId,
 *      transactionId) pair is the identity, so a replayed JWS conflicts and
 *      returns the recorded outcome instead of re-applying the entitlement.
 *
 *   2. `apple_notification_events` — replay protection for App Store Server
 *      Notifications V2, keyed by Apple's `notificationUUID`. Direct analog
 *      of `stripe_webhook_events`: insert-onConflictDoNothing is the dedup
 *      signal, and `processedAt`/`error` stamping lets reconciliation find
 *      stuck notifications.
 *
 * The canonical subscription/entitlement state does NOT live here — the
 * Apple paths converge onto the SAME `subscriptions` +
 * `learner_plan_assignments` rows the Stripe webhooks maintain (see the
 * `provider` / `apple_original_transaction_id` / `last_apple_signed_date`
 * columns on `subscriptions`), so web/Android/Stripe/App Store read one
 * truth.
 */
export const appleTransactions = pgTable(
  "apple_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Account owner (parent) the purchase was verified for. */
    userId: uuid("user_id"),
    /** Learner the plan applies to (per-learner plan model); null when the
     *  transaction arrived via notification and no purchase-time learner is
     *  known yet. */
    learnerId: uuid("learner_id"),
    /** Apple's subscription identity — stable across renewals. */
    originalTransactionId: varchar("original_transaction_id", { length: 64 }).notNull(),
    /** This specific transaction (initial buy, renewal, ...). */
    transactionId: varchar("transaction_id", { length: 64 }).notNull(),
    /** App Store product identifier (e.g. aivo.pro.monthly). */
    productId: varchar("product_id", { length: 255 }).notNull(),
    /** Canonical AIVO plan the product maps to (pro | premium). */
    plan: varchar("plan", { length: 100 }).notNull(),
    /** Apple environment the JWS was signed for: Sandbox | Production. */
    environment: varchar("environment", { length: 16 }).notNull(),
    purchaseDate: timestamp("purchase_date"),
    expiresDate: timestamp("expires_date"),
    revocationDate: timestamp("revocation_date"),
    /** Apple's signing time for the JWS — the out-of-order guard input. */
    signedDate: timestamp("signed_date"),
    /** How the JWS reached us: verify | restore | notification. */
    source: varchar("source", { length: 24 }).default("verify").notNull(),
    /** Full decoded JWSTransactionDecodedPayload, verbatim (audit evidence). */
    rawPayload: jsonb("raw_payload").default({}).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // Identity of a ledger entry. A replayed signed transaction (client
    // retry, restore of an already-applied purchase, notification for a
    // transaction the verify path already recorded) conflicts here.
    uniqueIndex("apple_txn_original_txn_unique").on(
      table.originalTransactionId,
      table.transactionId,
    ),
    index("apple_txn_original_idx").on(table.originalTransactionId),
    index("apple_txn_tenant_idx").on(table.tenantId),
  ],
);

/**
 * App Store Server Notifications V2 idempotency/replay protection. Insert
 * the `notificationUUID` at the start of handling; a conflict means Apple
 * re-delivered the notification and we acknowledge without re-processing.
 */
export const appleNotificationEvents = pgTable(
  "apple_notification_events",
  {
    notificationUUID: varchar("notification_uuid", { length: 64 }).primaryKey(),
    notificationType: varchar("notification_type", { length: 64 }).notNull(),
    subtype: varchar("subtype", { length: 64 }),
    /** Apple's `signedDate` on the notification payload. */
    signedDate: timestamp("signed_date"),
    /**
     * R15: the Apple-signed JWS exactly as delivered. Stored so the replay
     * job can recover a row after Apple stops redelivering: replay
     * RE-VERIFIES this token through the same cert-chain verifier as the
     * live webhook before any application — table access alone cannot forge
     * an applied notification. Null on rows recorded before this column
     * existed (those stay unrecoverable-by-replay, owned by reconciliation).
     */
    signedPayload: text("signed_payload"),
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
  },
  (table) => [
    index("apple_notification_events_status_idx").on(table.status, table.nextAttemptAt),
  ],
);
