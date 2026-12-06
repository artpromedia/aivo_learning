/**
 * One accommodation pipeline (DB-10, migration 0491; audit TM3, TM9).
 *
 * `accommodationTokenMappings`: rules mapping an accommodation's wording to a
 * support token, shared by every tenant. D5: a rule is active only once a
 * named person has signed it; a signed rule is never edited or deleted. The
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
  },
  (t) => [
    uniqueIndex("accommodation_token_mappings_rule_uidx").on(t.locale, t.match, t.pattern, t.supportToken),
    index("accommodation_token_mappings_active_idx").on(t.locale, t.match).where(sql`${t.active}`),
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

export type AccommodationTokenMapping = typeof accommodationTokenMappings.$inferSelect;
export type SpedAccommodationUnmapped = typeof spedAccommodationUnmapped.$inferSelect;
