/**
 * Tutor add-on entitlements — the durable record backing the tutor.addon.activated /
 * tutor.addon.deactivated PRD chain (services/billing/tutorAddons.ts).
 *
 * When a learner's family buys (or cancels) an add-on tutor subscription, the billing webhook seam
 * (services/billing/checkout.ts) announces it on the spine; the durable "tutor-addon-provisioner"
 * consumer PROVISIONS (upsert status='active') or DEPROVISIONS (status='deactivated', stamping a
 * grace period) this row. One row per (tenant, learner, tutor SKU): the unique index makes the
 * provision an idempotent upsert, so a redelivered event never creates a duplicate entitlement.
 * Tenant-scoped — a district admin only ever sees their own learners' tutor entitlements.
 */
import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const tutorAddonEntitlements = pgTable(
  "tutor_addon_entitlements",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** The add-on tutor SKU (the entitlement key, e.g. "tutor.math.algebra"). */
    tutorSku: text("tutor_sku").notNull(),
    tutorName: text("tutor_name").notNull().default(""),
    /** The billing subscription that granted this entitlement (correlation back to payments). */
    subscriptionId: text("subscription_id").notNull().default(""),
    tier: text("tier").notNull().default("standard"),
    // active | deactivated
    status: text("status").notNull().default("active"),
    /** When the (de)activation takes effect (from the lifecycle payload). */
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    /** On deactivation: when post-cancellation access ends. Null while active. */
    gracePeriodEndsAt: timestamp("grace_period_ends_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("tutor_addon_entitlement_idx").on(t.tenantId, t.learnerId, t.tutorSku),
  ],
);

export type TutorAddonEntitlement = typeof tutorAddonEntitlements.$inferSelect;
