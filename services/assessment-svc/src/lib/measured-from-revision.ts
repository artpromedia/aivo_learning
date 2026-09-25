/**
 * The measured-from read both learner-profile readers share (family view and
 * care-team view — services/family-profile-projection.ts
 * `measuringRevisionOf`): a synthesis / recommendation revision carries a
 * baseline's placements, so its measurement dates and Discovery coverage are
 * that baseline's. One loader, so the two views can never resolve the
 * measuring revision two ways.
 *
 * Tenant- and learner-scoped: a measured_from_revision_id naming another
 * tenant's or learner's row reads as not found (null), never as that row.
 * Only the measurement columns are selected.
 */
import { and, eq } from "drizzle-orm";
import { learnerAdaptiveProfiles } from "@aivo/db";
import type { FamilyMeasurementRevision } from "../services/family-profile-projection.js";

export async function loadMeasuredFromRevision(
  db: any,
  scope: { tenantId: string; learnerId: string },
  governing: { revisionReason: string; measuredFromRevisionId?: string | null },
): Promise<FamilyMeasurementRevision | null> {
  // A baseline measured its own placements; a row naming none has no other.
  if (governing.revisionReason === "baseline" || !governing.measuredFromRevisionId) return null;
  const [row] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      assessedAt: learnerAdaptiveProfiles.assessedAt,
      assessmentStartedAt: learnerAdaptiveProfiles.assessmentStartedAt,
      sourceBaselineSessionId: learnerAdaptiveProfiles.sourceBaselineSessionId,
      discoveryCoverage: learnerAdaptiveProfiles.discoveryCoverage,
    })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.id, governing.measuredFromRevisionId),
        eq(learnerAdaptiveProfiles.tenantId, scope.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, scope.learnerId),
      ),
    )
    .limit(1);
  return row ?? null;
}
