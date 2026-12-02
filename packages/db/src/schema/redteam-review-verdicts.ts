/**
 * WS9 serve-path verdict cache (migration 0467).
 *
 * The automated red-team review agent reviews a served lesson's content once
 * per tenant and content digest; the signed verdict is kept here so the same
 * content version is not re-reviewed on every serve. `unavailable_refused`
 * verdicts (reviewer down / timeout) are never stored.
 *
 * Migration 0471 adds what makes a cached verdict safe to reuse:
 * `review_basis` is a digest of what the verdict was decided against (rubric
 * version, reviewer model and instructions, grade, delivery level,
 * accommodations); a row is reused only for the same basis, so rows written
 * before 0471 (NULL) are reviewed again. `expires_at` is set only on a
 * rejection that rests on low-confidence passes, so an uncertain reviewer does
 * not refuse the content forever. NULL means the verdict does not expire.
 *
 * The caller's objective label is not part of the basis. The digest already
 * fixes the lesson, and the reserve fill, the studio serve and the work route
 * word the objective differently for one stored lesson, so a basis that
 * included it made a verdict stored at fill unusable at serve. The header
 * comment of migration 0471 still lists the objective; that file is left as
 * pushed because a migration's text is hashed when it is applied.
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
    reviewBasis: varchar("review_basis", { length: 64 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.tenantId, t.lessonDigest] }),
  }),
);
