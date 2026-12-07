/**
 * Discipline data templates (DB-12, migration 0486; audit TM5, DB3).
 *
 * The data-collection template for one provider discipline, shared by every
 * tenant. D5 as amended (0494): unpublished until a named person signs or a
 * separate agent run reviews it (`agent*` columns, batch in
 * `agentReviewBatches`); a withdrawn batch's templates are retired and are
 * never published again. The migration holds,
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
import { index, integer, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { agentReviewBatches } from "./agent-review-batches.js";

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
    uniqueIndex("discipline_data_templates_version_uidx").on(t.discipline, t.version),
    uniqueIndex("discipline_data_templates_live_uidx")
      .on(t.discipline)
      .where(sql`${t.publishedAt} IS NOT NULL AND ${t.retiredAt} IS NULL`),
    index("discipline_data_templates_agent_batch_idx").on(t.agentBatch).where(sql`${t.agentBatch} IS NOT NULL`),
  ],
);

export type DisciplineDataTemplate = typeof disciplineDataTemplates.$inferSelect;
