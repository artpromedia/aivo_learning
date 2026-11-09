/**
 * Model monitoring (AI-ops). The brain adapts per learner (BKT/DKT) but never audited whether the
 * adaptation still tracks reality. `model_predictions` logs each predicted-mastery → actual-outcome
 * pair at the tutor-turn instrumentation point; `model_health` stores the computed drift snapshot
 * (calibration error + PSI + status + recalibration recommendation). Ported from the legacy
 * model-monitoring drift detectors.
 */
import { pgTable, text, integer, real, timestamp, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const modelPredictions = pgTable(
  "model_predictions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull().default(""),
    subject: text("subject").notNull().default(""),
    predicted: real("predicted").notNull(), // model's P(correct) before the beat, 0..1
    actual: integer("actual").notNull(), // observed outcome, 0 | 1
    action: text("action").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("model_pred_idx").on(t.tenantId, t.subject)],
);

export const modelHealth = pgTable(
  "model_health",
  {
    id: pk(),
    tenantId: tenantCol(),
    subject: text("subject").notNull().default(""),
    sampleN: integer("sample_n").notNull().default(0),
    baselineError: real("baseline_error").notNull().default(0),
    recentError: real("recent_error").notNull().default(0),
    psi: real("psi").notNull().default(0),
    driftStatus: text("drift_status").notNull().default("stable"), // stable | warning | drift
    recommendation: text("recommendation").notNull().default(""),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("model_health_idx").on(t.tenantId, t.subject)],
);

export type ModelPredictionRow = typeof modelPredictions.$inferSelect;
export type ModelHealthRow = typeof modelHealth.$inferSelect;
