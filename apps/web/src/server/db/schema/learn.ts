/**
 * Learner intervention persistence (S4 — Special Needs experiences).
 * - ef_plans    — executive-function task broken into chunks (steps jsonb), per-step done state.
 * - slp_trials  — trial-by-trial articulation/fluency scores (feeds the IEP speech goal).
 * - sel_checkins — self-reported emotion check-ins (SEL; no computer vision, learner-reported only).
 * Dyslexia attempts update brain_states mastery directly (no table). All tenant-scoped + audited.
 */
import { pgTable, text, integer, doublePrecision, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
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
    cueLevel: text("cue_level").notNull().default("independent"), // cueing hierarchy level used
    errorType: text("error_type").notNull().default("none"), // none | distortion | substitution | omission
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

/**
 * Learner work-surface submissions (S5). Captures what a learner produced on an interactive surface
 * (ink / geometry / math / scratchpad) + a screen-reader description + optional correctness. Scratchpad
 * is never scored. Tenant-scoped; feeds assessment/telemetry.
 */
export const surfaceSubmissions = pgTable(
  "surface_submissions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    surface: text("surface").notNull(), // ink | geometry | math | scratchpad
    payload: jsonb("payload").notNull().default({}),
    description: text("description").notNull().default(""), // describeSurface() a11y text
    correct: integer("correct").notNull().default(-1), // -1 = n/a, 0 = no, 1 = yes
    createdAt: createdAt(),
  },
  (t) => [index("surface_submission_idx").on(t.tenantId, t.learnerId)],
);

/**
 * WEB-DB-02 (CS2 / AG1): Learners whose reading mastery in brain_states was previously
 * incremented by the legacy Special Needs self-report path (`brain.mastery.updated` events
 * with `source = 'special-needs'`). Nothing is subtracted from brain_states; parents and
 * teachers see that reading needs a re-check, and the next measured reading evidence clears it.
 */
export const specialNeedsMasteryRechecks = pgTable(
  "special_needs_mastery_rechecks",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    subject: text("subject").notNull().default("reading"),
    eventCount: integer("event_count").notNull().default(0),
    summedDelta: doublePrecision("summed_delta").notNull().default(0),
    firstEventAt: timestamp("first_event_at", { withTimezone: true }),
    lastEventAt: timestamp("last_event_at", { withTimezone: true }),
    status: text("status").notNull().default("pending"), // pending | cleared
    clearedAt: timestamp("cleared_at", { withTimezone: true }),
    clearedByEventId: text("cleared_by_event_id"),
    clearedBySource: text("cleared_by_source"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("special_needs_mastery_rechecks_learner_subject_uq").on(t.tenantId, t.learnerId, t.subject),
    index("special_needs_mastery_rechecks_status_idx").on(t.tenantId, t.status),
  ],
);

export type EfPlanRow = typeof efPlans.$inferSelect;
export type SlpTrialRow = typeof slpTrials.$inferSelect;
export type SelCheckinRow = typeof selCheckins.$inferSelect;
export type SurfaceSubmissionRow = typeof surfaceSubmissions.$inferSelect;
export type SpecialNeedsMasteryRecheckRow = typeof specialNeedsMasteryRechecks.$inferSelect;
