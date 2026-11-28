import {
  pgTable,
  integer,
  unique,
  uuid,
  varchar,
  timestamp,
  text,
  index,
  uniqueIndex,
  primaryKey,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants.js";
import { dsarRequests } from "./data-governance.js";

/** Durable, tenant-scoped intake for verified account owners and individual
 * learner profiles. The governance worker tracks grace, holds and owner receipts. */
export const accountDeletionRequests = pgTable(
  "account_deletion_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    /** Account owner (users row) whose account the request covers. */
    userId: uuid("user_id").notNull(),
    learnerId: uuid("learner_id"),
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }).defaultNow().notNull(),
    progressCode: text("progress_code"),
    billingReceipt: jsonb("billing_receipt"),
    receipt: text("receipt"),
    confirmationEmail: text("confirmation_email"),
    slaOverdueAlertedAt: timestamp("sla_overdue_alerted_at", { withTimezone: true }),
    slaAlertedAt: timestamp("sla_alerted_at", { withTimezone: true }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    /** pending | processing | completed | cancelled */
    status: varchar("status", { length: 16 }).default("pending").notNull(),
    /** Request coverage. "account" = whole account + owned learner profiles. */
    scope: varchar("scope", { length: 16 }).default("account").notNull(),
    /** Optional free-text reason supplied by the requester. */
    reason: text("reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    /** Operator (users row) who processed the request — null until processed. */
    processedBy: uuid("processed_by"),
    /**
     * Operator-facing context captured at request time — includes the
     * requester's learner enumeration so the erasure workflow covers the
     * full account, plus processing notes appended by operators.
     */
    notes: text("notes"),
  },
  (table) => [
    index("account_deletion_tenant_idx").on(table.tenantId),
    index("account_deletion_status_idx").on(table.status),
    uniqueIndex("account_deletion_open_account")
      .on(table.tenantId, table.userId)
      .where(sql`scope='account' AND status IN ('pending','processing','held')`),
    uniqueIndex("account_deletion_open_learner")
      .on(table.tenantId, table.learnerId)
      .where(sql`scope='learner' AND status IN ('pending','processing','held')`),
    index("account_deletion_sla_alert")
      .on(table.requestedAt)
      .where(sql`sla_alerted_at IS NULL AND status IN ('pending','processing','held')`),
    index("account_deletion_due")
      .on(table.nextCheckAt, table.requestedAt)
      .where(sql`status IN ('pending','processing','held')`),
  ],
);

export const familyDeletionSubjects = pgTable(
  "family_deletion_subjects",
  {
    requestId: uuid("request_id")
      .notNull()
      .references(() => accountDeletionRequests.id),
    subjectId: uuid("subject_id").notNull(),
    subjectType: text("subject_type").notNull(),
    districtId: text("district_id"),
    identityAuthorizedUntil: timestamp("identity_authorized_until", { withTimezone: true }),
    ownerReceipts: jsonb("owner_receipts").default([]).notNull(),
    dsarId: uuid("dsar_id")
      .unique()
      .references(() => dsarRequests.id),
    disposition: text("disposition").notNull().default("erase"),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.subjectId, t.subjectType] })],
);

export const familyDeletionObjects = pgTable(
  "family_deletion_objects",
  {
    dsarId: uuid("dsar_id")
      .notNull()
      .references(() => dsarRequests.id),
    queue: text("queue").notNull(),
    taskId: uuid("task_id").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.dsarId, table.queue, table.taskId] })],
);
export const familyIdentityErasureReceipts = pgTable("family_identity_erasure_receipts", {
  dsarId: uuid("dsar_id")
    .primaryKey()
    .references(() => dsarRequests.id),
  tenantId: uuid("tenant_id").notNull(),
  subjectId: uuid("subject_id").notNull(),
  counts: jsonb("counts").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const familyErasureOwnerProofs = pgTable(
  "family_erasure_owner_proofs",
  {
    dsarId: uuid("dsar_id")
      .notNull()
      .references(() => dsarRequests.id),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    owner: text("owner").notNull(),
    proof: jsonb("proof").notNull(),
    priorProofs: jsonb("prior_proofs").default([]).notNull(),
    recordedBy: uuid("recorded_by").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.dsarId, table.owner] })],
);

export const familyErasureOwnerTasks = pgTable("family_erasure_owner_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  dsarId: uuid("dsar_id").notNull().references(() => dsarRequests.id),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id),
  owner: text("owner").notNull(),
  providerRefs: jsonb("provider_refs").default([]).notNull(),
  status: text("status").default("queued").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  nextAttemptAt: timestamp("next_attempt_at", {withTimezone:true}).defaultNow().notNull(),
  dispatchedAt: timestamp("dispatched_at", {withTimezone:true}),
  dispatchedBy: uuid("dispatched_by"),
  caseDigest: text("case_digest"),
  confirmedResult: jsonb("confirmed_result"),
}, table=>[unique().on(table.dsarId,table.owner),index("family_erasure_owner_due").on(table.nextAttemptAt).where(sql`status IN ('queued','dispatching')`)]);
