/**
 * Payments (S6 — making the international checkout real). The S6 surface advertises Stripe (US) /
 * Razorpay (IN) / M-Pesa (KE); previously checkout returned a display-only "initiated" with no
 * persistence. These tables back a real intent → attempt → webhook → dunning lifecycle. Ported from
 * aivolearning's billing-svc (PaymentGateway interface + dunning machine). The live gateway call is
 * env-gated behind a sandbox seam (no creds → deterministic sandbox); the lifecycle is real.
 */
import { pgTable, text, integer, timestamp, index } from "drizzle-orm/pg-core";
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

export type PaymentIntentRow = typeof paymentIntents.$inferSelect;
export type PaymentAttemptRow = typeof paymentAttempts.$inferSelect;
