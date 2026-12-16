import "server-only";
import { failed, projectReviewPreview } from "@/components/admin/v3/planReviewPreview";
import { buildPlanReviewsQueueViewModel } from "@/lib/admin-dashboard/rebuilt-homes/plan-reviews-queue";
import { readSchoolSources } from "@/lib/admin-dashboard/sources/school";
import type { SessionData } from "@/lib/auth/session";

// B1.5's convenience reader drops the full window totals. Build from its
// single authorized schoolIep read so the capped preview cannot look complete.
export async function readLegacyPlanReviews(session: SessionData, schoolId: string) {
  const scope = session.role === "sped_lead" ? "caseload" : "school";
  const { schoolIep } = await readSchoolSources(session, schoolId, ["schoolIep"], scope, "30d");
  if (!schoolIep) return failed();
  const { state, readAt, snapshotAt, data } = schoolIep;
  if (state === "permission_limited" || state === "not_configured")
    return failed({ code: state, message: "" });
  if (!data || (state !== "ok" && state !== "empty" && state !== "partial" && state !== "stale")) {
    return failed();
  }
  // Keep stale/partial rows explicitly marked. B1.5 only models ok previews.
  // Filter by exact instants locally, including due120, with no second read.
  let rows = data.upcomingReviews;
  if (state === "ok") {
    const preview = buildPlanReviewsQueueViewModel({ schoolIep, readAt });
    if (preview.state !== "ok" && preview.state !== "empty") return failed();
    rows = [...preview.rows];
  }
  return projectReviewPreview({ state, readAt, snapshotAt }, data.activeIepGoals, data.windows, rows);
}
