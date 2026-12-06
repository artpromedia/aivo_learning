/**
 * A learner's own self-determination check-ins (DB-20, migration 0493;
 * audit TM8).
 *
 * family-svc writes a check-in for a learner aged 14 or over; the IEP team
 * reads only rows the learner shared. The migration holds, in a CHECK
 * constraint and a trigger not declared here:
 *   - `answers` is a non-empty array of `{item, response}`: `item` a key
 *     from the closed list iep-contracts owns, `response` a non-empty string
 *     of at most 500 characters, and no other keys;
 *   - the learner is in the tenant;
 *   - only `sharedWithTeam` changes after the row is written.
 * Goes with the learner row. FORCE ROW LEVEL SECURITY and the
 * privacy-erasure fence: write inside `withTenantContext`. A response can be
 * the learner's own words: never put it in a notification body.
 */
import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";

export interface SelfDeterminationAnswer {
  item: string;
  response: string;
}

export const learnerSelfDeterminationCheckins = pgTable(
  "learner_self_determination_checkins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).defaultNow().notNull(),
    answers: jsonb("answers").$type<SelfDeterminationAnswer[]>().notNull(),
    sharedWithTeam: boolean("shared_with_team").default(false).notNull(),
  },
  (t) => [
    index("learner_self_determination_checkins_learner_idx").on(t.tenantId, t.learnerId, sql`${t.checkedInAt} DESC`),
    index("learner_self_determination_checkins_shared_idx")
      .on(t.tenantId, t.learnerId, sql`${t.checkedInAt} DESC`)
      .where(sql`${t.sharedWithTeam}`),
  ],
);

export type LearnerSelfDeterminationCheckin = typeof learnerSelfDeterminationCheckins.$inferSelect;
