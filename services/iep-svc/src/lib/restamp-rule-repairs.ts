/**
 * DB-01 follow-up (DV2): migration 0478 renamed legacy decision rules on
 * draft measurement plans, which leaves those drafts' content hashes stale.
 * Re-stamp exactly the draft versions listed in
 * `sped_measurement_plan_rule_repairs`; signed versions are never touched.
 */
import { and, eq } from "drizzle-orm";
import { spedIepVersions, spedMeasurementPlanRuleRepairs, type Database } from "@aivo/db";
import { refreshDraftContentHash, VersionNotDraftError } from "./draft-lock.js";

export interface RestampResult {
  restamped: string[];
  skippedNotDraft: string[];
}

export async function restampDecisionRuleRepairs(db: Database): Promise<RestampResult> {
  const rows: Array<{ versionId: string }> = await (db as any)
    .selectDistinct({ versionId: spedMeasurementPlanRuleRepairs.versionId })
    .from(spedMeasurementPlanRuleRepairs)
    .innerJoin(spedIepVersions, eq(spedIepVersions.id, spedMeasurementPlanRuleRepairs.versionId))
    .where(and(eq(spedMeasurementPlanRuleRepairs.migration, "0478_sped_decision_rule_canonical"), eq(spedIepVersions.state, "draft")));
  const result: RestampResult = { restamped: [], skippedNotDraft: [] };
  for (const { versionId } of rows) {
    try {
      await (db as any).transaction((tx: any) => refreshDraftContentHash(tx, versionId));
      result.restamped.push(versionId);
    } catch (err) {
      if (err instanceof VersionNotDraftError) result.skippedNotDraft.push(versionId);
      else throw err;
    }
  }
  return result;
}
