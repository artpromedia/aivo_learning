/**
 * Learner intervention persistence (S4 — Special Needs experiences).
 * - ef_plans    — executive-function task broken into chunks (steps jsonb), per-step done state.
 * - slp_trials  — trial-by-trial articulation/fluency scores (feeds the IEP speech goal).
 * - sel_checkins — self-reported emotion check-ins (SEL; no computer vision, learner-reported only).
 * Dyslexia attempts update brain_states mastery directly (no table). All tenant-scoped + audited.
 */
import { pgTable, text, integer, jsonb, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const efPlans = pgTable(
  "ef_plans",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    title: text("title").notNull(),
    dueLabel: text("due_label").notNull().default(""),
    steps: jsonb("steps").notNull().default([]), // [{ n, title, time, energy, done }]
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ef_plan_learner_idx").on(t.tenantId, t.learnerId)],
);

export const slpTrials = pgTable(
  "slp_trials",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    target: text("target").notNull().default(""), // e.g. "/r/"
    word: text("word").notNull().default(""),
    score: integer("score").notNull().default(0), // 0–100 (ASR/clinician)
    createdAt: createdAt(),
  },
  (t) => [index("slp_trial_learner_idx").on(t.tenantId, t.learnerId)],
);

export const selCheckins = pgTable(
  "sel_checkins",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    emotion: text("emotion").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sel_checkin_learner_idx").on(t.tenantId, t.learnerId)],
);

export type EfPlanRow = typeof efPlans.$inferSelect;
export type SlpTrialRow = typeof slpTrials.$inferSelect;
export type SelCheckinRow = typeof selCheckins.$inferSelect;
