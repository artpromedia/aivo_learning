/**
 * Safeguarding contacts and disclosure excerpts (DB-08, migration 0477; audit
 * SF2 and SF4; decision D14).
 *
 * `schoolSafeguardingContacts`: the adults a school admin names as the
 * school's designated reporter, counselor and school nurse. A contact is
 * revoked (`revokedAt`, `revokedBy`), not deleted; the migration refuses any
 * other edit and a named adult from another tenant.
 *
 * `safetyDisclosureExcerpts`: the child's words around a safety flag, for the
 * designated reporter or AIVO's safety moderator to read inside AIVO.
 * Notification bodies never carry them. The runtime roles may INSERT an
 * excerpt and SELECT every column EXCEPT `excerpt`: insert with
 * `.returning({ id: safetyDisclosureExcerpts.id })`, never a bare
 * `.returning()`, and read the text only with
 *
 *   SELECT public.aivo_read_safety_disclosure_excerpt(excerptId, readerUserId, readerRole)
 *
 * inside `withTenantContext` for the excerpt's tenant. The function logs the
 * read in `safetyDisclosureExcerptReads` before it returns the text, and for
 * `designated_reporter` requires a named, unrevoked designated reporter in
 * that tenant. Whether this reader may see this learner's excerpt is the
 * calling service's check.
 *
 * All three tables use FORCE ROW LEVEL SECURITY on `app.tenant_id` and the
 * privacy-erasure fence; CHECK constraints and triggers are in the migration.
 */
import { sql } from "drizzle-orm";
import { foreignKey, index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { schools } from "./schools.js";
import { learnerAdultAlerts } from "./learner-adult-alerts.js";

export const schoolSafeguardingContacts = pgTable(
  "school_safeguarding_contacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    schoolId: uuid("school_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** designated_reporter | counselor | school_nurse */
    role: varchar("role", { length: 32 }).notNull(),
    /** The admin who named this contact. No foreign key: the record outlives the account. */
    namedBy: uuid("named_by").notNull(),
    namedAt: timestamp("named_at", { withTimezone: true }).defaultNow().notNull(),
    revokedBy: uuid("revoked_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "school_safeguarding_contacts_school_fk",
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }).onDelete("cascade"),
    uniqueIndex("school_safeguarding_contacts_active_uidx")
      .on(t.schoolId, t.role, t.userId)
      .where(sql`${t.revokedAt} IS NULL`),
    index("school_safeguarding_contacts_school_idx").on(t.tenantId, t.schoolId, t.role),
    index("school_safeguarding_contacts_user_idx").on(t.tenantId, t.userId),
  ],
);

export const safetyDisclosureExcerpts = pgTable(
  "safety_disclosure_excerpts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The safety_concern alert this excerpt belongs to; same category. */
    alertId: uuid("alert_id").notNull(),
    /** suicide | self_harm | abuse_disclosure | distress */
    safetyCategory: varchar("safety_category", { length: 24 }).notNull(),
    /** The child's words, at most 2000 characters. Not readable by the runtime roles. */
    excerpt: text("excerpt").notNull(),
    /** Where it was said, e.g. speech_buddy, tutor_chat, homework_help. */
    sourceSurface: varchar("source_surface", { length: 40 }).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      name: "safety_disclosure_excerpts_alert_fk",
      columns: [t.alertId, t.tenantId, t.learnerId],
      foreignColumns: [learnerAdultAlerts.id, learnerAdultAlerts.tenantId, learnerAdultAlerts.learnerId],
    }).onDelete("cascade"),
    uniqueIndex("safety_disclosure_excerpts_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    index("safety_disclosure_excerpts_alert_idx").on(t.tenantId, t.alertId),
  ],
);

export const safetyDisclosureExcerptReads = pgTable(
  "safety_disclosure_excerpt_reads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    excerptId: uuid("excerpt_id").notNull(),
    /** No foreign key: who read a disclosure outlives the reader's account. */
    readerUserId: uuid("reader_user_id").notNull(),
    /** designated_reporter | safety_moderator */
    readerRole: varchar("reader_role", { length: 32 }).notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      name: "safety_disclosure_excerpt_reads_excerpt_fk",
      columns: [t.excerptId, t.tenantId, t.learnerId],
      foreignColumns: [safetyDisclosureExcerpts.id, safetyDisclosureExcerpts.tenantId, safetyDisclosureExcerpts.learnerId],
    }).onDelete("cascade"),
    index("safety_disclosure_excerpt_reads_excerpt_idx").on(t.tenantId, t.excerptId, t.readAt),
  ],
);

export type SchoolSafeguardingContactRow = typeof schoolSafeguardingContacts.$inferSelect;
export type SafetyDisclosureExcerptRow = typeof safetyDisclosureExcerpts.$inferSelect;
export type SafetyDisclosureExcerptReadRow = typeof safetyDisclosureExcerptReads.$inferSelect;
