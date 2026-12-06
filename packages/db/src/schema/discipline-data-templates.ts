/**
 * Discipline data templates (DB-12, migration 0486; audit TM5, DB3).
 *
 * The data-collection template for one provider discipline, shared by every
 * tenant. D5: unpublished until a named person signs. The migration holds,
 * in CHECK constraints and a trigger not declared here:
 *   - `discipline` is a provider discipline (slp, ot, pt, bcba,
 *     school_psychologist, tvi, tdhh, counselor);
 *   - `fields` is a non-empty JSON array;
 *   - `reviewedBy` and `reviewedAt` are set together, and only a reviewed
 *     template can be published;
 *   - a reviewed template is never edited or deleted; a change is a new
 *     version. Publication and retirement are fixed once set;
 *   - one published, unretired template per discipline.
 * Serve only rows with `publishedAt` set and `retiredAt` null.
 */
import { sql } from "drizzle-orm";
import { integer, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const disciplineDataTemplates = pgTable(
  "discipline_data_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    discipline: varchar("discipline", { length: 40 }).notNull(),
    version: integer("version").notNull(),
    fields: jsonb("fields").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    /** The named person who signed this version (D5). No ON DELETE action. */
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("discipline_data_templates_version_uidx").on(t.discipline, t.version),
    uniqueIndex("discipline_data_templates_live_uidx")
      .on(t.discipline)
      .where(sql`${t.publishedAt} IS NOT NULL AND ${t.retiredAt} IS NULL`),
  ],
);

export type DisciplineDataTemplate = typeof disciplineDataTemplates.$inferSelect;
