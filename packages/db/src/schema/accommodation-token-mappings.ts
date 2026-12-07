/**
 * One accommodation pipeline (DB-10, migration 0491; audit TM3, TM9).
 *
 * `accommodationTokenMappings`: rules mapping an accommodation's wording to a
 * support token, shared by every tenant. D5 as amended (0494): a rule is
 * active only once a named person has signed it or a separate agent run has
 * reviewed it (`agent*` columns, batch in `agentReviewBatches`); a signed or
 * agent-checked rule is never edited or deleted, and a withdrawn batch's
 * rules are inactive for good. The
 * migration holds, in CHECK constraints and a trigger not declared here: the
 * token is a SUPPORT_TOKENS value, `match` is normalized_exact,
 * normalized_prefix or keyword, the pattern is normalized (lower case,
 * single spaces, trimmed), `params` is an object, one rule per locale, match,
 * pattern and token. Read only `active` rules.
 *
 * `spedAccommodationUnmapped`: wording no rule maps, listed to the case
 * manager or parent, never dropped. A parent's item has no plan; an IEP or
 * 504 item has one. One open item per learner, plan, source and wording; a
 * resolved item stays resolved. Goes with the learner row. FORCE ROW LEVEL
 * SECURITY and the privacy-erasure fence: write inside `withTenantContext`.
 */
import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { agentReviewBatches } from "./agent-review-batches.js";

export const accommodationTokenMappings = pgTable(
  "accommodation_token_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pattern: text("pattern").notNull(),
    /** normalized_exact | normalized_prefix | keyword. */
    match: varchar("match", { length: 20 }).notNull(),
    /** A SupportToken. */
    supportToken: varchar("support_token", { length: 60 }).notNull(),
    params: jsonb("params").default({}).notNull(),
    locale: varchar("locale", { length: 16 }).default("en").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /** The named person who signed this rule (D5). No ON DELETE action. */
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    active: boolean("active").default(false).notNull(),
    /**
     * Agent review (0494, D5 as amended): the agent run that wrote the row,
     * the separate run that reviewed it, when, and its batch. All four set
     * together, or none. Never a person's sign-off: keep `reviewedBy` for that.
     */
    agentWriter: varchar("agent_writer", { length: 120 }),
    agentReviewer: varchar("agent_reviewer", { length: 120 }),
    agentReviewedAt: timestamp("agent_reviewed_at", { withTimezone: true }),
    agentBatch: varchar("agent_batch", { length: 120 }).references(() => agentReviewBatches.batch),
  },
  (t) => [
    uniqueIndex("accommodation_token_mappings_rule_uidx").on(t.locale, t.match, t.pattern, t.supportToken),
    index("accommodation_token_mappings_active_idx").on(t.locale, t.match).where(sql`${t.active}`),
    index("accommodation_token_mappings_agent_batch_idx").on(t.agentBatch).where(sql`${t.agentBatch} IS NOT NULL`),
  ],
);

export const spedAccommodationUnmapped = pgTable(
  "sped_accommodation_unmapped",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** Null exactly when `source` is parent. */
    planId: uuid("plan_id"),
    text: text("text").notNull(),
    /** iep | section_504 | parent. */
    source: varchar("source", { length: 16 }).notNull(),
    /** The case manager or parent the item is listed to. */
    listedTo: uuid("listed_to").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sped_accommodation_unmapped_open_uidx")
      .on(
        t.learnerId,
        sql`COALESCE(${t.planId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        t.source,
        sql`lower(btrim(${t.text}))`,
      )
      .where(sql`${t.resolvedAt} IS NULL`),
    index("sped_accommodation_unmapped_listed_idx").on(t.tenantId, t.listedTo).where(sql`${t.resolvedAt} IS NULL`),
  ],
);

/**
 * DB-19 part 2 (0495): an adult's decision on a mapped accommodation for one
 * learner. The case manager decides an IEP or 504 item, the parent a
 * parent's item. Lessons apply a token only while a live `confirmed` row
 * exists for the learner, plan, wording and token. The migration holds, in
 * CHECK constraints and a trigger not declared here: the plan is the
 * learner's plan of the item's type (none for a parent's item); the role
 * matches the source; `decidedBy` is set when written; `mappingId`, when
 * set, is an active rule for the same token; one live decision per learner,
 * plan, source, wording (case-insensitive) and token; a decision is never
 * edited, only superseded once. `planId` references `sped_iep_plans` in the
 * database. Goes with the learner row. FORCE ROW LEVEL SECURITY and the
 * privacy-erasure fence: write inside `withTenantContext`.
 */
export const spedAccommodationConfirmations = pgTable(
  "sped_accommodation_confirmations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** Null exactly when `source` is parent. */
    planId: uuid("plan_id"),
    /** iep | section_504 | parent. */
    source: varchar("source", { length: 16 }).notNull(),
    accommodationText: text("accommodation_text").notNull(),
    /** The agent's proposal; null when the adult chose the token. */
    mappingId: uuid("mapping_id").references(() => accommodationTokenMappings.id),
    /** A SupportToken. */
    supportToken: varchar("support_token", { length: 60 }).notNull(),
    params: jsonb("params").default({}).notNull(),
    /** confirmed | declined. */
    decision: varchar("decision", { length: 12 }).notNull(),
    /** Required when written; null only after that user is deleted. */
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    /** case_manager (IEP and 504 items) | parent (a parent's items). */
    decidedRole: varchar("decided_role", { length: 20 }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sped_accommodation_confirmations_live_uidx")
      .on(
        t.learnerId,
        sql`COALESCE(${t.planId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        t.source,
        sql`lower(btrim(${t.accommodationText}))`,
        t.supportToken,
      )
      .where(sql`${t.supersededAt} IS NULL`),
    index("sped_accommodation_confirmations_learner_idx").on(t.tenantId, t.learnerId).where(sql`${t.supersededAt} IS NULL`),
    index("sped_accommodation_confirmations_mapping_idx").on(t.mappingId).where(sql`${t.mappingId} IS NOT NULL`),
  ],
);

export type AccommodationTokenMapping = typeof accommodationTokenMappings.$inferSelect;
export type SpedAccommodationConfirmation = typeof spedAccommodationConfirmations.$inferSelect;
export type SpedAccommodationUnmapped = typeof spedAccommodationUnmapped.$inferSelect;
