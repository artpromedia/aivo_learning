/**
 * Task analyses (DB-05, migration 0488; audit TM6).
 *
 * The IEP team's step-by-step breakdown of a skill for one learner, taught
 * by forward, backward or total-task chaining. `learner_trial_records.
 * task_analysis_step_id` names a step. The migration holds, in CHECK
 * constraints and triggers not declared here:
 *   - the learner is in the row's tenant; a step belongs to an analysis for
 *     the same tenant and learner (composite foreign key);
 *   - an analysis's learner, plan, goal, chaining and creation are fixed;
 *     once retired it does not change and takes no new step;
 *   - a step is never edited (a different sequence is a new analysis), and a
 *     step that a trial names is never deleted;
 *   - one step per position.
 * The learner foreign key has no ON DELETE action (IEP records). FORCE ROW
 * LEVEL SECURITY on `app.tenant_id` and the privacy-erasure fence on both
 * tables: write inside `withTenantContext`.
 */
import { foreignKey, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { learners } from "./learners.js";
import { users } from "./users.js";

export const spedTaskAnalyses = pgTable(
  "sped_task_analyses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id),
    planId: uuid("plan_id"),
    goalId: uuid("goal_id"),
    title: varchar("title", { length: 200 }).notNull(),
    /** forward | backward | total. */
    chaining: varchar("chaining", { length: 10 }).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sped_task_analyses_scope_uidx").on(t.id, t.tenantId, t.learnerId),
    index("sped_task_analyses_learner_goal_idx").on(t.tenantId, t.learnerId, t.goalId),
  ],
);

export const spedTaskAnalysisSteps = pgTable(
  "sped_task_analysis_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    taskAnalysisId: uuid("task_analysis_id").notNull(),
    position: integer("position").notNull(),
    description: text("description").notNull(),
    masteryCriterion: text("mastery_criterion"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      name: "sped_task_analysis_steps_analysis_fk",
      columns: [t.taskAnalysisId, t.tenantId, t.learnerId],
      foreignColumns: [spedTaskAnalyses.id, spedTaskAnalyses.tenantId, spedTaskAnalyses.learnerId],
    }).onDelete("cascade"),
    uniqueIndex("sped_task_analysis_steps_position_uidx").on(t.taskAnalysisId, t.position),
  ],
);

export type SpedTaskAnalysis = typeof spedTaskAnalyses.$inferSelect;
export type SpedTaskAnalysisStep = typeof spedTaskAnalysisSteps.$inferSelect;
