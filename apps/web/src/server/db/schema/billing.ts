/**
 * Payments (S6 — making the international checkout real). The S6 surface advertises Stripe (US) /
 * Razorpay (IN) / M-Pesa (KE); previously checkout returned a display-only "initiated" with no
 * persistence. These tables back a real intent → attempt → webhook → dunning lifecycle. Ported from
 * aivolearning's billing-svc (PaymentGateway interface + dunning machine). The live gateway call is
 * env-gated behind a sandbox seam (no creds → deterministic sandbox); the lifecycle is real.
 */
import { pgTable, text, integer, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: pk(),
    tenantId: tenantCol(),
    actorId: text("actor_id").notNull().default(""),
    country: text("country").notNull().default("us"),
    gateway: text("gateway").notNull(), // stripe | razorpay | mpesa
    plan: text("plan").notNull().default("family"),
    amountCents: integer("amount_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    status: text("status").notNull().default("created"), // created | pending | succeeded | failed | canceled
    gatewayRef: text("gateway_ref").notNull().default(""),
    idempotencyKey: text("idempotency_key").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payment_intent_idx").on(t.tenantId, t.status)],
);

export const paymentAttempts = pgTable(
  "payment_attempts",
  {
    id: pk(),
    tenantId: tenantCol(),
    intentId: text("intent_id").notNull(),
    attempt: integer("attempt").notNull().default(1),
    status: text("status").notNull().default("pending"), // pending | succeeded | failed | suspended
    detail: text("detail").notNull().default(""),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_attempt_idx").on(t.tenantId, t.intentId)],
);

/**
 * Per-learner base-plan entitlements (self-contained topology). This is the durable
 * record the `billing.plan.activated` / `billing.plan.deactivated` chain maintains:
 * when the BFF checkout fallback's Stripe payment settles, the "learner-plan-provisioner"
 * consumer (services/billing/learnerPlans.ts) upserts the learner's plan here — the
 * web-local counterpart of billing-svc's learner_plan_assignments. One row per
 * (tenant, learner); the unique index makes activation an idempotent upsert, so a
 * webhook retry / event redelivery never double-activates.
 */
export const learnerPlanAssignments = pgTable(
  "learner_plan_assignments",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** Canonical consumer plan id: free | pro | premium | enterprise. */
    planId: text("plan_id").notNull(),
    // active | canceled
    status: text("status").notNull().default("active"),
    /** The payment_intent that granted (or revoked) this plan — correlation back to payments. */
    subscriptionId: text("subscription_id").notNull().default(""),
    /** Gateway reference (Stripe Checkout Session id for the BFF fallback). */
    gatewayRef: text("gateway_ref").notNull().default(""),
    /** Pro additional-subject selections (billing subject ids, e.g. "science"). */
    selectedSubjects: text("selected_subjects").array().notNull().default([]),
    source: text("source").notNull().default(""),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("learner_plan_assignment_idx").on(t.tenantId, t.learnerId)],
);

export type PaymentIntentRow = typeof paymentIntents.$inferSelect;
export type PaymentAttemptRow = typeof paymentAttempts.$inferSelect;
export type LearnerPlanAssignmentRow = typeof learnerPlanAssignments.$inferSelect;
