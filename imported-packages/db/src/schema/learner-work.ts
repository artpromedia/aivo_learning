/**
 * Canonical learner work-surface submissions (S5) — ink / geometry / math /
 * scratchpad. The web BFF kept these in aivo_web.surface_submissions; this is
 * the shared-aivo port so learning-svc owns them and any client reads the same
 * store. Tenant + learner scoped; scratchpad is never scored (correct = -1).
 */
import { pgTable, text, jsonb, integer, real, boolean, timestamp, index } from "drizzle-orm/pg-core";

export const surfaceSubmissions = pgTable(
  "surface_submissions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    surface: text("surface").notNull(), // ink | geometry | math | scratchpad
    payload: jsonb("payload").notNull().default({}),
    description: text("description").notNull().default(""),
    correct: integer("correct").notNull().default(-1), // -1 n/a · 0 no · 1 yes
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("surface_submission_idx").on(t.tenantId, t.learnerId)],
);

export type SurfaceSubmissionRow = typeof surfaceSubmissions.$inferSelect;

/** One CBM (curriculum-based measurement) monitoring series per learner+subject. */
export const cbmSeries = pgTable(
  "cbm_series",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    goalId: text("goal_id").notNull().default(""),
    subject: text("subject").notNull(),
    instrument: text("instrument").notNull().default(""),
    cadence: text("cadence").notNull().default("Weekly"),
    decisionRule: text("decision_rule").notNull().default("4-point"),
    reliability: text("reliability").notNull().default(""),
    normSource: text("norm_source").notNull().default(""),
    baseline: real("baseline").notNull().default(0),
    goal: real("goal").notNull().default(0),
    chartTitle: text("chart_title").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cbm_series_learner_idx").on(t.tenantId, t.learnerId)],
);

export const cbmProbes = pgTable(
  "cbm_probes",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    seriesId: text("series_id").notNull(),
    week: integer("week").notNull(),
    date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
    task: text("task").notNull().default(""),
    score: real("score").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cbm_probe_series_idx").on(t.seriesId)],
);

export const learnerStandards = pgTable(
  "learner_standards",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    framework: text("framework").notNull(),
    code: text("code").notNull(),
    description: text("description").notNull(),
    subject: text("subject").notNull().default(""),
    grade: text("grade").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("learner_standards_code_idx").on(t.tenantId, t.framework, t.code)],
);

export const standardAlignments = pgTable(
  "standard_alignments",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    standardId: text("standard_id").notNull(),
    lessons: integer("lessons").notNull().default(0),
    masteryPct: integer("mastery_pct").notNull().default(0),
    iepLinked: boolean("iep_linked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("alignment_learner_idx").on(t.tenantId, t.learnerId)],
);

export const decisionTraces = pgTable(
  "decision_traces",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    subject: text("subject").notNull().default(""),
    decision: text("decision").notNull(),
    signal: jsonb("signal").notNull().default({}),
    profile: jsonb("profile").notNull().default({}),
    rule: jsonb("rule").notNull().default({}),
    action: jsonb("action").notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trace_learner_idx").on(t.tenantId, t.learnerId)],
);

export type CbmSeriesRow = typeof cbmSeries.$inferSelect;
export type CbmProbeRow = typeof cbmProbes.$inferSelect;
export type LearnerStandardRow = typeof learnerStandards.$inferSelect;
export type StandardAlignmentRow = typeof standardAlignments.$inferSelect;
export type DecisionTraceRow = typeof decisionTraces.$inferSelect;
