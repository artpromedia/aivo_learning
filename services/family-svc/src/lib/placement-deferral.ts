/**
 * Parent-facing read of the placement-deferral marker
 * (docs/onboarding/part-b-frontend-requests.md item 3).
 *
 * learning-svc owns the marker: it writes `placement_deferral`
 * (version `placement-deferral/1`) into `learners.curriculum_alignment`
 * when the approved assessment bank cannot measure the enrolled grade, and
 * advances its status (`deferred` → `baseline_due` → `resolved`) as coverage
 * arrives. This module only READS that contract so the parent dashboard can
 * say "lessons begin at the start of {grade} while the level check becomes
 * available" — it never writes, and it exposes only the fields a parent
 * surface needs (no bank internals).
 */

export type PlacementDeferralStatus = "deferred" | "baseline_due" | "resolved";

export interface ParentPlacementDeferral {
  status: PlacementDeferralStatus;
  /** `learners.grade_level` when placement was deferred ("Grade 7", "K", …). */
  enrolledGrade: string;
}

const STATUSES: readonly PlacementDeferralStatus[] = ["deferred", "baseline_due", "resolved"];

/** The parent-facing deferral, or null when none is on file or the blob
 *  does not match the `placement-deferral/1` contract. A `resolved` marker
 *  is still returned — the frontend decides whether to show it. */
export function parentPlacementDeferral(alignment: unknown): ParentPlacementDeferral | null {
  if (!alignment || typeof alignment !== "object") return null;
  const m = (alignment as Record<string, unknown>).placement_deferral;
  if (!m || typeof m !== "object") return null;
  const r = m as Record<string, unknown>;
  if (
    r.version !== "placement-deferral/1" ||
    !STATUSES.includes(r.status as PlacementDeferralStatus) ||
    typeof r.enrolledGrade !== "string"
  ) {
    return null;
  }
  return { status: r.status as PlacementDeferralStatus, enrolledGrade: r.enrolledGrade };
}
