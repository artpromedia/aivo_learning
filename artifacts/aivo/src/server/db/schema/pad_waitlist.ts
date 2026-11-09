/**
 * AIVO Pad waitlist + reservation deposits (design_handoff_aivo_pad).
 *
 * Two public-marketing tables, scoped to the public content tenant (the same
 * scoping the marketing blog uses — see services/blog/service.ts): the waitlist
 * is populated by the anonymous `POST /api/waitlist` intake, and reservations
 * are created when a sign-up places a refundable deposit (≥ $75) through the
 * country-aware gateway adapters (Stripe / Razorpay / M-Pesa). A reservation's
 * `status` flips created → held on webhook/charge confirmation and held →
 * refunded via the refund endpoint; those states drive the parent-billing
 * "AIVO Pad deposits" panel and the platform-admin waitlist page.
 *
 * PII posture: names/emails live only in these rows (never in analytics or
 * URLs); admin/billing surfaces render masked emails.
 */
import { pgTable, text, integer, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const padWaitlistSignups = pgTable(
  "pad_waitlist_signups",
  {
    id: pk(),
    tenantId: tenantCol(),
    productId: text("product_id").notNull().default("aivo-pad"),
    firstName: text("first_name").notNull().default(""),
    lastName: text("last_name").notNull().default(""),
    email: text("email").notNull(),
    /** lower(trim(email)) — the dedupe key behind the 409 duplicate response. */
    emailNorm: text("email_norm").notNull(),
    country: text("country").notNull().default(""),
    // parent | educator | school-admin | therapist | organization | other
    relationship: text("relationship").notNull().default(""),
    organization: text("organization").notNull().default(""),
    preferredColor: text("preferred_color").notNull().default(""),
    estimatedQuantity: text("estimated_quantity").notNull().default(""),
    intendedUse: text("intended_use").notNull().default(""),
    comments: text("comments").notNull().default(""),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    marketingSource: text("marketing_source").notNull().default(""),
    plan: text("plan").notNull().default("free"), // free | deposit
    /** Attribution: { pageUrl, referrer, utmSource, utmMedium, utmCampaign, utmContent, utmTerm }. */
    source: jsonb("source").notNull().default({}),
    locale: text("locale").notNull().default("en-US"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("pad_waitlist_email_uq").on(t.tenantId, t.productId, t.emailNorm),
    index("pad_waitlist_created_idx").on(t.tenantId, t.createdAt),
  ],
);

export const padReservations = pgTable(
  "pad_reservations",
  {
    id: pk(),
    tenantId: tenantCol(),
    /** Human-facing receipt id ("RSV-…") shown on the thank-you page and in billing. */
    code: text("code").notNull(),
    /** The waitlist row this deposit belongs to. */
    signupId: text("signup_id").notNull().default(""),
    email: text("email").notNull(),
    emailNorm: text("email_norm").notNull(),
    color: text("color").notNull().default(""),
    colorName: text("color_name").notNull().default(""),
    /** Refundable deposit in minor units (cents); ≥ minDeposit × 100. */
    amountCents: integer("amount_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    gateway: text("gateway").notNull().default("stripe"), // stripe | razorpay | mpesa
    country: text("country").notNull().default(""),
    /** Correlation to payment_intents (the S6 gateway lifecycle rows). */
    paymentIntentId: text("payment_intent_id").notNull().default(""),
    /** The PSP's charge/order reference — the key webhooks reconcile on. */
    gatewayRef: text("gateway_ref").notNull().default(""),
    // created | held | canceled | refund_pending | refunded (refunded only on provider confirmation)
    status: text("status").notNull().default("created"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("pad_reservation_code_uq").on(t.code),
    index("pad_reservation_status_idx").on(t.tenantId, t.status),
    index("pad_reservation_email_idx").on(t.tenantId, t.emailNorm),
  ],
);

export type PadWaitlistSignupRow = typeof padWaitlistSignups.$inferSelect;
export type PadReservationRow = typeof padReservations.$inferSelect;

/**
 * B05 — the ONE refund operation per reservation (unique reservation_id).
 * Persisted before the PSP call; parent and operator entrypoints share it, so
 * concurrent requests resolve to the same refund identity and provider
 * idempotency key. Only a provider-confirmed result sets the reservation to
 * `refunded`. See services/marketing/pad-deposit-refunds.ts.
 */
export const padDepositRefunds = pgTable(
  "pad_deposit_refunds",
  {
    id: pk(),
    tenantId: tenantCol(),
    reservationId: text("reservation_id").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    gateway: text("gateway").notNull(),
    /** The deposit's PSP payment reference (PaymentIntent id for Stripe). */
    paymentRef: text("payment_ref").notNull(),
    // requested | pending | succeeded | failed | reconciling | unverified
    status: text("status").notNull().default("requested"),
    attemptCount: integer("attempt_count").notNull().default(0),
    /** Provider idempotency key of the current attempt. */
    idempotencyKey: text("idempotency_key").notNull().default(""),
    providerRefundId: text("provider_refund_id").notNull().default(""),
    failureReason: text("failure_reason").notNull().default(""),
    sandbox: boolean("sandbox").notNull().default(false),
    requestedVia: text("requested_via").notNull().default(""), // parent | operator | legacy
    requestedByActorId: text("requested_by_actor_id").notNull().default(""),
    requestedByRole: text("requested_by_role").notNull().default(""),
    reason: text("reason").notNull().default(""),
    version: integer("version").notNull().default(1),
    reconcileLeaseUntil: timestamp("reconcile_lease_until", { withTimezone: true }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("pad_deposit_refund_reservation_uq").on(t.reservationId),
    index("pad_deposit_refund_status_idx").on(t.tenantId, t.status, t.updatedAt),
  ],
);

/** Every provider call (request or reconcile) against a refund operation. */
export const padDepositRefundAttempts = pgTable(
  "pad_deposit_refund_attempts",
  {
    id: pk(),
    refundId: text("refund_id").notNull(),
    attemptNo: integer("attempt_no").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    kind: text("kind").notNull().default("request"), // request | reconcile
    actorId: text("actor_id").notNull().default(""),
    actorRole: text("actor_role").notNull().default(""),
    // sent | succeeded | pending | failed | unknown | not_found | unsupported
    outcome: text("outcome").notNull().default("sent"),
    providerRefundId: text("provider_refund_id").notNull().default(""),
    failureReason: text("failure_reason").notNull().default(""),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("pad_deposit_refund_attempt_refund_idx").on(t.refundId, t.startedAt)],
);

export type PadDepositRefundRow = typeof padDepositRefunds.$inferSelect;
export type PadDepositRefundAttemptRow = typeof padDepositRefundAttempts.$inferSelect;
