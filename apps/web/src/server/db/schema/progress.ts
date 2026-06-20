/**
 * Progress monitoring + standards graph (PROMPT 2).
 *
 * CBM (curriculum-based measurement) was MISSING in legacy (gradebook.trend was a placeholder).
 * We BUILD a real probe store + analytics (baseline, aim-line, least-squares trend, 4-point
 * decision rule, goal projection). Standards graph ports the legacy skill-graph framework refs
 * into a focused catalog + per-learner alignment (coverage/mastery/gap).
 */
import { pgTable, text, timestamp, integer, real, boolean, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

/** One CBM monitoring series per learner+subject (instrument metadata + aim/baseline). */
export const cbmSeries = pgTable(
  "cbm_series",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    goalId: text("goal_id").notNull().default(""), // links to iep_goals when goal-bound
    subject: text("subject").notNull(),
    instrument: text("instrument").notNull().default(""),
    cadence: text("cadence").notNull().default("Weekly"),
    decisionRule: text("decision_rule").notNull().default("4-point"),
    reliability: text("reliability").notNull().default(""),
    normSource: text("norm_source").notNull().default(""),
    baseline: real("baseline").notNull().default(0),
    goal: real("goal").notNull().default(0), // aim-line target
    chartTitle: text("chart_title").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("cbm_series_learner_idx").on(t.tenantId, t.learnerId)],
);

export const cbmProbes = pgTable(
  "cbm_probes",
  {
    id: pk(),
    tenantId: tenantCol(),
    seriesId: text("series_id").notNull(),
    week: integer("week").notNull(), // ordinal in the series
    date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
    task: text("task").notNull().default(""),
    score: real("score").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("cbm_probe_series_idx").on(t.seriesId)],
);

/** Standards catalog (CCSS/TEKS/state-SPED/WIDA…). */
export const standards = pgTable(
  "standards",
  {
    id: pk(),
    tenantId: tenantCol(),
    framework: text("framework").notNull(), // CCSS-Math | TEKS | WIDA | state-SPED ...
    code: text("code").notNull(),
    description: text("description").notNull(),
    subject: text("subject").notNull().default(""),
    grade: text("grade").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("standards_code_idx").on(t.tenantId, t.framework, t.code)],
);

/** Per-learner alignment: lessons covering a standard, mastery %, whether tied to an IEP goal. */
export const standardAlignments = pgTable(
  "standard_alignments",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    standardId: text("standard_id").notNull(),
    lessons: integer("lessons").notNull().default(0),
    masteryPct: integer("mastery_pct").notNull().default(0),
    iepLinked: boolean("iep_linked").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("alignment_learner_idx").on(t.tenantId, t.learnerId)],
);

export type CbmSeries = typeof cbmSeries.$inferSelect;
export type CbmProbe = typeof cbmProbes.$inferSelect;
