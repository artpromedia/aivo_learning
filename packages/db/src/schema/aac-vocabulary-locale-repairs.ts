/**
 * Backup of the core AAC rows migration 0479 removed because they held the
 * English core words under a non-English locale (DB-02; audit AT1, SL5;
 * DV3). One row per removed `aac_vocabulary` row, copied whole; the down
 * migration puts them back. FORCE ROW LEVEL SECURITY on `app.tenant_id` and
 * the privacy-erasure fence are in the migration.
 */
import { index, integer, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { learners } from "./learners.js";
import { aacWordKindEnum } from "./integrations.js";

export const aacVocabularyLocaleRepairs = pgTable(
  "aac_vocabulary_locale_repairs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    /** The removed aac_vocabulary row's id. */
    vocabularyId: uuid("vocabulary_id").notNull(),
    locale: varchar("locale", { length: 16 }).notNull(),
    label: varchar("label", { length: 128 }).notNull(),
    symbolKey: varchar("symbol_key", { length: 128 }).notNull(),
    kind: aacWordKindEnum("kind").notNull(),
    gridRow: integer("grid_row").notNull(),
    gridCol: integer("grid_col").notNull(),
    backgroundColor: varchar("background_color", { length: 16 }),
    rowCreatedAt: timestamp("row_created_at").notNull(),
    rowUpdatedAt: timestamp("row_updated_at").notNull(),
    migration: varchar("migration", { length: 80 }).notNull().default("0479_aac_vocabulary_locale_repair"),
    repairedAt: timestamp("repaired_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("aac_vocabulary_locale_repairs_row_uidx").on(t.vocabularyId),
    index("aac_vocabulary_locale_repairs_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type AacVocabularyLocaleRepairRow = typeof aacVocabularyLocaleRepairs.$inferSelect;
