/**
 * R19 (2026-09-17 recheck) — durable role-task REQUEST records.
 *
 * The role-task contract declared `observation_requested` and
 * `iep_input_requested` as no-producer kinds: nothing in the platform wrote
 * a request, so the caregiver/therapist feeds could never carry them. This
 * table is that producer — a durable record of one person asking another
 * for a specific contribution about a specific learner, with lifecycle
 * (REQUESTED → COMPLETED | WITHDRAWN | EXPIRED), idempotent creation and
 * withdrawal. The feed reads REQUESTED rows for the recipient; completion
 * by the recipient (or withdrawal by the requester) clears the card
 * authoritatively.
 *
 * `class_starting_soon` deliberately remains a declared gap: no
 * authoritative class-schedule source carries start times yet, and this
 * table must never be used to fabricate schedule facts.
 */
import { index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const roleTaskRequests = pgTable(
  "role_task_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** observation_requested | iep_input_requested */
    kind: varchar("kind", { length: 40 }).notNull(),
    requesterUserId: uuid("requester_user_id")
      .references(() => users.id)
      .notNull(),
    recipientUserId: uuid("recipient_user_id")
      .references(() => users.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** Short requester note shown on the card; plain text, presentation only. */
    note: text("note"),
    /** When the contribution is wanted by, when that is a fact. */
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** IANA zone the due time was expressed in (display fidelity). */
    timezone: varchar("timezone", { length: 64 }),
    /** REQUESTED | COMPLETED | WITHDRAWN | EXPIRED */
    status: varchar("status", { length: 16 }).default("REQUESTED").notNull(),
    /** Idempotency key: a retried create returns the existing request. */
    clientRequestId: varchar("client_request_id", { length: 64 }),
    /** B12: what completion actually delivered — `observation` (a
     *  caregiver_observations row) or `iep_goal` (an iep_goals row).
     *  Completion without a real linked contribution cannot succeed. */
    completionEvidenceKind: varchar("completion_evidence_kind", { length: 24 }),
    completionEvidenceId: uuid("completion_evidence_id"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("idx_role_task_requests_recipient").on(t.recipientUserId, t.status),
    index("idx_role_task_requests_learner").on(t.learnerId),
    uniqueIndex("role_task_requests_idem_uq")
      .on(t.requesterUserId, t.clientRequestId)
      .where(sql`client_request_id IS NOT NULL`),
  ],
);

export type RoleTaskRequest = typeof roleTaskRequests.$inferSelect;
