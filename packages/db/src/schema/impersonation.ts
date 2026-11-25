/**
 * Impersonation sessions (Sprint 9 — Secure "View As").
 *
 * One row per impersonation grant. The acting admin (`actorId`) views as the
 * `subjectId` user for a bounded window (`startedAt` → `endsAt`), optionally
 * with writes enabled. Rows are immutable except `endedAt`, which is stamped
 * when the session is stopped or expires. The signed JWT carries `imp_sid`
 * referencing `id` so every downstream audit event can be joined back here.
 */
import { pgTable, uuid, varchar, timestamp, boolean, text, index, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const impersonationSessions = pgTable(
  "impersonation_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id")
      .references(() => users.id)
      .notNull(),
    subjectId: uuid("subject_id")
      .references(() => users.id)
      .notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    endsAt: timestamp("ends_at").notNull(),
    endedAt: timestamp("ended_at"),
    reason: text("reason").notNull(),
    allowWrites: boolean("allow_writes").notNull().default(false),
    /** Documented legal/operational basis: SUBJECT_CONSENT, GUARDIAN_CONSENT, … */
    consentBasis: varchar("consent_basis", { length: 40 }),
    ip: varchar("ip", { length: 45 }),
    ua: text("ua"),
    justificationTicketId: varchar("justification_ticket_id", { length: 128 }),
  },
  (table) => [
    index("idx_impersonation_actor").on(table.actorId, table.startedAt),
    index("idx_impersonation_subject").on(table.subjectId),
    index("idx_impersonation_active").on(table.endedAt),
  ],
);

export type ImpersonationSessionRow = typeof impersonationSessions.$inferSelect;
export type NewImpersonationSessionRow = typeof impersonationSessions.$inferInsert;

/**
 * Support view session: pre-session consent requests (0452). The assigned
 * support agent of an open workforce support case asks the subject (or the
 * current guardian of a minor learner) for consent before a view session.
 * A request grants nothing: a granted decision writes an ordinary
 * SUPPORT_IMPERSONATION consent_records row (`consentId`) that the session
 * start requires. Status (pending / granted / declined / expired / revoked)
 * is derived on read in identity-svc (lib/support-consent-requests.ts).
 */
export const supportViewConsentRequests = pgTable(
  "support_view_consent_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    caseId: uuid("case_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    subjectUserId: uuid("subject_user_id").notNull(),
    consenterUserId: uuid("consenter_user_id").notNull(),
    /** subject | guardian */
    consenterRelationship: text("consenter_relationship").notNull(),
    requestedByStaffId: uuid("requested_by_staff_id").notNull(),
    requestedAssignmentId: uuid("requested_assignment_id").notNull(),
    reasonCode: varchar("reason_code", { length: 120 }).notNull(),
    /** The consent window a grant opens (60..86400 seconds). */
    durationSeconds: integer("duration_seconds").notNull(),
    /** An unanswered request lapses here. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** granted | declined; null while undecided. */
    decision: text("decision"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedByUserId: uuid("decided_by_user_id"),
    consentId: uuid("consent_id"),
    idempotencyDigest: varchar("idempotency_digest", { length: 64 }).notNull(),
    requestDigest: varchar("request_digest", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_support_view_consent_requests_idempotency").on(table.requestedByStaffId, table.idempotencyDigest),
    uniqueIndex("uq_support_view_consent_requests_consent").on(table.consentId).where(sql`${table.consentId} IS NOT NULL`),
    index("idx_support_view_consent_requests_case").on(table.caseId, table.createdAt),
    index("idx_support_view_consent_requests_consenter").on(table.consenterUserId, table.createdAt),
  ],
);
