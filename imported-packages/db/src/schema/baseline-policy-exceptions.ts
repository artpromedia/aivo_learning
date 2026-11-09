import { pgTable, uuid, varchar, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { baselinePolicyTemplates } from "./baseline-policy-templates.js";
import { baselineRequirements } from "./baseline-readiness.js";

/** Lifecycle of a policy-exception request. */
export const BASELINE_POLICY_EXCEPTION_STATUSES = ["pending", "approved", "denied", "revoked"] as const;
export type BaselinePolicyExceptionStatus = (typeof BASELINE_POLICY_EXCEPTION_STATUSES)[number];

/**
 * Policy-exception requests against org-mandated baseline requirements
 * (doc 03 §step-up: "Policy exception approve — district admin, reason
 * required, ticket = exception id").
 *
 * A locked requirement row (`waiver_allowed = false`, source district/
 * programme) can never be waived through the normal waiver lever — the
 * exception path is the org owner's decision instead. A row here is that
 * decision's durable record: requested by school-side staff with a reason,
 * decided by a district admin under step-up, and — when approved — applied
 * as an audited waiver on the underlying requirement row (the waiver columns
 * carry the exception id, so enforcement and record stay linked).
 *
 * One PENDING request per requirement at a time (partial unique index);
 * history rows (approved/denied/revoked) are kept forever.
 */
export const baselinePolicyExceptions = pgTable(
  "baseline_policy_exceptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** The locked requirement row the exception is asked against. */
    requirementId: uuid("requirement_id")
      .references(() => baselineRequirements.id)
      .notNull(),
    /** Denormalized from the requirement for tenant-scoped listing. */
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** Stamping template lineage when the requirement set recorded one. */
    templateId: uuid("template_id").references(() => baselinePolicyTemplates.id),
    reason: varchar("reason", { length: 500 }).notNull(),
    /** BASELINE_POLICY_EXCEPTION_STATUSES member. */
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    requestedBy: uuid("requested_by").notNull(),
    requestedRole: varchar("requested_role", { length: 40 }).notNull(),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionReason: varchar("decision_reason", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("baseline_policy_exceptions_pending_uq")
      .on(t.requirementId)
      .where(sql`status = 'pending'`),
    index("baseline_policy_exceptions_tenant_idx").on(t.tenantId, t.status),
    index("baseline_policy_exceptions_learner_idx").on(t.learnerId),
  ],
);
