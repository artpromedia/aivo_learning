/**
 * Safeguarding contacts and disclosure excerpts (DB-08, migration 0477; audit
 * SF2 and SF4; decision D14).
 *
 * `schoolSafeguardingContacts`: the adults a school admin names as the
 * school's designated reporter, counselor, school nurse and records officer
 * (0498: the official responsible for the records' confidentiality, 34 CFR
 * 300.623, who instructs a school safety record's destruction). A contact is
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
import { date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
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

/**
 * One row per destroyed safety record (CC17, migration 0498). Written only by
 * `aivo_destroy_safety_alert` and `aivo_destroy_fenced_safety_alert` (0508);
 * the runtime roles may read it. It holds no
 * identifier of the child: no learner id, none of the child's words.
 */
export const safetyRecordDestructions = pgTable(
  "safety_record_destructions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** The destroyed alert's id; no foreign key, the alert is gone. */
    alertId: uuid("alert_id").notNull(),
    safetyCategory: varchar("safety_category", { length: 24 }),
    serviceContext: varchar("service_context", { length: 8 }),
    jurisdiction: varchar("jurisdiction", { length: 8 }),
    /** custodian_instruction | retention_rule */
    basis: varchar("basis", { length: 24 }).notNull(),
    retentionRuleIds: jsonb("retention_rule_ids").$type<string[]>().notNull().default([]),
    /** No foreign key: the record outlives the account. */
    instructedBy: uuid("instructed_by"),
    /** records_officer | safety_moderator */
    instructionRole: varchar("instruction_role", { length: 24 }),
    destroyedAt: timestamp("destroyed_at", { withTimezone: true }).defaultNow().notNull(),
    /** The school that created a school record (migration 0500); no foreign key. */
    schoolId: uuid("school_id"),
  },
  (t) => [uniqueIndex("safety_record_destructions_alert_uidx").on(t.tenantId, t.alertId)],
);

/**
 * The child a kept family safety record is about, once their learner row is
 * gone (CC17, migration 0501; D14 as amended 2026-12-06: the owner chose to
 * keep the child's name and date of birth). Written only by the trigger that
 * runs when a learner is deleted, and removed by `aivo_destroy_safety_alert`
 * (or `aivo_destroy_fenced_safety_alert`) with the learner's last safety
 * record. The runtime roles may only read it;
 * a row is never edited. FORCE ROW LEVEL SECURITY on `app.tenant_id`, and
 * the privacy-erasure fence (0502).
 */
export const safetyRecordSubjects = pgTable(
  "safety_record_subjects",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** The deleted learner's id, as the kept alerts still carry it; no foreign key. */
    learnerId: uuid("learner_id").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    dateOfBirth: date("date_of_birth", { mode: "string" }),
    /** The learner's district when the profile was removed (0508), so a district legal hold still covers the record. */
    districtId: varchar("district_id", { length: 100 }),
    keptAt: timestamp("kept_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ name: "safety_record_subjects_pkey", columns: [t.tenantId, t.learnerId] })],
);

/**
 * Who acts as AIVO's safety moderator (DV19, migration 0509). A platform
 * admin holds every permission, so moderation is a revocable grant: reading a
 * child's disclosure words and deciding a family safety record need a
 * PLATFORM_ADMIN with an open grant here. The database keeps the rules: an
 * active PLATFORM_ADMIN grants another one, never themselves, with a reason;
 * one open grant per user; the grant and revocation times are the database's
 * clock; a grant is revoked once and never otherwise edited or deleted (the
 * grantee's own deletion removes it). No tenant column: a moderator acts
 * across tenants. The runtime roles read, grant and revoke.
 */
export const platformSafetyModeratorGrants = pgTable(
  "platform_safety_moderator_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Null only once the granting user is deleted. */
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    reason: text("reason").notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("uniq_platform_safety_moderator_grants_open").on(t.userId).where(sql`revoked_at IS NULL`),
    index("idx_platform_safety_moderator_grants_history").on(t.userId, t.grantedAt),
  ],
);

/**
 * The date by which an abuse disclosure's custodian decides to destroy or
 * keep it (Codex's CX13 re-check, finding 4; migration 0510). An abuse
 * disclosure is never destroyed on a timer (D14), so it carries no
 * `deleteDueAt`; this row is its visible date instead. The retention sweep
 * writes `ruleDueAt` and records escalations; the database sets
 * `decisionDueAt` to the later of the rule's date and the latest keep
 * decision's review date, and clears the escalation when the date moves.
 * Keyed by the alert, not the learner, so it is written for a learner under
 * the privacy-erasure fence too. FORCE ROW LEVEL SECURITY on `app.tenant_id`.
 * The runtime roles read, insert, delete, and update every column except
 * `decisionDueAt`.
 */
export const safetyRecordDecisionTargets = pgTable(
  "safety_record_decision_targets",
  {
    alertId: uuid("alert_id")
      .primaryKey()
      .references(() => learnerAdultAlerts.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** school | family, as the alert records it. */
    serviceContext: varchar("service_context", { length: 20 }).notNull(),
    retentionRuleIds: jsonb("retention_rule_ids").$type<string[]>().notNull(),
    ruleDueAt: timestamp("rule_due_at", { withTimezone: true }).notNull(),
    /** Set by the database; a value written here is replaced. */
    decisionDueAt: timestamp("decision_due_at", { withTimezone: true }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).defaultNow().notNull(),
    escalatedAt: timestamp("escalated_at", { withTimezone: true }),
    escalationCount: integer("escalation_count").default(0).notNull(),
  },
  (t) => [index("idx_safety_record_decision_targets_due").on(t.tenantId, t.decisionDueAt)],
);

/**
 * A custodian's decision to keep an abuse disclosure past its decision date
 * (migration 0510): the school's records officer for a school record, a
 * granted safety moderator for a family record, with a reason and a review
 * date at most a year away. Written only by
 * `aivo_keep_abuse_disclosure(alertId, decidedBy, role, reason, reviewAt)`;
 * never edited. Destroying the record removes its decisions; deleting the
 * deciding user clears `decidedBy`. FORCE ROW LEVEL SECURITY on
 * `app.tenant_id`; the runtime roles may only read it.
 */
export const safetyRecordKeepDecisions = pgTable(
  "safety_record_keep_decisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    alertId: uuid("alert_id")
      .notNull()
      .references(() => learnerAdultAlerts.id, { onDelete: "cascade" }),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    /** records_officer | safety_moderator */
    deciderRole: varchar("decider_role", { length: 32 }).notNull(),
    reason: text("reason").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
    reviewAt: timestamp("review_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("idx_safety_record_keep_decisions_alert").on(t.alertId, t.decidedAt)],
);

export type PlatformSafetyModeratorGrantRow = typeof platformSafetyModeratorGrants.$inferSelect;
export type SafetyRecordDecisionTargetRow = typeof safetyRecordDecisionTargets.$inferSelect;
export type SafetyRecordKeepDecisionRow = typeof safetyRecordKeepDecisions.$inferSelect;
export type SchoolSafeguardingContactRow = typeof schoolSafeguardingContacts.$inferSelect;
export type SafetyDisclosureExcerptRow = typeof safetyDisclosureExcerpts.$inferSelect;
export type SafetyDisclosureExcerptReadRow = typeof safetyDisclosureExcerptReads.$inferSelect;
export type SafetyRecordDestructionRow = typeof safetyRecordDestructions.$inferSelect;
export type SafetyRecordSubjectRow = typeof safetyRecordSubjects.$inferSelect;
