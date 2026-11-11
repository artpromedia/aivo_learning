/**
 * Explicit cross-version lineage for copied IEP content.
 *
 * Every version owns its own typed child rows (`lib/version-content.ts`), so
 * an amendment's goal, objective, measurement plan, accommodation or service
 * line is a NEW row with a NEW id. Without a recorded link back, everything
 * keyed by the old id — implementation duties, observations, progress
 * history — silently stops at the amendment.
 *
 * `lib/amendment.ts#copyVersionContentForward` stamps each copy with the
 * row-level provenance columns every sped_* table already carries:
 * `source_system` = `VERSION_COPY_SOURCE`, `source_table` = the owning table,
 * `source_id` = the id of the row it continues. This module reads that stamp.
 *
 * A link exists only where content was actually copied. A row authored fresh
 * on a version, or a measurement plan REPLACED by an amendment
 * (`update_measurement_plan` inserts a new plan at the next `plan_version`),
 * carries no stamp: it starts a new series, and its history is shown
 * separately rather than blended into the old one.
 */
import { eq } from "drizzle-orm";
import { spedGoals, spedMeasurementPlans } from "@aivo/db";

export const VERSION_COPY_SOURCE = "iep_version_copy";

/** Longest ancestry walked. A plan amended more often than this still resolves its nearest history. */
const MAX_LINEAGE_DEPTH = 64;

type MeasurementPlanRow = typeof spedMeasurementPlans.$inferSelect;

/** The measurement definition: what makes two plans' observations comparable. */
function measurementDefinition(p: MeasurementPlanRow): string {
  return JSON.stringify([
    p.planVersion,
    p.instrument,
    p.metricType,
    p.unit,
    p.direction,
    p.decisionRuleKind,
    p.decisionRuleParams,
    p.minimumObservations,
    p.channels,
    p.dataQualityRules,
  ]);
}

export interface MeasurementSeries {
  /** The plan the series is read for, then its ancestors, nearest first. */
  measurementPlanIds: string[];
  /** The goal each of those plans measures, same order. */
  goalIds: string[];
  /** Ancestor plans NOT joined because the measurement definition changed. */
  brokenAt: { measurementPlanId: string; reason: "definition_changed" } | null;
}

/**
 * Resolve the comparable measurement series ending at `plan`: the plan
 * itself plus every ancestor it was copied from WITH THE SAME measurement
 * definition (instrument, metric, unit, direction, decision rule, plan
 * version). The walk stops at the first ancestor whose definition differs —
 * observations taken under a different construct or instrument are never
 * merged into the current series.
 */
export async function resolveMeasurementSeries(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  plan: MeasurementPlanRow,
): Promise<MeasurementSeries> {
  const measurementPlanIds = [plan.id];
  const goalIds = [plan.goalId];
  const definition = measurementDefinition(plan);
  let brokenAt: MeasurementSeries["brokenAt"] = null;
  let cursor: MeasurementPlanRow = plan;
  for (let depth = 0; depth < MAX_LINEAGE_DEPTH; depth++) {
    if (cursor.sourceSystem !== VERSION_COPY_SOURCE || !cursor.sourceId) break;
    const [ancestor]: MeasurementPlanRow[] = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.id, cursor.sourceId));
    // Tenant + learner + plan are re-checked on every hop: a provenance
    // stamp is data, and it must never be able to pull in another learner's
    // observations.
    if (!ancestor || ancestor.tenantId !== plan.tenantId || ancestor.learnerId !== plan.learnerId || ancestor.planId !== plan.planId) break;
    if (measurementPlanIds.includes(ancestor.id)) break;
    if (measurementDefinition(ancestor) !== definition) {
      brokenAt = { measurementPlanId: ancestor.id, reason: "definition_changed" };
      break;
    }
    measurementPlanIds.push(ancestor.id);
    goalIds.push(ancestor.goalId);
    cursor = ancestor;
  }
  return { measurementPlanIds, goalIds, brokenAt };
}

/** The goal ids `goalId` continues (itself first), following copy lineage within the same learner and plan. */
export async function resolveGoalLineage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  goal: typeof spedGoals.$inferSelect,
): Promise<string[]> {
  const ids = [goal.id];
  let cursor = goal;
  for (let depth = 0; depth < MAX_LINEAGE_DEPTH; depth++) {
    if (cursor.sourceSystem !== VERSION_COPY_SOURCE || !cursor.sourceId) break;
    const [ancestor]: (typeof spedGoals.$inferSelect)[] = await db.select().from(spedGoals).where(eq(spedGoals.id, cursor.sourceId));
    if (!ancestor || ancestor.tenantId !== goal.tenantId || ancestor.learnerId !== goal.learnerId || ancestor.planId !== goal.planId) break;
    if (ids.includes(ancestor.id)) break;
    ids.push(ancestor.id);
    cursor = ancestor;
  }
  return ids;
}
