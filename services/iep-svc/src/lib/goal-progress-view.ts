/**
 * Family-worded goal progress for one version — shared by the family
 * overview and the parent-package export so the two cannot disagree.
 *
 * The snapshot shown is the one with the FRESHEST UNDERLYING EVIDENCE
 * (`data_fresh_as_of`), with computation time only as a tie-break. A
 * snapshot recomputed today for an older reporting period does not make that
 * older period current. The export previously ordered by `computed_at`
 * alone, so a recomputation of an old period replaced current progress in the
 * download while the overview showed the right one.
 */
import { and, desc, eq, isNull } from "drizzle-orm";
import { spedGoalObservations, spedGoals, spedProgressSnapshots, type Database } from "@aivo/db";
import { wordedProgressStatus } from "../domain/read-models.js";

export interface FamilyGoalProgress {
  id: string;
  statement: string;
  domain: string;
  progress: string;
  snapshotAsOf: string | null;
  latestObservationAt: string | null;
  snapshotStale: boolean;
}

export async function loadFamilyGoalProgress(
  db: Database,
  input: { tenantId: string; versionId: string; noDataWording: string },
): Promise<FamilyGoalProgress[]> {
  const goals = await db
    .select({ id: spedGoals.id, statement: spedGoals.statement, domain: spedGoals.domain })
    .from(spedGoals)
    .where(and(eq(spedGoals.tenantId, input.tenantId), eq(spedGoals.versionId, input.versionId)));
  return Promise.all(
    goals.map(async (g) => {
      const [snapshot] = await db
        .select({
          status: spedProgressSnapshots.status,
          dataFreshAsOf: spedProgressSnapshots.dataFreshAsOf,
          computedAt: spedProgressSnapshots.computedAt,
        })
        .from(spedProgressSnapshots)
        .where(eq(spedProgressSnapshots.goalId, g.id))
        .orderBy(desc(spedProgressSnapshots.dataFreshAsOf), desc(spedProgressSnapshots.computedAt))
        .limit(1);
      const [latestObs] = await db
        .select({ observedAt: spedGoalObservations.observedAt })
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.goalId, g.id), isNull(spedGoalObservations.excludedAt), isNull(spedGoalObservations.supersededById)))
        .orderBy(desc(spedGoalObservations.observedAt))
        .limit(1);
      const snapshotWatermark = snapshot?.dataFreshAsOf ?? snapshot?.computedAt ?? null;
      const latestObsDate = latestObs?.observedAt ?? null;
      const snapshotStale = Boolean(latestObsDate && (!snapshotWatermark || latestObsDate.getTime() > snapshotWatermark.getTime()));
      return {
        ...g,
        progress: snapshot ? wordedProgressStatus(snapshot.status as never) : input.noDataWording,
        snapshotAsOf: snapshotWatermark ? snapshotWatermark.toISOString() : null,
        latestObservationAt: latestObsDate ? latestObsDate.toISOString() : null,
        snapshotStale,
      };
    }),
  );
}
