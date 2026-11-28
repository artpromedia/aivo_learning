/**
 * WS9 serve-path verdict cache (migration 0467).
 *
 * The automated red-team review agent reviews a served lesson's content once
 * per tenant and content digest; the signed verdict is kept here so the same
 * content version is not re-reviewed on every serve. `unavailable_refused`
 * verdicts (reviewer down / timeout) are never stored.
 */
import { jsonb, pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const redteamReviewVerdicts = pgTable(
  "redteam_review_verdicts",
  {
    tenantId: text("tenant_id").notNull(),
    lessonDigest: varchar("lesson_digest", { length: 64 }).notNull(),
    verdictId: varchar("verdict_id", { length: 160 }).notNull(),
    outcome: varchar("outcome", { length: 32 }).notNull(),
    reviewerModelId: text("reviewer_model_id").notNull(),
    reviewerModelFamily: text("reviewer_model_family").notNull(),
    generatorModelFamily: text("generator_model_family").notNull(),
    verdict: jsonb("verdict").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.tenantId, t.lessonDigest] }),
  }),
);
