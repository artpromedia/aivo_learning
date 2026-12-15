import { pgTable, uuid, varchar, text, timestamp, index } from "drizzle-orm/pg-core";

/**
 * Support ticket queue. Owned by admin-svc, surfaced in the platform-admin case
 * console. Replaces the in-memory store the legacy web-v2 admin used.
 *
 * Canonical enums (DB ↔ API ↔ UI all agree):
 *   `status`   ∈ open | in_progress | escalated | resolved | closed
 *   `priority` ∈ low | normal | high | urgent
 */
export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Reporting tenant; NULL for platform-level tickets. */
    tenantId: uuid("tenant_id"),
    /** Reporting user. */
    userId: uuid("user_id"),
    subject: varchar("subject", { length: 256 }).notNull(),
    body: text("body").notNull().default(""),
    status: varchar("status", { length: 16 }).notNull().default("open"),
    priority: varchar("priority", { length: 16 }).notNull().default("normal"),
    /** Resolution note captured when the case is resolved/closed. */
    resolution: text("resolution"),
    /** Admin/support agent the ticket is assigned to. */
    assigneeId: uuid("assignee_id"),
    /** Structured requester contact and intake provenance (D18 Proposal 1). */
    requesterEmail: text("requester_email"),
    requesterName: text("requester_name"),
    requesterRole: text("requester_role"),
    sourceChannel: text("source_channel").notNull().default("console"),
    sourceRequestId: text("source_request_id"),
    topic: text("topic"),
    /** Human-readable sequential case number (SUP-000001) + SLA first response (D18 Proposal 3). */
    caseNumber: text("case_number"),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_support_tickets_status").on(table.status),
    index("idx_support_tickets_tenant").on(table.tenantId),
    index("idx_support_tickets_priority").on(table.priority),
  ],
);

/**
 * Threaded comments / lifecycle history for a support ticket. `kind`
 * distinguishes a human `comment` from a system `event` (status change,
 * assignment, resolution) so the console can render a unified timeline.
 */
export const supportTicketComments = pgTable(
  "support_ticket_comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id").notNull(),
    authorId: uuid("author_id"),
    authorEmail: varchar("author_email", { length: 256 }).notNull().default(""),
    authorRole: varchar("author_role", { length: 48 }).notNull().default(""),
    body: text("body").notNull(),
    kind: varchar("kind", { length: 24 }).notNull().default("comment"),
    /** 'internal' | 'customer' (D18 Proposal 2). */
    visibility: text("visibility").notNull().default("internal"),
    /** Outbound email delivery status for customer replies ('queued' | 'sent' | 'failed'). */
    deliveryStatus: text("delivery_status"),
    commsOutboxId: uuid("comms_outbox_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("idx_support_ticket_comments_ticket").on(table.ticketId, table.createdAt)],
);

/**
 * Structured cross-team hand-offs linked to a support case (D18 Proposal 2).
 * targetTeam ∈ finance | security | devops | content | engineering
 * status     ∈ open | acknowledged | resolved | declined
 */
export const supportCaseHandoffs = pgTable(
  "support_case_handoffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id").notNull(),
    targetTeam: text("target_team").notNull(),
    reason: text("reason").notNull(),
    linkedRecordType: text("linked_record_type"),
    linkedRecordId: text("linked_record_id"),
    status: text("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_support_case_handoffs_ticket").on(table.ticketId, table.createdAt),
    index("idx_support_case_handoffs_team_status").on(table.targetTeam, table.status, table.createdAt),
  ],
);

/**
 * D18 Gate B Proposal 12 — Case-bound Support View consent requests (CS-7, CS-8, CS-9).
 * Explicit time-boxed (<= 30 min) customer consent required before Support View starts.
 */
export const supportConsentRequests = pgTable(
  "support_consent_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    caseId: uuid("case_id").notNull(),
    tenantId: uuid("tenant_id"),
    subjectUserId: uuid("subject_user_id").notNull(),
    requestedBy: uuid("requested_by").notNull(),
    requestedByRole: text("requested_by_role").notNull(),
    reason: text("reason").notNull(),
    scopeSummary: text("scope_summary").notNull().default("read_only_support_view"),
    status: text("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: uuid("decided_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_support_consent_requests_case").on(table.caseId, table.createdAt),
    index("idx_support_consent_requests_subject").on(
      table.subjectUserId,
      table.status,
      table.expiresAt,
    ),
  ],
);
